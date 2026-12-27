import fs from "fs";
import path from "path";

const CONFIG_PATH = path.join("data", "config.json");
if (!fs.existsSync(CONFIG_PATH)) {
  throw new Error(`Missing required config file: ${CONFIG_PATH}`);
}

const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const MUSIC_FILE = path.join("data", "music.json");
const OUT_FILE = path.join("data", "trivia.json");
const PREFIX = CONFIG.idPrefix?.music || "m";

const BAD_VERSION_RE = new RegExp(CONFIG.badVersionPatterns.join("|"), "i");
const COMPILATION_RE = new RegExp(CONFIG.compilationPatterns.join("|"), "i");
const VARIOUS_LABELS = new Set(CONFIG.variousArtistLabels || []);
const FORCE_ALL =
  process.argv.includes("--force-all") || process.env.FORCE_ALL === "true";

let toSc = (s) => String(s);
let toTc = (s) => String(s);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  return toSc(String(str))
    .toLowerCase()
    .replace(/[\s\u3000·•‧・．:：\-–—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "")
    .trim();
}

function cleanTriviaText(str = "") {
  return String(str ?? "")
    .replace(/\r/g, "")
    .replace(/。{2,}/g, "。")
    .trim();
}

function extractTriviaYear(text = "") {
  const m = /发行日期：(\d{4})|（(\d{4})\s*年发行）/.exec(String(text));
  return m ? Number(m[1] || m[2]) : 0;
}

function isStaleMusicTrivia(old, itemYear) {
  if (!old) return true;
  if (old.startsWith("收录于")) {
    const scOld = toSc(old);
    if (COMPILATION_RE.test(scOld) || BAD_VERSION_RE.test(scOld)) {
      return true;
    }
    const y = extractTriviaYear(old);
    if (y && Math.abs(y - Number(itemYear)) > 1) {
      return true;
    }
  }
  return false;
}

function isVariousArtist(rawCreator = "") {
  const norm = normalizeText(rawCreator);
  return [...VARIOUS_LABELS].some((lbl) => norm.includes(normalizeText(lbl)));
}

async function fetchJsonWithRetry(url, { retries = 2, baseDelay = 2500 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-Trivia/4.0" }
      });

      if (res.status === 429 || res.status === 403) {
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`Rate limited (${res.status}), waiting ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
        return null;
      }

      if (!res.ok) {
        if (res.status !== 404) {
          console.warn(`Request failed (${res.status}): ${url}`);
        }
        return null;
      }

      return await res.json();
    } catch (err) {
      if (attempt < retries) {
        await sleep(1200);
      } else {
        console.warn(`Network error: ${url} (${err?.message || err})`);
      }
    }
  }
  return null;
}

async function itunesTrivia(item, year) {
  const titleSc = (item.sc || "").trim();
  const titleTc = toTc(titleSc);
  if (!titleSc) return "";

  const artistParts = (item.creator || "")
    .split(/[/|、&]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const artist = artistParts[0] || "";
  const various = isVariousArtist(item.creator || "");

  const queries = [
    `${titleSc} ${artist}`.trim(),
    titleTc && titleTc !== titleSc ? `${titleTc} ${toTc(artist)}`.trim() : ""
  ].filter(Boolean);

  const normTitle = normalizeText(titleSc);
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];
  const hasArtistList = normArtists.length > 0 && !various;
  const countries =
    item.region === "HK" ? CONFIG.music.hkFirstStores : CONFIG.music.stores;

  for (const country of countries) {
    if (country === "US") continue;
    for (const q of [...new Set(queries)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${CONFIG.music.searchLimit}&country=${country}`;
      const j = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 3500 });
      await sleep(300);

      const pool = (j?.results || []).filter((x) => {
        if (!x.collectionName) return false;
        const scText = toSc(`${x.trackName || ""} ${x.collectionName}`);
        return !COMPILATION_RE.test(toSc(x.collectionName)) && !BAD_VERSION_RE.test(scText);
      });
      if (!pool.length) continue;

      const ranked = pool
        .map((x) => {
          const rawArtist = x.artistName || "";
          const tn = normalizeText(x.trackName || "");
          const an = normalizeText(rawArtist);
          if (!tn || !normTitle) return { x, score: -1, diff: 9999 };

          let score = 0;
          if (tn === normTitle) score += 100;
          else if (normTitle.length >= 2 && (tn.includes(normTitle) || normTitle.includes(tn))) {
            score += 45;
          } else {
            return { x, score: -1, diff: 9999 };
          }

          const artistOk =
            hasArtistList &&
            normArtists.some((ac) => ac && (an === ac || an.includes(ac) || ac.includes(an)));
          const returnedHasCjk = /[\u4e00-\u9fff]/.test(rawArtist);
          if (hasArtistList && !artistOk && returnedHasCjk) {
            return { x, score: -1, diff: 9999 };
          }

          if (artistOk) score += 60;
          else if (hasArtistList) score -= 30;

          const relYear = x.releaseDate ? Number(String(x.releaseDate).slice(0, 4)) : 0;
          const diff = relYear && year ? Math.abs(relYear - Number(year)) : 9999;
          if (diff === 0) score += 30;
          else if (diff === 1) score += 20;
          else if (diff > 5 && diff < 9999) score -= 10;

          return { x, score, diff };
        })
        .filter((r) => r.score >= 45)
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.diff - b.diff));

      const best = ranked[0]?.x;
      if (!best) continue;

      const cleanAlbum = best.collectionName
        .replace(/\s*[\[(]with [^\])]+[\])]/gi, "")
        .replace(/\s*-\s*(Single|EP)$/i, "")
        .trim();
      const rel = best.releaseDate ? String(best.releaseDate).slice(0, 4) : "";
      const relNote =
        rel && Math.abs(Number(rel) - Number(year)) <= 1 ? `（${rel} 年发行）` : "";

      return cleanTriviaText(
        `收录于 ${artist || best.artistName} 专辑《${cleanAlbum}》${relNote}，是 ${year} 年极具代表性的华语金曲。`
      );
    }
  }
  return "";
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

