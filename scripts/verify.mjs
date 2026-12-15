import fs from "fs";
import path from "path";

let hasError = false;
const warn = (msg) => console.log(`⚠️  ${msg}`);
const fail = (msg) => { console.log(`❌ ${msg}`); hasError = true; };
const ok = (msg) => console.log(`✅ ${msg}`);

console.log("=== 1. 检查 index.html ===");
if (fs.existsSync("index.html")) {
  const html = fs.readFileSync("index.html", "utf-8");
  const cspCount = (html.match(/http-equiv=["']Content-Security-Policy["']/gi) || []).length;
  if (cspCount !== 1) fail(`index.html 中有 ${cspCount} 个 CSP 标签（必须只有 1 个）`);
  else ok("index.html CSP 标签数量正常 (1 个)");

  const ogTitleCount = (html.match(/property=["']og:title["']/gi) || []).length;
  if (ogTitleCount > 1) warn(`index.html 有重复的 og:title (${ogTitleCount} 个)`);
} else {
  fail("找不到 index.html");
}

console.log("\n=== 2. 检查 data/*.json 数据质量 ===");
const categories = ["movie", "tv", "animation", "music"];
const allIds = new Set();

for (const cat of categories) {
  const rawFile = path.join("data", "raw", `${cat}.json`);
  const dataFile = path.join("data", `${cat}.json`);

  if (!fs.existsSync(rawFile)) { fail(`缺少 ${rawFile}`); continue; }
  if (!fs.existsSync(dataFile)) { fail(`缺少 ${dataFile}`); continue; }

  let raw, data;
  try { raw = JSON.parse(fs.readFileSync(rawFile, "utf-8")); } catch (e) { fail(`${rawFile} JSON 解析失败: ${e.message}`); continue; }
  try { data = JSON.parse(fs.readFileSync(dataFile, "utf-8")); } catch (e) { fail(`${dataFile} JSON 解析失败: ${e.message}`); continue; }

  let total = 0, noPoster = 0, noOverview = 0, noPreview = 0;
  const posterMap = new Map();
  const dirtyTc = [];

  for (const [year, list] of Object.entries(data)) {
    const rawLen = raw[year]?.length || 0;
    if (list.length !== rawLen) {
      warn(`[${cat} ${year}] 条目数 (${list.length}) 与 raw (${rawLen}) 不一致`);
    }

    for (const item of list) {
      total++;
      if (allIds.has(item.id)) fail(`发现重复 ID: ${item.id}`);
      allIds.add(item.id);

      if (!item.poster) noPoster++;
      else {
        if (!posterMap.has(item.poster)) posterMap.set(item.poster, []);
        posterMap.get(item.poster).push(`${year}:${item.sc}`);
      }

      if (cat !== "music" && !item.overview) noOverview++;
      if (cat === "music" && !item.previewUrl) noPreview++;
      if (item.tc && /[)）]$/.test(item.tc) && !/[)）]$/.test(item.sc)) {
        dirtyTc.push(`${item.id} (${item.sc} -> ${item.tc})`);
      }
    }
  }

  console.log(`\n[${cat}] 总计 ${total} 条 | 缺海报/封面: ${noPoster}` +
    (cat === "music" ? ` | 缺试听: ${noPreview}` : ` | 缺简介: ${noOverview}`));

  // 检查同分类下多部作品共用同一张海报的疑似串台
  const dupPosters = [...posterMap.entries()].filter(([, titles]) => titles.length > 1);
  if (dupPosters.length) {
    warn(`[${cat}] 发现 ${dupPosters.length} 组共用相同海报的条目（排查是否误匹配）:`);
    dupPosters.slice(0, 10).forEach(([url, titles]) => {
      console.log(`    - ${titles.join(" / ")} -> ${url.slice(-28)}`);
    });
  }
  if (dirtyTc.length) {
    warn(`[${cat}] 疑似异常繁体译名: ${dirtyTc.join(", ")}`);
  }
}

console.log("\n=== 3. 检查 data/trivia.json ===");
if (fs.existsSync("data/trivia.json")) {
  const trivia = JSON.parse(fs.readFileSync("data/trivia.json", "utf-8"));
  const triviaKeys = Object.keys(trivia);
  let badTrivia = 0;
  for (const id of triviaKeys) {
    if (!allIds.has(id)) warn(`trivia.json 存在孤立 ID: ${id}`);
    const text = trivia[id] || "";
    const ym = /(?:发行日期：|（)(\d{4})/.exec(text);
    const idYear = /^a?(\d{4})_/.exec(id)?.[1] || /^[mt](\d{4})_/.exec(id)?.[1];
    if (ym && idYear && Math.abs(Number(ym[1]) - Number(idYear)) > 2) {
      badTrivia++;
    }
    if (/live|concert|演唱|現場|现场|精選|精选|greatest hits/i.test(text) && text.startsWith("收录于")) {
      badTrivia++;
    }
  }
  console.log(`trivia 总条数: ${triviaKeys.length} | 缺失科普的 ID 数: ${allIds.size - triviaKeys.length} | 疑似错配/Live 文案: ${badTrivia}`);
} else {
  fail("缺少 data/trivia.json");
}

console.log("\n=== 4. 检查工作流与依赖 ===");
for (const wf of [".github/workflows/hydrate.yml", ".github/workflows/trivia.yml"]) {
  if (!fs.existsSync(wf)) warn(`缺少工作流文件 ${wf}`);
  else ok(`存在 ${wf}`);
}

process.exitCode = hasError ? 1 : 0;
