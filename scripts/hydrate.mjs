import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const rawToTc = OpenCC.Converter({ from: "cn", to: "tw" });

// 修正 opencc-js (cn -> tw) 常见的演员姓氏/专名误转，避免影响如「瀋陽」等地名
const TC_NAME_FIXES = [
  ["餘安安", "余安安"],
  ["餘文樂", "余文樂"],
  ["餘少群", "余少群"],
  ["餘慕蓮", "余慕蓮"],
  ["餘家倫", "余家倫"],
  ["餘天", "余天"],
  ["瀋海蓉", "沈海蓉"],
  ["瀋騰", "沈騰"],
  ["瀋殿霞", "沈殿霞"],
  ["瀋傲君", "沈傲君"]
];

function toTc(str = "") {
  let out = rawToTc(String(str));
  for (const [wrong, right] of TC_NAME_FIXES) {
    if (out.includes(wrong)) out = out.replaceAll(wrong, right);
  }
  return out;
}

const TMDB_KEY = (process.env.TMDB_API_KEY || process.env.TMDB_KEY || "").trim();
const TMDB_BASE = "https://api.themoviedb.org/3";
const CATEGORIES = ["movie", "tv", "animation", "music"];
const ID_PREFIX = {
  movie: "f",
  tv: "t",
  animation: "a",
  music: "m"
};

const args = process.argv.slice(2);
const RETRY_MISSING =
  args.includes("--retry-missing") || process.env.RETRY_MISSING === "true";
const ONLY_CATEGORY = (
  args.find((a) => a.startsWith("--category="))?.split("=")[1] ||
  process.env.ONLY_CATEGORY ||
  ""
).trim();

const MANUAL_OVERRIDES = {
  "movie:2003:黑狗来了": { altQuery: "黑狗來了", altYear: 2004, tmdbType: "movie" },
  "tv:1995:壹号皇庭IV": { altQuery: "壹號皇庭", altYear: 1992, tmdbType: "tv" },
  "tv:2024:庆余年第二季": { altQuery: "庆余年", altYear: 2019, tmdbType: "tv" },
  "animation:2019:重甲机神：神降临": { altQuery: "重甲機神：神降臨", altYear: 2019, tmdbType: "movie" },
  "tv:1999:刑事侦缉档案IV": { tmdbId: 210560, tmdbType: "tv", useBackdrop: true },
  "tv:1981:长白山上": { altQuery: "長白山上", altYear: 1970, tmdbType: "tv" },
  "animation:1980:好小子-红叶少棒": { altQuery: "紅葉少棒", altYear: 1980, tmdbType: "movie" },
  "animation:1983:乌龙院": { altQuery: "烏龍院", altYear: 1984, tmdbType: "movie" },
  "animation:1991:十万个为什么": { altQuery: "十萬個為什麼", tmdbType: "tv" },
  "animation:1997:牙刷家族": { altQuery: "The Toothbrush Family", altYear: 1999, tmdbType: "tv" },
  "animation:2000:新蓝皮鼠和大脸猫": { altQuery: "蓝皮鼠和大脸猫", altYear: 1994, tmdbType: "tv" },
  "animation:2007:福娃奥运漫游记": { altQuery: "The Olympic Adventures of Fuwa", altYear: 2007, tmdbType: "tv" },
  "animation:2013:开心超人大电影": { altQuery: "开心超人", altYear: 2013, tmdbType: "movie" }
};

let rateLimitHits = 0;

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

