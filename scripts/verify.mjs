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
  else ok("index.html Meta 标签无重复");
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
  const catIds = new Set();
  const posterMap = new Map();
  const dirtyTc = [];

  for (const [year, list] of Object.entries(data)) {
    const rawLen = raw[year]?.length || 0;
    if (list.length !== rawLen) {
      warn(`[${cat} ${year}] 条目数 (${list.length}) 与 raw (${rawLen}) 不一致`);
    }

    for (const item of list) {
      total++;
      if (catIds.has(item.id)) fail(`[${cat}] 存在重复 ID: ${item.id}`);
      catIds.add(item.id);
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

  const dupPosters = [...posterMap.entries()].filter(([, titles]) => titles.length > 1);
  if (dupPosters.length) {
    warn(`[${cat}] 发现 ${dupPosters.length} 组共用相同海报的条目（排查是否串台）:`);
    dupPosters.slice(0, 15).forEach(([url, titles]) => {
      console.log(`    - ${titles.join(" / ")} -> ${url.slice(-28)}`);
    });
  } else {
    ok(`[${cat}] 无共用海报的串台条目`);
  }

  if (dirtyTc.length) {
    warn(`[${cat}] 疑似异常繁体译名: ${dirtyTc.join(", ")}`);
  }
}

console.log("\n=== 3. 检查 data/trivia.json ===");
if (fs.existsSync("data/trivia.json")) {
  try {
    const trivia = JSON.parse(fs.readFileSync("data/trivia.json", "utf-8"));
    const triviaKeys = Object.keys(trivia);
    let badTrivia = 0;
    for (const id of triviaKeys) {
      if (!allIds.has(id)) warn(`trivia.json 存在孤立 ID: ${id}`);
      const text = trivia[id] || "";
      const ym = /(?:发行日期：|（)(\d{4})/.exec(text);
      const idYear = /^[amt](\d{4})_/.exec(id)?.[1];
      if (ym && idYear && Math.abs(Number(ym[1]) - Number(idYear)) > 2) {
        badTrivia++;
      }
      if (/live|concert|演唱|現場|现场|精選|精选|greatest hits|best of|remix/i.test(text) && text.startsWith("收录于")) {
        badTrivia++;
      }
    }
    console.log(`trivia 总条数: ${triviaKeys.length} | 疑似错配年份或 Live/精选文案: ${badTrivia}`);
    if (badTrivia === 0) ok("trivia.json 无错配年份或 Live/精选文案");
  } catch (e) {
    fail(`data/trivia.json 解析失败: ${e.message}`);
  }
} else {
  fail("缺少 data/trivia.json");
}

console.log("\n=== 4. 检查工作流配置 ===");
const hydrateWf = ".github/workflows/hydrate.yml";
if (fs.existsSync(hydrateWf)) {
  const yml = fs.readFileSync(hydrateWf, "utf-8");
  if (yml.includes("retry_missing")) ok("hydrate.yml 已配置 retry_missing 手动参数");
  else warn("hydrate.yml 尚未更新 retry_missing 参数");
} else {
  fail(`缺少 ${hydrateWf}`);
}

if (fs.existsSync(".github/workflows/trivia.yml")) ok("存在 .github/workflows/trivia.yml");
else warn("缺少 .github/workflows/trivia.yml");

if (fs.existsSync("missing-report.txt")) {
  const lines = fs.readFileSync("missing-report.txt", "utf-8").split("\n").filter(Boolean);
  console.log(`\nmissing-report.txt 当前记录数: ${lines.length} 条`);
}

process.exitCode = hasError ? 1 : 0;
