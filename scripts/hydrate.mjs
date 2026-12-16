import fs from "fs";
import path from "path";

const TMDB_KEY = process.env.TMDB_API_KEY;
const TMDB_BASE = "https://api.themoviedb.org/3";
const CATEGORIES = ["movie", "tv", "animation", "music"];

const args = process.argv.slice(2);
const RETRY_MISSING = args.includes("--retry-missing") || process.env.RETRY_MISSING === "true";
const ONLY_CATEGORY = args.find((a) => a.startsWith("--category="))?.split("=")[1] || process.env.ONLY_CATEGORY || "";

// 手动兜底映射：key 格式为 `${category}:${year}:${sc}`
// 可指定 tmdbId / tmdbType / altQuery / altYear / posterUrl
const MANUAL_OVERRIDES = {
  "movie:2003:黑狗来了": { altQuery: "黑狗來了", altYear: 2004, tmdbType: "movie" },
  "tv:1999:刑事侦缉档案IV": { tmdbId: 210560, tmdbType: "tv" },
  "tv:1995:壹号皇庭IV": { altQuery: "壹號皇庭", altYear: 1992, tmdbType: "tv" },
  "tv:2024:庆余年第二季": { altQuery: "庆余年", altYear: 2019, tmdbType: "tv" },
  "animation:2019:重甲机神：神降临": { altQuery: "重甲機神：神降臨", altYear: 2019, tmdbType: "movie" }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  return str
    .toLowerCase()
    .replace(/[\s·•:：\-—_()（）《》「」『』.,!?'"`]+/g, "")
    .trim();
}

function isChineseOrigin(item) {
  const langs = ["zh", "cn", "yue", "bo"];
  if (langs.includes(item.original_language)) return true;
  if (Array.isArray(item.origin_country) && item.origin_country.some((c) => ["CN", "HK", "TW", "MO"].includes(c))) {
    return true;
  }
  return false;
}

async function fetchJsonWithRetry(url, { retries = 3, baseDelay = 2000 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "MeloMillion-Hydrator/2.0" } });
      if (res.status === 429 || res.status === 403) {
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`⚠️ 限流 (${res.status})，等待 ${waitMs / 1000}s 后重试...`);
          await sleep(waitMs);
          continue;
        }
        return { rateLimited: true, data: null };
      }
      if (!res.ok) return { rateLimited: false, data: null };
      return { rateLimited: false, data: await res.json() };
    } catch {
      if (attempt < retries) await sleep(1500);
    }
  }
  return { rateLimited: false, data: null };
}

async function fetchTmdbById(type, id) {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(
    `${TMDB_BASE}/${type}/${id}?api_key=${TMDB_KEY}&language=zh-CN`
  );
  if (!data || !data.id) return null;
  return { ...data, mediaType: type };
}