function isChineseOrigin(item) {
  const langs = ["zh", "cn", "yue", "bo"];
  if (langs.includes(item.original_language)) return true;
  if (
    Array.isArray(item.origin_country) &&
    item.origin_country.some((c) => ["CN", "HK", "TW", "MO"].includes(c))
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

async function fetchJsonWithRetry(url, { retries = 3, baseDelay = 2000 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-Hydrator/2.1" }
      });

      if (res.status === 401) {
        throw new Error(`鉴权失败 (401)：${maskSecret(url)}`);
      }

      if (res.status === 429 || res.status === 403) {
        rateLimitHits++;
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`⚠️ 限流 (${res.status})，等待 ${waitMs / 1000}s 后重试...`);
          await sleep(waitMs);
          continue;
        }
        console.warn(`⚠️ 连续限流放弃 (${res.status})：${maskSecret(url)}`);
        return { rateLimited: true, data: null };
      }

      if (!res.ok) {
        if (res.status !== 404) {
          console.warn(`⚠️ 请求失败 (${res.status})：${maskSecret(url)}`);
        }
        return { rateLimited: false, data: null };
      }

      return { rateLimited: false, data: await res.json() };
    } catch (err) {
      if (String(err?.message || "").includes("鉴权失败 (401)")) throw err;
      if (attempt < retries) {
        await sleep(1500);
      } else {
        console.warn(`⚠️ 网络错误：${maskSecret(url)} (${err?.message || err})`);
      }
    }
  }
  return { rateLimited: false, data: null };
}

async function verifyTmdbKey() {
  if (!TMDB_KEY) {
    throw new Error("缺少 TMDB_API_KEY（或 TMDB_KEY），已中止运行以防覆写现有数据。");
  }
  const { data, rateLimited } = await fetchJsonWithRetry(
    `${TMDB_BASE}/configuration?api_key=${TMDB_KEY}`,
    { retries: 2, baseDelay: 2000 }
  );
  if (rateLimited) {
    throw new Error("TMDB /configuration 预检被限流，已中止运行。");
  }
  if (!data?.images) {
    throw new Error("TMDB API 预检失败（未返回有效配置），请检查密钥与网络。");
  }
  console.log("✅ TMDB API 密钥预检通过");
}

async function fetchTmdbById(type, id) {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(
    `${TMDB_BASE}/${type}/${id}?api_key=${TMDB_KEY}&language=zh-CN`
  );
  if (!data || !data.id) return null;
  return { ...data, mediaType: type };
}

async function searchTmdbEndpoint(type, query, year, strictYear = true, targetTitles = []) {
  if (!TMDB_KEY || !query) return null;
  const url =
    `${TMDB_BASE}/search/${type}?api_key=${TMDB_KEY}&query=${encodeURIComponent(query)}&language=zh-CN` +
    (strictYear && year
      ? `&${type === "movie" ? "primary_release_year" : "first_air_date_year"}=${year}`
      : "");

  const { data } = await fetchJsonWithRetry(url);
  if (!data?.results?.length) return null;

  const normQuery = normalizeText(query);
  const normTargets = [...new Set([normQuery, ...targetTitles.map(normalizeText)].filter(Boolean))];

  const scoreCandidates = (list) =>
    list
      .map((r) => {
        const title = normalizeText(r.title || r.name || "");
        const orig = normalizeText(r.original_title || r.original_name || "");
        const dStr = r.release_date || r.first_air_date || "";
        const y = dStr ? Number(dStr.slice(0, 4)) : 0;
        const yearDiff = year && y ? Math.abs(y - Number(year)) : 99;

        let score = 0;
        const exactHit = normTargets.some((t) => title === t || orig === t);
        const partialHit = normTargets.some(
          (t) => t.length >= 2 && (title.includes(t) || orig.includes(t))
        );

        if (exactHit) score += 100;
        else if (partialHit) score += 40;
        else if (title && normQuery && normQuery.includes(title) && title.length >= 2) score += 20;

        if (yearDiff === 0) score += 60;
        else if (yearDiff <= 2) score += 35;
        else if (yearDiff <= 5) score += 10;
        else if (yearDiff > 10) score -= 40;

        if (r.poster_path) score += 20;
        return { r, score, yearDiff, exactHit };
      })
      .sort((a, b) => b.score - a.score);

  const chineseResults = data.results.filter(isChineseOrigin);
  if (chineseResults.length) {
    const best = scoreCandidates(chineseResults)[0];
    if (best) {
      const rejectFarYear =
        !strictYear && year && best.yearDiff > 6 && !(best.exactHit && best.yearDiff <= 10);
      if (!rejectFarYear && best.score >= 40) {
        return { ...best.r, mediaType: type };
      }
    }
  }

  // 兜底：部分合拍/多语片在 TMDB 上未标中文或港台地区，仅在标题精确命中且年份差 <= 1 且有海报时放行
  if (year) {
    const exactFallback = scoreCandidates(data.results).find(
      (x) => x.exactHit && x.yearDiff <= 1 && x.r.poster_path
    );
    if (exactFallback) {
      return { ...exactFallback.r, mediaType: type };
    }
  }

  return null;
}