async function main() {
  try {
    const OpenCC = (await import("opencc-js")).default;
    toSc = OpenCC.Converter({ from: "t", to: "cn" });
    toTc = OpenCC.Converter({ from: "cn", to: "twp" });
  } catch {
    console.warn("opencc-js not installed; proceeding without Traditional/Simplified conversion.");
  }

  if (!fs.existsSync(MUSIC_FILE)) {
    throw new Error(`Missing ${MUSIC_FILE}`);
  }
  const musicData = JSON.parse(fs.readFileSync(MUSIC_FILE, "utf8"));
  const validIds = new Set();

  for (const [year, list] of Object.entries(musicData)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.id || !String(item.id).startsWith(PREFIX)) {
        throw new Error(
          `[music ${year}] Unexpected ID "${item?.id}" (expected prefix "${PREFIX}"). Aborting.`
        );
      }
      validIds.add(item.id);
    }
  }

  const db = fs.existsSync(OUT_FILE)
    ? JSON.parse(fs.readFileSync(OUT_FILE, "utf8"))
    : {};
  let pruned = 0;
  let added = 0;
  let replaced = 0;
  let sanitized = 0;

  for (const [id, val] of Object.entries(db)) {
    if (!validIds.has(id)) {
      delete db[id];
      pruned++;
      continue;
    }
    const fixed = cleanTriviaText(val);
    if (fixed !== val) {
      db[id] = fixed;
      sanitized++;
    }
  }

  for (const [year, list] of Object.entries(musicData)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const old = db[item.id];
      if (old && !FORCE_ALL && !isStaleMusicTrivia(old, year)) continue;
      if (old) {
        delete db[item.id];
        replaced++;
      }
      const t = await itunesTrivia(item, year);
      if (t) {
        db[item.id] = t;
        added++;
      }
      await sleep(CONFIG.music.delayMs || 900);
    }
  }

  writeJsonAtomic(OUT_FILE, db);
  console.log(
    `Updated trivia.json: pruned=${pruned}, sanitized=${sanitized}, replaced=${replaced}, added=${added}, total=${Object.keys(db).length}`
  );
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
