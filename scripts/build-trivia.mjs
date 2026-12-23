import fs from "fs";
import path from "path";

const TMDB_KEY = (process.env.TMDB_API_KEY || process.env.TMDB_KEY || "").trim();
const TMDB_BASE = "https://api.themoviedb.org/3";
const OUT_FILE = path.join("data", "trivia.json");
const CATEGORIES = ["movie", "tv", "animation", "music"];
const ID_PREFIX = {
  movie: "f",
  tv: "t",
  animation: "a",
  music: "m"
};

const COMPILATION_RE =
  /live|concert|演唱|現場|现场|精選|精选|greatest hits|best of|remix|音色系列|寶麗金.*系列|宝丽金.*系列|101|合辑|合輯|群星|various artists|全集|珍藏集?|作品集|復黑王|复黑王|紀念[輯集]?|纪念[辑集]?|典藏[輯集]?|anthology|compilation|discography/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function maskSecret(url = "") {
  return String(url).replace(/api_key=[^&]+/gi, "api_key=***");
}

function normalizeText(str = "") {
  return String(str)
    .toLowerCase()
    .replace(/[\s\u3000·•:：\-—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "")
    .trim();
}

function cleanTriviaText(str = "") {
  return String(str ?? "")
    .replace(/\r/g, "")
    .replace(/。{2,}/g, "。")
    .trim();
}

function isStaleMusicTrivia(old, itemYear) {
  if (!old) return true;
  if (old.startsWith("收录于") && COMPILATION_RE.test(old)) {
    return true;
  }
  if (old.startsWith("收录于")) {
    const m = /(?:发行日期：|（)(\d{4})/.exec(old);
    if (m && Math.abs(Number(m[1]) - Number(itemYear)) > 1) {
      return true;
    }
  }
  return false;
}

function isChineseOrigin(r) {
  if (["zh", "cn", "yue", "bo"].includes(r.original_language)) return true;
  if (
    Array.isArray(r.origin_country) &&
    r.origin_country.some((c) => ["CN", "HK", "TW", "MO"].includes(c))
  ) {
    return true;
  }
  return false;
}

function hasTitleOverlap(hit, candidates) {
  const titles = [
    hit?.title,
    hit?.name,
    hit?.original_title,
    hit?.original_name
  ]
    .map(normalizeText)
    .filter(Boolean);
  return candidates.some(
    (c) => c && titles.some((t) => t === c || t.includes(c) || c.includes(t))
  );
}

async function fetchJsonWithRetry(url, { retries = 2, baseDelay = 2500 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-Trivia/2.0" }
      });

      if (res.status === 401) {
        throw new Error(`TMDB 鉴权失败 (401)：${maskSecret(url)}`);
      }

      if (res.status === 429 || res.status === 403) {
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`⚠️ 限流 (${res.status})，等待 ${waitMs / 1000}s 后重试...`);
          await sleep(waitMs);
          continue;
        }
        return null;
      }

      if (!res.ok) {
        if (res.status !== 404) {
          console.warn(`⚠️ 请求失败 (${res.status})：${maskSecret(url)}`);
        }
        return null;
      }

      return await res.json();
    } catch (err) {
      if (String(err?.message || "").includes("TMDB 鉴权失败 (401)")) throw err;
      if (attempt < retries) {
        await sleep(1200);
      } else {
        console.warn(`⚠️ 网络错误：${maskSecret(url)} (${err?.message || err})`);
      }
    }
  }
  return null;
}

async function tmdbOverview(item, cat, year) {
  if (!TMDB_KEY) return "";

  const targetTitles = [item.sc, item.tc].map(normalizeText).filter(Boolean);

  if (item.tmdbId) {
    const types = cat === "tv" ? ["tv"] : cat === "movie" ? ["movie"] : ["movie", "tv"];
    for (const type of types) {
      const j = await fetchJsonWithRetry(
        `${TMDB_BASE}/${type}/${item.tmdbId}?api_key=${TMDB_KEY}&language=zh-CN`
      );
      if (!j?.id) continue;
      if (cat === "animation" && !hasTitleOverlap(j, targetTitles)) continue;
      if (j.overview?.trim()) return cleanTriviaText(j.overview);
    }
  }

  const searchTypes = cat === "tv" ? ["tv"] : cat === "movie" ? ["movie"] : ["movie", "tv"];
  const queries = [...new Set([item.sc, item.tc].filter(Boolean))];

  for (const strictYear of [true, false]) {
    for (const q of queries) {
      for (const type of searchTypes) {
        const yearParam =
          strictYear && year
            ? `&${type === "movie" ? "primary_release_year" : "first_air_date_year"}=${year}`
            : "";
        const url = `${TMDB_BASE}/search/${type}?api_key=${TMDB_KEY}&query=${encodeURIComponent(q)}&language=zh-CN${yearParam}`;
        const j = await fetchJsonWithRetry(url);
        const list = (j?.results || []).filter(isChineseOrigin);
        if (!list.length) continue;

        const scored = list
          .map((r) => {
            const title = normalizeText(r.title || r.name || "");
            const orig = normalizeText(r.original_title || r.original_name || "");
            const dStr = r.release_date || r.first_air_date || "";
            const y = dStr ? Number(dStr.slice(0, 4)) : 0;
            const yearDiff = year && y ? Math.abs(y - Number(year)) : 99;

            let score = 0;
            const exact = targetTitles.some((t) => title === t || orig === t);
            const partial = targetTitles.some(
              (t) => t.length >= 2 && (title.includes(t) || orig.includes(t))
            );
            if (exact) score += 100;
            else if (partial) score += 45;
            else return { r, score: -1, yearDiff };

            if (yearDiff === 0) score += 60;
            else if (yearDiff <= 2) score += 30;
            else if (yearDiff > 6 && !strictYear) return { r, score: -1, yearDiff };

            if (r.overview?.trim()) score += 20;
            return { r, score, yearDiff };
          })
          .filter((x) => x.score >= 45)
          .sort((a, b) => b.score - a.score);

        const hit = scored[0]?.r;
        if (hit?.overview?.trim()) return cleanTriviaText(hit.overview);
      }
    }
  }
  return "";
}