function buildFallbackQueries(sc, tc) {
  const out = [];
  if (tc && tc !== sc) out.push(tc);

  const stripSuffix = (s) =>
    s
      .replace(
        /\s*(第[一二三四五六七八九十百\d]+[季部辑集]|续集|續集|完结篇|完結篇|剧场版|劇場版|年番|[IVX]{1,4}|[2-9])$/g,
        ""
      )
      .trim();

  for (const base of [sc, tc].filter(Boolean)) {
    const stripped = stripSuffix(base);
    if (stripped && stripped !== base) out.push(stripped);

    const subMain = base.split(/[：:·]/)[0].trim();
    if (subMain && subMain !== base && subMain.length >= 2) {
      out.push(subMain);
      const subStripped = stripSuffix(subMain);
      if (subStripped && subStripped !== subMain && subStripped.length >= 2) {
        out.push(subStripped);
      }
    }

    if (base.includes("之")) {
      const zhiMain = base.split("之")[0].trim();
      if (zhiMain && zhiMain !== base && zhiMain.length >= 3) {
        out.push(zhiMain);
      }
    }
  }

  return [...new Set(out)];
}

async function searchTmdbMedia(category, sc, year, tc) {
  const override = MANUAL_OVERRIDES[`${category}:${year}:${sc}`];
  if (override?.tmdbId) {
    return await fetchTmdbById(
      override.tmdbType || (category === "tv" ? "tv" : "movie"),
      override.tmdbId
    );
  }

  const types = override?.tmdbType
    ? [override.tmdbType]
    : category === "movie"
    ? ["movie"]
    : category === "tv"
    ? ["tv"]
    : ["movie", "tv"];

  const targetYear = override?.altYear || year;
  const targetTitles = [override?.altQuery, sc, tc].filter(Boolean);
  const queries = override?.altQuery
    ? [override.altQuery, sc, ...buildFallbackQueries(sc, tc)]
    : [sc, ...buildFallbackQueries(sc, tc)];

  const uniqQueries = [...new Set(queries)];

  for (const q of uniqQueries) {
    for (const type of types) {
      const hit = await searchTmdbEndpoint(type, q, targetYear, true, targetTitles);
      if (hit?.poster_path) return hit;
    }
  }

  for (const q of uniqQueries) {
    for (const type of types) {
      const hit = await searchTmdbEndpoint(type, q, targetYear, false, targetTitles);
      if (hit?.poster_path) return hit;
    }
  }

  for (const type of types) {
    const hit = await searchTmdbEndpoint(type, sc, targetYear, false, targetTitles);
    if (hit) return hit;
  }

  return null;
}

async function fetchTmdbDetails(type, id, lang = "zh-CN") {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(
    `${TMDB_BASE}/${type}/${id}?api_key=${TMDB_KEY}&language=${lang}`
  );
  return data;
}

async function fetchTmdbTrailer(type, id) {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(
    `${TMDB_BASE}/${type}/${id}/videos?api_key=${TMDB_KEY}`
  );
  const yt =
    data?.results?.find((v) => v.site === "YouTube" && v.type === "Trailer") ||
    data?.results?.find((v) => v.site === "YouTube");
  return yt ? yt.key : null;
}