async function searchTmdbEndpoint(type, query, year, strictYear = true) {
  if (!TMDB_KEY || !query) return null;
  const url =
    `${TMDB_BASE}/search/${type}?api_key=${TMDB_KEY}&query=${encodeURIComponent(query)}&language=zh-CN` +
    (strictYear && year ? `&${type === "movie" ? "primary_release_year" : "first_air_date_year"}=${year}` : "");

  const { data } = await fetchJsonWithRetry(url);
  if (!data?.results?.length) return null;

  const chineseResults = data.results.filter(isChineseOrigin);
  if (!chineseResults.length) return null;

  const normQuery = normalizeText(query);
  const scored = chineseResults.map((r) => {
    const title = normalizeText(r.title || r.name || "");
    const orig = normalizeText(r.original_title || r.original_name || "");
    const dStr = r.release_date || r.first_air_date || "";
    const y = dStr ? Number(dStr.slice(0, 4)) : 0;
    const yearDiff = year && y ? Math.abs(y - Number(year)) : 99;

    let score = 0;
    if (title === normQuery || orig === normQuery) score += 100;
    else if (title.includes(normQuery) || orig.includes(normQuery)) score += 40;
    if (yearDiff === 0) score += 60;
    else if (yearDiff <= 2) score += 35;
    else if (yearDiff <= 5) score += 10;
    if (r.poster_path) score += 20;
    return { r, score, yearDiff };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  // 非严格年份且片名并非完全一致时，限制年份跨度不超过 6 年，防止冷门短片误匹配其他年代作品
  if (!strictYear && year && best.score < 100 && best.yearDiff > 6) return null;

  return { ...best.r, mediaType: type };
}

function buildFallbackQueries(sc, tc) {
  const out = [];
  if (tc && tc !== sc) out.push(tc);

  const stripSuffix = (s) =>
    s
      .replace(/\s*(第[一二三四五六七八九十百\d]+[季部辑集]|[IVX]{1,4}|[2-9])$/g, "")
      .trim();

  for (const base of [sc, tc].filter(Boolean)) {
    const stripped = stripSuffix(base);
    if (stripped && stripped !== base) out.push(stripped);

    // 仅按冒号/间隔号拆副标题，避免误拆“阿凡提之xxx”
    const subMain = base.split(/[：:·]/)[0].trim();
    if (subMain && subMain !== base && subMain.length >= 2) out.push(subMain);
  }

  return [...new Set(out)];
}

async function searchTmdbMedia(category, sc, year, tc) {
  const override = MANUAL_OVERRIDES[`${category}:${year}:${sc}`];
  if (override?.tmdbId) {
    return await fetchTmdbById(override.tmdbType || (category === "tv" ? "tv" : "movie"), override.tmdbId);
  }

  const types =
    override?.tmdbType
      ? [override.tmdbType]
      : category === "movie"
        ? ["movie"]
        : category === "tv"
          ? ["tv"]
          : ["movie", "tv"];

  const targetYear = override?.altYear || year;
  const queries = override?.altQuery
    ? [override.altQuery, sc, ...buildFallbackQueries(sc, tc)]
    : [sc, ...buildFallbackQueries(sc, tc)];

  // 第一轮：带年份严格匹配（优先保证年份准确且有海报）
  for (const q of [...new Set(queries)]) {
    for (const type of types) {
      const hit = await searchTmdbEndpoint(type, q, targetYear, true);
      if (hit?.poster_path) return hit;
    }
  }

  // 第二轮：放宽年份限制（应对跨年公映、跨季剧集）
  for (const q of [...new Set(queries)]) {
    for (const type of types) {
      const hit = await searchTmdbEndpoint(type, q, targetYear, false);
      if (hit?.poster_path) return hit;
    }
  }

  // 第三轮：允许返回有词条但暂缺海报的记录（至少保留 overview）
  for (const type of types) {
    const hit = await searchTmdbEndpoint(type, sc, targetYear, false);
    if (hit) return hit;
  }

  return null;
}

async function fetchTmdbDetails(type, id, lang = "zh-CN") {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(`${TMDB_BASE}/${type}/${id}?api_key=${TMDB_KEY}&language=${lang}`);
  return data;
}

async function fetchTmdbTrailer(type, id) {
  if (!TMDB_KEY || !id) return null;
  const { data } = await fetchJsonWithRetry(`${TMDB_BASE}/${type}/${id}/videos?api_key=${TMDB_KEY}`);
  const yt = data?.results?.find((v) => v.site === "YouTube" && v.type === "Trailer")
    || data?.results?.find((v) => v.site === "YouTube");
  return yt ? yt.key : null;
}

// 兼容简繁匹配：比较规范化后的字符串或单字符核心是否命中
function matchTrack(result, candidates, artistCandidates) {
  const tName = normalizeText(result.trackName || "");
  const aName = normalizeText(result.artistName || "");
  if (candidates.some((c) => tName && (tName === c || tName.includes(c) || c.includes(tName)))) {
    return true;
  }
  if (artistCandidates.some((ac) => ac && aName.includes(ac) && result.previewUrl)) {
    return true;
  }
  return false;
}

async function fetchItunesFast(sc, tc, creator) {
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

  const normTitles = [...new Set([sc, tc].filter(Boolean).map(normalizeText))];
  const normArtists = [...new Set(artistParts.map(normalizeText))];

  for (const country of ["TW", "HK", "US"]) {
    for (const term of [...new Set(searchTerms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=15&country=${country}`;
      const { data } = await fetchJsonWithRetry(url, { retries: 3, baseDelay: 4000 });
      if (!data?.results?.length) continue;

      const exact = data.results.find((r) => matchTrack(r, normTitles, normArtists)) || data.results[0];
      if (exact) {
        return {
          poster: exact.artworkUrl100 ? exact.artworkUrl100.replace("100x100bb", "600x600bb") : null,
          previewUrl: exact.previewUrl || null
        };
      }
    }
  }
  return null;
}

async function fetchDeezerCover(sc, tc, creator) {
  const primaryArtist = (creator || "").split(/[/|、]/)[0].trim();
  const queries = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtist}`.trim() : "",
    sc
  ].filter(Boolean);

  for (const q of [...new Set(queries)]) {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`;
    const { data } = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 1500 });
    const hit = data?.data?.[0];
    if (hit?.album) {
      return hit.album.cover_xl || hit.album.cover_big || hit.album.cover_medium || null;
    }
  }
  return null;
}

function parseRawItem(rawItem) {
  if (Array.isArray(rawItem)) {
    const [titlePair = "", creatorPair = "", region = "", genre = ""] = rawItem;
    const tParts = String(titlePair).split("|").map(s => s.trim()).filter(Boolean);
    const cParts = String(creatorPair).split("|").map(s => s.trim()).filter(Boolean);
    const sc = tParts[0] || "";
    const tc = tParts[1] || sc;
    const creator = cParts[0] || "";
    const creatorTc = cParts[1] || creator;
    return { sc, tc, creator, creatorTc, region, genre };
  }
  const sc = String(rawItem?.sc || rawItem?.title || rawItem?.name || rawItem?.tc || "").trim();
  const tc = String(rawItem?.tc || sc).trim();
  const creator = String(rawItem?.creator || "").split("|")[0].trim();
  return {
    sc,
    tc,
    creator,
    creatorTc: creator,
    region: rawItem?.region || "",
    genre: rawItem?.genre || ""
  };
}

async function processCategory(category, missingReport) {
  const rawPath = path.join("data", "raw", `${category}.json`);
  const outPath = path.join("data", `${category}.json`);
  if (!fs.existsSync(rawPath)) return;

  const rawData = JSON.parse(fs.readFileSync(rawPath, "utf8"));
  let existingData = {};
  if (fs.existsSync(outPath)) {
    try { existingData = JSON.parse(fs.readFileSync(outPath, "utf8")); } catch {}
  }

  const outData = {};
  const years = Object.keys(rawData).sort();

  for (const year of years) {
    if (ONLY_YEAR && year !== ONLY_YEAR) {
      outData[year] = existingData[year] || [];
      continue;
    }

    outData[year] = [];
    const list = rawData[year];

    for (let i = 0; i < list.length; i++) {
      const parsed = parseRawItem(list[i]);
      const id = `${category[0]}${year}_${i + 1}`;
      const existing = (existingData[year] || []).find(x => x.id === id) || {};

      if (!parsed.sc) {
        missingReport.push(`[${category} ${year} #${i + 1}] 缺少标题 (已跳过)`);
        if (Object.keys(existing).length > 0) outData[year].push(existing);
        continue;
      }

      // 关键：只有当旧缓存的片名/歌名与当前 raw 一致时，才允许复用缓存（防止旧编号错位张冠李戴）
      const existingTitle = (existing.sc || existing.tc || "").trim();
      const sameItemAsCache = Boolean(
        existingTitle && (existingTitle === parsed.sc || existingTitle === parsed.tc)
      );

      const override =
        MANUAL_OVERRIDES[`${category}:${year}:${parsed.sc}`] ||
        MANUAL_OVERRIDES[`${category}:${year}:${parsed.tc}`];

      const hasValidCache = sameItemAsCache && existing.poster &&
        (category === "music" || (existing.tmdbId && existing.overview)) &&
        (!RETRY_MISSING || !override);

      if (hasValidCache) {
        outData[year].push({
          ...existing,
          id,
          year,
          sc: parsed.sc,
          tc: parsed.tc,
          creator: parsed.creator || existing.creator || "",
          ...(parsed.region ? { region: parsed.region } : {}),
          ...(parsed.genre ? { genre: parsed.genre } : {})
        });
        continue;
      }

      if (RETRY_MISSING && sameItemAsCache && existing.poster && !override) {
        outData[year].push({
          ...existing,
          id,
          year,
          sc: parsed.sc,
          tc: parsed.tc,
          creator: parsed.creator || existing.creator || "",
          ...(parsed.region ? { region: parsed.region } : {}),
          ...(parsed.genre ? { genre: parsed.genre } : {})
        });
        continue;
      }

      let poster = sameItemAsCache ? (existing.poster || null) : null;
      let overview = sameItemAsCache ? (existing.overview || "") : "";
      let previewUrl = sameItemAsCache ? (existing.previewUrl || null) : null;
      let youtubeId = sameItemAsCache ? (existing.youtubeId || null) : null;
      let tmdbId = sameItemAsCache ? (existing.tmdbId || null) : null;

      if (category === "music") {
        const media = await searchMusicMedia(parsed.sc, parsed.creator, year, parsed.tc);
        poster = media.poster || poster;
        previewUrl = media.previewUrl || previewUrl;
        if (!youtubeId) {
          youtubeId = await searchYouTubeFallback(parsed.sc, parsed.creator, year, "music");
        }
        if (!poster) {
          missingReport.push(`[${category} ${year}] ${parsed.sc} (缺封面)`);
        }
      } else {
        let matched = null;
        if (override) {
          const detail = await tmdbFetch(`/${override.type}/${override.tmdbId}`, { language: "zh-CN" });
          matched = {
            id: override.tmdbId,
            media_type: override.type,
            poster_path: detail?.poster_path || null,
            overview: detail?.overview || ""
          };
        } else if (!tmdbId) {
          matched = await searchTmdbMedia(category, parsed.sc, year, parsed.tc);
        }

        if (matched && matched.id) {
          tmdbId = matched.id;
          const mediaType = matched.media_type || (category === "movie" ? "movie" : "tv");
          if (matched.poster_path) {
            poster = `https://image.tmdb.org/t/p/w500${matched.poster_path}`;
          }
          overview = matched.overview || overview;
          const extra = await fetchTmdbExtra(mediaType, matched.id);
          if (!overview && extra.overview) overview = extra.overview;
          if (!youtubeId && extra.youtubeId) youtubeId = extra.youtubeId;
        } else if (tmdbId) {
          const mediaType = category === "movie" ? "movie" : "tv";
          const extra = await fetchTmdbExtra(mediaType, tmdbId);
          if (!overview && extra.overview) overview = extra.overview;
          if (!youtubeId && extra.youtubeId) youtubeId = extra.youtubeId;
        }

        if (!youtubeId && YOUTUBE_KEY) {
          youtubeId = await searchYouTubeFallback(parsed.sc, parsed.creator, year, category);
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
        poster,
        overview,
        previewUrl,
        youtubeId,
        videoId: (sameItemAsCache ? existing.videoId : null) || youtubeId || null,
        tmdbId
      };

      if (parsed.region) nextItem.region = parsed.region;
      if (parsed.genre) nextItem.genre = parsed.genre;

      outData[year].push(nextItem);
      await sleep(category === "music" ? 150 : 120);
    }
  }

  fs.writeFileSync(outPath, JSON.stringify(outData, null, 2), "utf8");
  console.log(`✅ 写入完成：${outPath}`);
}
