import fs from "fs";
import path from "path";

const CATEGORIES = ["movie", "tv", "animation", "music"];
const ID_PREFIX = {
  movie: "f",
  tv: "t",
  animation: "a",
  music: "m"
};

let hasError = false;

function fail(msg) {
  console.error(`❌ ${msg}`);
  hasError = true;
}

function warn(msg) {
  console.warn(`⚠️ ${msg}`);
}

console.log("=== 1. 检查 index.html 与前端文件 ===");
if (!fs.existsSync("index.html")) {
  fail("缺少 index.html");
} else {
  const html = fs.readFileSync("index.html", "utf8");
  const cspCount = (html.match(/http-equiv=["']Content-Security-Policy["']/gi) || []).length;
  if (cspCount !== 1) {
    fail(`index.html 存在 ${cspCount} 个 CSP 标签（应恰好为 1 个）`);
  } else {
    console.log("✅ CSP 标签唯一");
  }

  const ogTitleCount = (html.match(/property=["']og:title["']/gi) || []).length;
  if (ogTitleCount !== 1) {
    fail(`index.html 存在 ${ogTitleCount} 个 og:title 标签（应恰好为 1 个）`);
  } else {
    console.log("✅ og:title 标签唯一");
  }

  if (html.includes("og-cover.jpg") && !fs.existsSync("og-cover.jpg")) {
    warn("index.html 引用了 og-cover.jpg，但仓库根目录缺少该文件（分享卡片可能 404）");
  }
}

if (!fs.existsSync("app.js")) {
  fail("缺少 app.js");
} else {
  console.log("✅ app.js 存在");
}

console.log("\n=== 2. 检查 data/*.json 数据质量 ===");
const allIds = new Map(); // id -> category

for (const cat of CATEGORIES) {
  const filePath = path.join("data", `${cat}.json`);
  if (!fs.existsSync(filePath)) {
    fail(`缺少 ${filePath}`);
    continue;
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    fail(`${filePath} JSON 解析失败：${err.message}`);
    continue;
  }

  const catIds = new Set();
  const prefix = ID_PREFIX[cat];
  let total = 0;
  let noPoster = 0;
  let noPreview = 0;
  let badUrl = 0;
  let badIdFormat = 0;
  const badIdSamples = [];

  for (const [year, list] of Object.entries(data)) {
    if (!/^\d{4}$/.test(year)) {
      warn(`[${cat}] 存在非 4 位年份键：${year}`);
    }
    if (!Array.isArray(list)) {
      fail(`[${cat}] ${year} 的值不是数组`);
      continue;
    }

    const idPattern = new RegExp(`^${prefix}${year}_\\d+$`);

    for (const item of list) {
      total++;

      if (!item || !item.id) {
        fail(`[${cat} ${year}] 存在缺少 id 的条目`);
        continue;
      }

      if (!idPattern.test(item.id)) {
        badIdFormat++;
        if (badIdSamples.length < 10) badIdSamples.push(`${item.id}(应在 ${year})`);
      }

      if (catIds.has(item.id)) {
        fail(`[${cat}] 存在分类内重复 ID：${item.id}`);
      } else if (allIds.has(item.id)) {
        fail(`[${cat}] 与 [${allIds.get(item.id)}] 存在跨分类重复 ID：${item.id}`);
      }
      catIds.add(item.id);
      allIds.set(item.id, cat);

      if (!item.sc && !item.tc) {
        fail(`[${cat} ${year}] ${item.id} 缺少标题 (sc/tc)`);
      }

      if (item.year && String(item.year) !== String(year)) {
        warn(`[${cat} ${year}] ${item.id} 的 year 字段 (${item.year}) 与所在年份键不一致`);
      }

      if (!item.poster) {
        noPoster++;
      } else if (!/^https?:\/\//i.test(String(item.poster))) {
        badUrl++;
      }

      if (cat === "music" && !item.previewUrl) {
        noPreview++;
      }
    }
  }

  if (badIdFormat > 0) {
    fail(
      `[${cat}] 有 ${badIdFormat} 条 ID 前缀/格式错误（应为 ${prefix}YYYY_N），示例：${badIdSamples.join(", ")}`
    );
  }
  if (badUrl > 0) {
    warn(`[${cat}] 有 ${badUrl} 条 poster 不是有效 http(s) URL`);
  }

  if (total === 0) {
    fail(`[${cat}] 数据为空（0 条）`);
  } else if (noPoster === total) {
    fail(`[${cat}] 所有 ${total} 条记录均缺海报/封面！`);
  }

  const previewInfo = cat === "music" ? ` | 缺试听: ${noPreview}` : "";
  console.log(`✅ [${cat}] 总计 ${total} 条 | 缺海报: ${noPoster}${previewInfo}`);
}

console.log("\n=== 3. 检查 data/trivia.json ===");
const triviaPath = path.join("data", "trivia.json");
if (!fs.existsSync(triviaPath)) {
  warn("缺少 data/trivia.json");
} else {
  let trivia = null;
  try {
    trivia = JSON.parse(fs.readFileSync(triviaPath, "utf8"));
  } catch (err) {
    fail(`data/trivia.json JSON 解析失败：${err.message}`);
  }

  if (trivia && typeof trivia === "object") {
    const entries = Object.entries(trivia);
    const orphanIds = [];
    const yearMismatch = [];
    const dirtyChars = [];

    for (const [id, val] of entries) {
      if (!allIds.has(id)) orphanIds.push(id);

      const text = String(val ?? "");
      if (text.includes("\r") || text.includes("。。")) {
        dirtyChars.push(id);
      }

      const idYear = /^[afmt](\d{4})_/.exec(id)?.[1];
      if (idYear && text.startsWith("收录于")) {
        const m = /(?:发行日期：|（)(\d{4})/.exec(text);
        if (m && Math.abs(Number(m[1]) - Number(idYear)) > 1) {
          yearMismatch.push(`${id}(文案${m[1]})`);
        }
      }
    }

    if (orphanIds.length > 0) {
      warn(
        `trivia.json 存在 ${orphanIds.length} 个孤立 ID，示例：${orphanIds.slice(0, 15).join(", ")}`
      );
    }
    if (yearMismatch.length > 0) {
      warn(
        `trivia.json 存在 ${yearMismatch.length} 条音乐文案年份差 > 1 年，示例：${yearMismatch.slice(0, 15).join(", ")}`
      );
    }
    if (dirtyChars.length > 0) {
      warn(
        `trivia.json 存在 ${dirtyChars.length} 条含换行符(\\r)或双句号(。。)，示例：${dirtyChars.slice(0, 15).join(", ")}`
      );
    }

    console.log(`✅ trivia.json 共 ${entries.length} 条`);
  }
}

console.log("\n=== 4. 检查脚本与工作流配置 ===");
const hydrateScript = path.join("scripts", "hydrate.mjs");
const hydrateYml = path.join(".github", "workflows", "hydrate.yml");

if (!fs.existsSync(hydrateScript)) {
  fail(`缺少 ${hydrateScript}`);
} else {
  const code = fs.readFileSync(hydrateScript, "utf8");
  for (const token of ["MANUAL_OVERRIDES", "ID_PREFIX", "verifyTmdbKey"]) {
    if (!code.includes(token)) warn(`${hydrateScript} 缺少预期的关键字：${token}`);
  }
}

if (!fs.existsSync(hydrateYml)) {
  fail(`缺少 ${hydrateYml}`);
} else {
  const yml = fs.readFileSync(hydrateYml, "utf8");
  if (!yml.includes("retry_missing")) warn(`${hydrateYml} 缺少 retry_missing 输入参数`);
  if (!yml.includes("TMDB_API_KEY")) warn(`${hydrateYml} 未引用 TMDB_API_KEY`);
  if (!yml.includes("verify.mjs")) warn(`${hydrateYml} 提交前未运行 verify.mjs`);
}

console.log("\n=== 5. Music previewUrl integrity & duplicate check ===");
const musicPath = path.join("data", "music.json");
if (fs.existsSync(musicPath)) {
  try {
    const musicData = JSON.parse(fs.readFileSync(musicPath, "utf8"));
    const ALLOWED_AUDIO_HOST = /(^|\.)(apple\.com|mzstatic\.com|dzcdn\.net)$/i;
    const previewMap = new Map();
    const badAudioHosts = [];

    for (const [year, list] of Object.entries(musicData)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item?.previewUrl) continue;
        const urlStr = String(item.previewUrl).trim();
        try {
          const u = new URL(urlStr);
          if (u.protocol !== "https:" || !ALLOWED_AUDIO_HOST.test(u.hostname)) {
            badAudioHosts.push(`${item.id} (${year} ${item.sc || item.tc}): ${u.hostname}`);
          }
        } catch {
          badAudioHosts.push(`${item.id} (${year} ${item.sc || item.tc}): invalid URL`);
        }

        const key = urlStr.split("?")[0];
        if (!previewMap.has(key)) previewMap.set(key, []);
        previewMap.get(key).push(`${item.id} (${year} ${item.sc || item.tc})`);
      }
    }

    if (badAudioHosts.length > 0) {
      fail(`Found ${badAudioHosts.length} unexpected previewUrl host(s):\n  - ${badAudioHosts.join("\n  - ")}`);
    } else {
      console.log("OK: All previewUrls use HTTPS on allowed Apple/Deezer hosts.");
    }

    const duplicates = [...previewMap.entries()].filter(([, items]) => items.length > 1);
    if (duplicates.length > 0) {
      warn(`Found ${duplicates.length} duplicate previewUrl group(s):`);
      for (const [url, items] of duplicates) {
        warn(`  Duplicate (${items.length}): ${items.join(" | ")} -> ${url.slice(0, 90)}`);
      }
    } else {
      console.log("OK: No duplicate previewUrls found.");
    }
  } catch (err) {
    fail(`Failed to scan music previewUrls: ${err.message}`);
  }
}

if (hasError) {
  console.error("\n❌ 校验未通过，请先修复上述错误。");
  process.exit(1);
}
console.log("\n🎉 校验全部通过！");