function scoreItunesTrack(result, normTitles, normArtists, year) {
  const tName = normalizeText(result.trackName || "");
  const aName = normalizeText(result.artistName || "");
  if (!tName) return -1;

  let score = 0;
  if (normTitles.some((c) => tName === c)) score += 100;
  else if (normTitles.some((c) => c.length >= 2 && (tName.includes(c) || c.includes(tName)))) score += 45;
  else return -1; // 必须歌名命中，杜绝只按歌手误抓其他歌曲

  if (normArtists.some((ac) => ac && (aName === ac || aName.includes(ac) || ac.includes(aName)))) {
    score += 60;
  }
  if (result.previewUrl) score += 20;

  const relYear = result.releaseDate ? Number(String(result.releaseDate).slice(0, 4)) : 0;
  if (year && relYear) {
    const diff = Math.abs(relYear - Number(year));
    if (diff === 0) score += 30;
    else if (diff === 1) score += 20;
    else if (diff === 2) score += 10;
    else if (diff > 5) score -= 10;
  }

  return score;
}

async function fetchItunesFast(sc, tc, creator, year) {
  const artistParts = (creator || "")
    .split(/[/|、&]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const primaryArtist = artistParts[0] || "";

  const searchTerms = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtist}`.trim() : "",
    sc,
    tc && tc !== sc ? tc : ""
  ].filter(Boolean);

  const normTitles = [...new Set([sc, tc].filter(Boolean).map(normalizeText).filter(Boolean))];
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];

  for (const country of ["TW", "HK", "US"]) {
    for (const term of [...new Set(searchTerms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=15&country=${country}`;
      const { data, rateLimited } = await fetchJsonWithRetry(url, {
        retries: 3,
        baseDelay: 4000
      });
      if (rateLimited) await sleep(2000);
      if (!data?.results?.length) continue;

      const ranked = data.results
        .map((r) => ({ r, score: scoreItunesTrack(r, normTitles, normArtists, year) }))
        .filter((x) => x.score >= 45)
        .sort((a, b) => b.score - a.score);

      const best = ranked[0]?.r;
      if (best) {
        return {
          poster: best.artworkUrl100 ? best.artworkUrl100.replace("100x100bb", "600x600bb") : null,
          previewUrl: best.previewUrl || null
        };
      }
    }
  }
  return null;
}

async function fetchDeezerCover(sc, tc, creator) {
  const artistParts = (creator || "")
    .split(/[/|、&]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const primaryArtist = artistParts[0] || "";
  const queries = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtist}`.trim() : "",
    sc
  ].filter(Boolean);

  const normTitles = [...new Set([sc, tc].filter(Boolean).map(normalizeText).filter(Boolean))];
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];

  for (const q of [...new Set(queries)]) {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`;
    const { data } = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 1500 });
    const list = data?.data || [];
    if (!list.length) continue;

    const hit = list.find((item) => {
      const tName = normalizeText(item.title || item.title_short || "");
      const aName = normalizeText(item.artist?.name || "");
      const titleOk = normTitles.some(
        (c) => tName && (tName === c || (c.length >= 2 && (tName.includes(c) || c.includes(tName))))
      );
      const artistOk =
        !normArtists.length ||
        normArtists.some((ac) => ac && (aName.includes(ac) || ac.includes(aName)));
      return titleOk && artistOk;
    });

    if (hit?.album) {
      return hit.album.cover_xl || hit.album.cover_big || hit.album.cover_medium || null;
    }
  }
  return null;
}