async function itunesTrivia(item, year) {
  const titleSc = (item.sc || item.tc || "").trim();
  const titleTc = (item.tc || item.sc || "").trim();
  if (!titleSc && !titleTc) return "";

  const artistParts = `${item.creator || ""}/${item.creatorTc || ""}`
    .split(/[/|、&]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const artist = artistParts[0] || "";

  const queries = [
    `${titleSc} ${artist}`.trim(),
    titleTc && titleTc !== titleSc ? `${titleTc} ${artist}`.trim() : ""
  ].filter(Boolean);

  const normTitles = [...new Set([titleSc, titleTc].map(normalizeText).filter(Boolean))];
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];

  for (const country of ["TW", "HK"]) {
    for (const q of [...new Set(queries)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=15&country=${country}`;
      const j = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 3500 });
      const pool = (j?.results || []).filter(
        (x) => x.collectionName && !COMPILATION_RE.test(x.collectionName)
      );
      if (!pool.length) continue;

      const ranked = pool
        .map((x) => {
          const tn = normalizeText(x.trackName || "");
          const an = normalizeText(x.artistName || "");
          if (!tn) return { x, score: -1, diff: 9999 };

          let score = 0;
          if (normTitles.some((t) => tn === t)) score += 100;
          else if (normTitles.some((t) => t.length >= 2 && (tn.includes(t) || t.includes(tn)))) {
            score += 45;
          } else {
            return { x, score: -1, diff: 9999 }; // 必须歌名命中，避免回退抓到无关歌曲
          }

          const artistOk = normArtists.some(
            (ac) => ac && (an === ac || an.includes(ac) || ac.includes(an))
          );
          if (artistOk) score += 60;
          else if (normArtists.length > 0) return { x, score: -1, diff: 9999 };

          const relYear = x.releaseDate ? Number(String(x.releaseDate).slice(0, 4)) : 0;
          const diff = relYear && year ? Math.abs(relYear - Number(year)) : 9999;
          if (diff === 0) score += 30;
          else if (diff === 1) score += 20;
          else if (diff > 5 && diff < 9999) score -= 10;

          return { x, score, diff };
        })
        .filter((item) => item.score >= 45)
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.diff - b.diff));

      const best = ranked[0]?.x;
      if (!best) continue;

      const cleanAlbum = best.collectionName
        .replace(/\s*[\[(]with [^\])]+[\])]/gi, "")
        .replace(/\s*-\s*(Single|EP)$/i, "")
        .trim();
      const rel = best.releaseDate ? String(best.releaseDate).slice(0, 4) : "";
      // 与 isStaleMusicTrivia 的 > 1 阈值严格对齐，防止相差 2 年反复删抓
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
  const db = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) : {};
  let added = 0;
  let cleaned = 0;
  let sanitized = 0;

  // 顺手清理已有条目里的 \r 和双句号（。。）
  for (const [id, val] of Object.entries(db)) {
    const fixed = cleanTriviaText(val);
    if (fixed !== val) {
      db[id] = fixed;
      sanitized++;
    }
  }

  for (const cat of CATEGORIES) {
    const file = path.join("data", `${cat}.json`);
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const prefix = ID_PREFIX[cat];

    // 先做 ID 前缀体检，防止 movie 仍为 m* 时污染音乐条目
    for (const [year, list] of Object.entries(data)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item?.id || !String(item.id).startsWith(prefix)) {
          throw new Error(
            `[${cat} ${year}] 检测到异常 ID "${item?.id}"（应以 "${prefix}" 开头），已中止以防污染 trivia.json！`
          );
        }
      }
    }

    for (const [year, list] of Object.entries(data)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const old = db[item.id];
        if (cat === "music") {
          if (old && !isStaleMusicTrivia(old, year)) continue;
          if (old) {
            delete db[item.id];
            cleaned++;
          }
          const t = await itunesTrivia(item, year);
          if (t) {
            db[item.id] = t;
            added++;
          }
          await sleep(1100);
        } else {
          if (old) continue;
          if (item.overview?.trim()) {
            db[item.id] = cleanTriviaText(item.overview);
            added++;
            continue;
          }
          if (!TMDB_KEY) continue;
          const t = await tmdbOverview(item, cat, year);
          if (t) {
            db[item.id] = t;
            added++;
          }
          await sleep(220);
        }
      }
    }
  }

  writeJsonAtomic(OUT_FILE, db);
  console.log(
    `✅ trivia.json 更新完成：文本清理 ${sanitized} 条，替换旧缓存 ${cleaned} 条，新增/更新 ${added} 条，总计 ${Object.keys(db).length} 条`
  );
  if (!TMDB_KEY) {
    console.warn("⚠️ 未配置 TMDB_API_KEY，本次仅更新了音乐/已有 overview 条目");
  }
}

main().catch((err) => {
  console.error(`❌ ${err?.message || err}`);
  process.exit(1);
});
