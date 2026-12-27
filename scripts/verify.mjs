import fs from "fs";
import path from "path";

let hasError = false;

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  hasError = true;
}

function warn(msg) {
  console.warn(`WARN: ${msg}`);
}

function isAllowedHttpsUrl(urlStr, allowedHosts) {
  try {
    const u = new URL(String(urlStr).trim());
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return allowedHosts.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

console.log("=== 1. Verify data/config.json & data/overrides.json ===");
const configPath = path.join("data", "config.json");
const overridesPath = path.join("data", "overrides.json");
let CONFIG = null;

if (!fs.existsSync(configPath)) {
  fail(`Missing ${configPath}`);
} else {
  try {
    CONFIG = JSON.parse(fs.readFileSync(configPath, "utf8"));
    for (const key of [
      "categories",
      "idPrefix",
      "allowedRegions",
      "music",
      "allowedAudioHosts",
      "allowedPosterHosts",
      "badVersionPatterns",
      "compilationPatterns"
    ]) {
      if (!CONFIG[key]) fail(`${configPath} is missing required key: ${key}`);
    }
    if (
      !Array.isArray(CONFIG.categories) ||
      CONFIG.categories.length !== 1 ||
      CONFIG.categories[0] !== "music"
    ) {
      fail(`${configPath} categories must be ["music"].`);
    }
    console.log("OK: data/config.json loaded and valid.");
  } catch (err) {
    fail(`${configPath} JSON parse failed: ${err.message}`);
  }
}

if (!CONFIG) {
  process.exit(1);
}

for (const stale of [
  "data/movie.json",
  "data/tv.json",
  "data/animation.json",
  "data/raw/movie.json",
  "data/raw/tv.json",
  "data/raw/animation.json"
]) {
  if (fs.existsSync(stale)) {
    warn(`Leftover non-music file still exists: ${stale}`);
  }
}

if (!fs.existsSync(overridesPath)) {
  warn(`Missing ${overridesPath} (optional).`);
} else {
  try {
    const overrides = JSON.parse(fs.readFileSync(overridesPath, "utf8"));
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
      fail(`${overridesPath} must be a JSON object.`);
    } else {
      for (const [k, v] of Object.entries(overrides)) {
        if (!k.startsWith("music:")) {
          warn(`${overridesPath} contains non-music entry: ${k}`);
        }
        if (v?.fallbackPoster && !isAllowedHttpsUrl(v.fallbackPoster, CONFIG.allowedPosterHosts)) {
          fail(`${overridesPath} entry "${k}" has disallowed fallbackPoster URL.`);
        }
      }
      console.log(`OK: data/overrides.json valid (${Object.keys(overrides).length} entries).`);
    }
  } catch (err) {
    fail(`${overridesPath} JSON parse failed: ${err.message}`);
  }
}

const PREFIX = CONFIG.idPrefix?.music || "m";
const ALLOWED_REGIONS = new Set(CONFIG.allowedRegions);

console.log("\n=== 2. Verify index.html & app.js ===");
if (!fs.existsSync("index.html")) {
  fail("Missing index.html");
} else {
  const html = fs.readFileSync("index.html", "utf8");
  const cspCount = (html.match(/http-equiv=["']Content-Security-Policy["']/gi) || []).length;
  if (cspCount !== 1) fail(`index.html has ${cspCount} CSP tags (expected 1).`);
  else console.log("OK: Unique CSP tag.");

  const ogTitleCount = (html.match(/property=["']og:title["']/gi) || []).length;
  if (ogTitleCount !== 1) fail(`index.html has ${ogTitleCount} og:title tags (expected 1).`);
  else console.log("OK: Unique og:title tag.");

  if (html.includes("image.tmdb.org") || html.includes("i.ytimg.com")) {
    warn("index.html still references TMDB/YouTube image hosts in CSP.");
  }
  if (html.includes("og-cover.jpg") && !fs.existsSync("og-cover.jpg")) {
    warn("index.html references og-cover.jpg, but the file is missing at repo root.");
  }
}

if (!fs.existsSync("app.js")) fail("Missing app.js");
else console.log("OK: app.js exists.");

console.log("\n=== 3. Verify data/music.json integrity ===");
const allIds = new Set();
const musicPath = path.join("data", "music.json");
let musicData = null;

if (!fs.existsSync(musicPath)) {
  fail(`Missing ${musicPath}`);
} else {
  try {
    musicData = JSON.parse(fs.readFileSync(musicPath, "utf8"));
  } catch (err) {
    fail(`${musicPath} JSON parse failed: ${err.message}`);
  }
}

if (musicData) {
  let total = 0;
  let noPoster = 0;
  let noPreview = 0;
  let badPosterHosts = [];
  let badRegions = [];
  let badIdSamples = [];
  let badIdFormat = 0;
  let legacyFieldCount = 0;

  for (const [year, list] of Object.entries(musicData)) {
    if (!/^\d{4}$/.test(year)) warn(`[music] Non-4-digit year key: ${year}`);
    if (!Array.isArray(list)) {
      fail(`[music] ${year} value is not an array.`);
      continue;
    }

    const idPattern = new RegExp(`^${PREFIX}${year}_\\d+$`);

    for (const item of list) {
      total++;
      if (!item || !item.id) {
        fail(`[music ${year}] Missing id field.`);
        continue;
      }

      if (!idPattern.test(item.id)) {
        badIdFormat++;
        if (badIdSamples.length < 10) badIdSamples.push(`${item.id}(in ${year})`);
      }

      if (allIds.has(item.id)) fail(`[music] Duplicate ID: ${item.id}`);
      allIds.add(item.id);

      if (!item.sc && !item.tc) fail(`[music ${year}] ${item.id} missing title.`);
      if (item.year && String(item.year) !== String(year)) {
        warn(`[music ${year}] ${item.id} year field (${item.year}) mismatches key.`);
      }
      if (item.region && !ALLOWED_REGIONS.has(item.region)) {
        badRegions.push(`${item.id}:${item.region}`);
      }
      if ("tmdbId" in item || "trailerKey" in item || "overview" in item) {
        legacyFieldCount++;
      }

      if (!item.poster) noPoster++;
      else if (!isAllowedHttpsUrl(item.poster, CONFIG.allowedPosterHosts)) {
        badPosterHosts.push(`${item.id}: ${item.poster}`);
      }

      if (!item.previewUrl) noPreview++;
    }
  }

  if (badIdFormat > 0) {
    fail(`[music] ${badIdFormat} invalid ID(s) (expected ${PREFIX}YYYY_N): ${badIdSamples.join(", ")}`);
  }
  if (badPosterHosts.length > 0) {
    fail(`[music] ${badPosterHosts.length} disallowed poster URL(s): ${badPosterHosts.slice(0, 5).join(" | ")}`);
  }
  if (badRegions.length > 0) {
    warn(`[music] ${badRegions.length} region value(s) not in config.allowedRegions: ${badRegions.slice(0, 10).join(", ")}`);
  }
  if (legacyFieldCount > 0) {
    warn(`[music] ${legacyFieldCount} item(s) still contain legacy overview/tmdbId/trailerKey fields.`);
  }
  if (total === 0) fail("[music] Empty dataset (0 items).");
  else if (noPoster === total) fail(`[music] All ${total} items are missing covers!`);

  console.log(`OK: [music] total=${total} | missing cover=${noPoster} | missing preview=${noPreview}`);
}

console.log("\n=== 4. Verify data/trivia.json ===");
const triviaPath = path.join("data", "trivia.json");
if (!fs.existsSync(triviaPath)) {
  warn("Missing data/trivia.json (optional).");
} else {
  try {
    const trivia = JSON.parse(fs.readFileSync(triviaPath, "utf8"));
    const entries = Object.entries(trivia || {});
    const prefixRe = new RegExp(`^${PREFIX}(\\d{4})_`);
    const orphanIds = [];
    const yearMismatch = [];
    const dirtyChars = [];

    for (const [id, val] of entries) {
      if (!allIds.has(id)) orphanIds.push(id);
      const text = String(val ?? "");
      if (text.includes("\r") || text.includes("。。")) dirtyChars.push(id);
      const idYear = prefixRe.exec(id)?.[1];
      if (idYear && text.startsWith("收录于")) {
        const m = /发行日期：(\d{4})|（(\d{4})\s*年发行）/.exec(text);
        const y = m ? Number(m[1] || m[2]) : 0;
        if (y && Math.abs(y - Number(idYear)) > 1) {
          yearMismatch.push(`${id}(${y})`);
        }
      }
    }

    if (orphanIds.length) warn(`trivia.json has ${orphanIds.length} orphan IDs (sample: ${orphanIds.slice(0, 15).join(", ")})`);
    if (yearMismatch.length) warn(`trivia.json has ${yearMismatch.length} music year mismatches (sample: ${yearMismatch.slice(0, 15).join(", ")})`);
    if (dirtyChars.length) warn(`trivia.json has ${dirtyChars.length} entries with \\r or double periods.`);
    console.log(`OK: trivia.json entries=${entries.length}`);
  } catch (err) {
    fail(`data/trivia.json JSON parse failed: ${err.message}`);
  }
}

console.log("\n=== 5. Verify scripts & workflow config ===");
const hydrateScript = path.join("scripts", "hydrate.mjs");
const hydrateYml = path.join(".github", "workflows", "hydrate.yml");

if (!fs.existsSync(hydrateScript)) fail(`Missing ${hydrateScript}`);
else {
  const code = fs.readFileSync(hydrateScript, "utf8");
  if (!code.includes("config.json")) warn(`${hydrateScript} missing config.json reference.`);
  if (/tmdb/i.test(code)) warn(`${hydrateScript} still references TMDB.`);
}

if (!fs.existsSync(hydrateYml)) fail(`Missing ${hydrateYml}`);
else {
  const yml = fs.readFileSync(hydrateYml, "utf8");
  if (!yml.includes("retry_missing")) warn(`${hydrateYml} missing retry_missing input.`);
  if (!yml.includes("verify.mjs")) warn(`${hydrateYml} missing verify.mjs gate.`);
  if (/tmdb/i.test(yml)) warn(`${hydrateYml} still references TMDB.`);
}

console.log("\n=== 6. Music previewUrl integrity & duplicate check ===");
if (musicData) {
  const previewMap = new Map();
  const badAudioHosts = [];

  for (const [year, list] of Object.entries(musicData)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.previewUrl) continue;
      const urlStr = String(item.previewUrl).trim();
      if (!isAllowedHttpsUrl(urlStr, CONFIG.allowedAudioHosts)) {
        badAudioHosts.push(`${item.id} (${year} ${item.sc || item.tc}): ${urlStr}`);
      }
      const key = urlStr.split("?")[0];
      if (!previewMap.has(key)) previewMap.set(key, []);
      previewMap.get(key).push(`${item.id} (${year} ${item.sc || item.tc})`);
    }
  }

  if (badAudioHosts.length > 0) {
    fail(`Found ${badAudioHosts.length} disallowed previewUrl host(s):\n - ${badAudioHosts.join("\n - ")}`);
  } else {
    console.log("OK: All previewUrls use HTTPS on allowed audio hosts.");
  }

  const duplicates = [...previewMap.entries()].filter(([, items]) => items.length > 1);
  if (duplicates.length > 0) {
    warn(`Found ${duplicates.length} duplicate previewUrl group(s):`);
    for (const [url, items] of duplicates) {
      warn(` Duplicate (${items.length}): ${items.join(" | ")} -> ${url.slice(0, 90)}`);
    }
  } else {
    console.log("OK: No duplicate previewUrls found.");
  }
}

if (hasError) {
  console.error("\nFAIL: Verification failed.");
  process.exit(1);
}
console.log("\nOK: All checks passed.");