function parseRawItem(rawItem) {
  if (Array.isArray(rawItem)) {
    const [titlePair = "", creatorPair = "", region = "", genre = ""] = rawItem;
    const tParts = String(titlePair).split("|").map((s) => s.trim()).filter(Boolean);
    const cParts = String(creatorPair).split("|").map((s) => s.trim()).filter(Boolean);
    const sc = tParts[0] || "";
    const tc = tParts[1] || toTc(sc);
    const creator = cParts[0] || "";
    const creatorTc = cParts[1] || toTc(creator);
    return { sc, tc, creator, creatorTc, region, genre };
  }
  const sc = String(rawItem?.sc || rawItem?.title || rawItem?.name || rawItem?.tc || "").trim();
  const tc = String(rawItem?.tc || toTc(sc)).trim();
  const creator = String(rawItem?.creator || "").split("|")[0].trim();
  const creatorTc = String(rawItem?.creatorTc || toTc(creator)).trim();
  return {
    sc,
    tc,
    creator,
    creatorTc,
    region: rawItem?.region || "",
    genre: rawItem?.genre || ""
  };
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

async function processCategory(category, missingReport) {
  const rawPath = path.join("data", "raw", `${category}.json`);
  const outPath = path.join("data", `${category}.json`);
  if (!fs.existsSync(rawPath)) {
    console.warn(`⚠️ 找不到原始文件：${rawPath}`);
    return;
  }

  const rawData = JSON.parse(fs.readFileSync(rawPath, "utf8"));
  let existingData = {};
  if (fs.existsSync(outPath)) {
    try {
      existingData = JSON.parse(fs.readFileSync(outPath, "utf8"));
    } catch {
      console.warn(`⚠️ 现有文件解析失败，将重建：${outPath}`);
    }
  }

  const outData = {};
  const years = Object.keys(rawData).sort();

  for (const year of years) {
    outData[year] = [];
    const list = rawData[year] || [];
    const existingList = existingData[year] || [];

    for (let i = 0; i < list.length; i++) {
      const parsed = parseRawItem(list[i]);
      const id = `${ID_PREFIX[category]}${year}_${i + 1}`;
      const legacyId = `${category[0]}${year}_${i + 1}`;

      // 优先按正确前缀匹配；若电影正从 m* 迁回 f*，按旧 ID + 同名兜底保留缓存
      const existing =
        existingList.find((x) => x.id === id) ||
        (legacyId !== id
          ? existingList.find((x) => {
              const t = (x.sc || x.tc || "").trim();
              return x.id === legacyId && (t === parsed.sc || t === parsed.tc);
            })
          : null) ||
        {};

      if (!parsed.sc) {
        missingReport.push(`[${category} ${year} #${i + 1}] 缺少标题 (已跳过)`);
        if (Object.keys(existing).length > 0) outData[year].push({ ...existing, id });
        continue;
      }

      const existingTitle = (existing.sc || existing.tc || "").trim();
      const sameItemAsCache = Boolean(
        existingTitle && (existingTitle === parsed.sc || existingTitle === parsed.tc)
      );

      const override = MANUAL_OVERRIDES[`${category}:${year}:${parsed.sc}`];

      const cacheComplete =
        sameItemAsCache &&
        existing.poster &&
        (category === "music"
          ? Boolean(existing.previewUrl)
          : Boolean(existing.tmdbId && existing.overview));

      if (cacheComplete && (!RETRY_MISSING || !override)) {
        outData[year].push({
          ...existing,
          id,
          year,
          sc: parsed.sc,
          tc: parsed.tc,
          creator: parsed.creator,
          creatorTc: parsed.creatorTc,
          ...(parsed.region ? { region: parsed.region } : {}),
          ...(parsed.genre ? { genre: parsed.genre } : {})
        });
        continue;
      }

      let poster = sameItemAsCache ? existing.poster || null : null;
      let overview = sameItemAsCache ? existing.overview || "" : "";
      let previewUrl = sameItemAsCache ? existing.previewUrl || null : null;
      let trailerKey = sameItemAsCache ? existing.trailerKey || "" : "";
      let tmdbId = sameItemAsCache ? existing.tmdbId || null : null;

      if (category === "music") {
        if (!poster || !previewUrl) {
          const hit = await fetchItunesFast(parsed.sc, parsed.tc, parsed.creator, year);
          if (hit) {
            if (!poster && hit.poster) poster = hit.poster;
            if (!previewUrl && hit.previewUrl) previewUrl = hit.previewUrl;
          }
          if (!poster) {
            poster = await fetchDeezerCover(parsed.sc, parsed.tc, parsed.creator);
          }
        }
        if (!poster) {
          missingReport.push(`[${category} ${year}] ${parsed.sc} (缺封面)`);
        }
      } else {
        let hit = null;
        if (override?.tmdbId) {
          hit = await fetchTmdbById(
            override.tmdbType || (category === "tv" ? "tv" : "movie"),
            override.tmdbId
          );
        } else if (tmdbId) {
          const candidateTypes =
            category === "animation"
              ? ["movie", "tv"]
              : [category === "tv" ? "tv" : "movie"];
          const titleCandidates = [parsed.sc, parsed.tc].map(normalizeText).filter(Boolean);
          for (const t of candidateTypes) {
            const candidate = await fetchTmdbById(t, tmdbId);
            if (candidate && hasTitleOverlap(candidate, titleCandidates)) {
              hit = candidate;
              break;
            }
          }
        }

        if (!hit) {
          hit = await searchTmdbMedia(category, parsed.sc, year, parsed.tc);
        }

        if (hit?.id) {
          tmdbId = hit.id;
          const mediaType = hit.mediaType || (category === "tv" ? "tv" : "movie");
          if (hit.poster_path) {
            poster = `https://image.tmdb.org/t/p/w500${hit.poster_path}`;
          } else if (override?.useBackdrop && hit.backdrop_path) {
            poster = `https://image.tmdb.org/t/p/w500${hit.backdrop_path}`;
          }
          if (hit.overview?.trim()) {
            overview = hit.overview.trim();
          } else {
            const det = await fetchTmdbDetails(mediaType, hit.id, "zh-CN");
            if (det?.overview?.trim()) overview = det.overview.trim();
          }
          if (!trailerKey) {
            trailerKey = (await fetchTmdbTrailer(mediaType, hit.id)) || "";
          }
        }

        if (!poster) {
          missingReport.push(`[${category} ${year}] ${parsed.sc} (缺海报)`);
        }
      }

      const nextItem = {
        id,
        year,
        sc: parsed.sc,
        tc: parsed.tc,
        creator: parsed.creator,
        creatorTc: parsed.creatorTc,
        poster,
        overview,
        previewUrl,
        trailerKey,
        tmdbId
      };

      if (parsed.region) nextItem.region = parsed.region;
      if (parsed.genre) nextItem.genre = parsed.genre;

      outData[year].push(nextItem);
      await sleep(category === "music" ? 180 : 120);
    }
  }

  writeJsonAtomic(outPath, outData);
  console.log(`✅ 写入完成：${outPath}`);
}

async function main() {
  if (ONLY_CATEGORY && !CATEGORIES.includes(ONLY_CATEGORY)) {
    throw new Error(`无效分类：${ONLY_CATEGORY}（可选：${CATEGORIES.join(", ")}）`);
  }

  const targets = ONLY_CATEGORY ? [ONLY_CATEGORY] : CATEGORIES;
  const needsTmdb = targets.some((c) => ["movie", "tv", "animation"].includes(c));
  if (needsTmdb) {
    await verifyTmdbKey();
  }

  const missingReport = [];
  for (const cat of targets) {
    console.log(`▶ 开始处理分类：${cat}`);
    await processCategory(cat, missingReport);
  }

  const reportFile = ONLY_CATEGORY
    ? `missing-report-${ONLY_CATEGORY}.txt`
    : "missing-report.txt";
  fs.writeFileSync(reportFile, missingReport.join("\n"), "utf8");
  console.log(`📝 缺失报告已保存：${reportFile}（共 ${missingReport.length} 条）`);
  if (rateLimitHits > 0) {
    console.warn(`⚠️ 本次运行共触发限流 ${rateLimitHits} 次`);
  }
}

main().catch((err) => {
  console.error(`❌ ${err?.message || err}`);
  process.exit(1);
});
