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

async function processCategory(category, missingReport) {
  const rawPath = path.join("data", "raw", `${category}.json`);
  const outPath = path.join("data", `${category}.json`);
  if (!fs.existsSync(rawPath)) return;

  const rawData = JSON.parse(fs.readFileSync(rawPath, "utf-8"));
  const oldData = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf-8")) : {};
  const outData = {};

  console.log(`\n=== 开始处理 [${category}] ===`);
  const years = Object.keys(rawData).sort();

  for (const year of years) {
    outData[year] = [];
    const items = rawData[year];

    for (let i = 0; i < items.length; i++) {
      const rawItem = items[i];
      const prefix = category === "animation" ? "a" : category[0];
      const id = `${prefix}${year}_${i + 1}`;
      const creatorRaw = rawItem.creator || "";
      const creatorFormatted = creatorRaw.replace(/\|/g, " / ");

      const existing = oldData[year]?.find((x) => x.id === id);

      if (category === "music") {
        const needsFetch =
          !existing ||
          (RETRY_MISSING && (!existing.poster || !existing.previewUrl));

        if (!needsFetch && existing) {
          outData[year].push({
            ...existing,
            sc: rawItem.sc,
            tc: existing.tc || rawItem.tc || rawItem.sc,
            creator: creatorFormatted
          });
          if (!existing.poster) missingReport.push(`[music ${year}] ${rawItem.sc} (缺封面)`);
          continue;
        }

        let poster = existing?.poster || null;
        let previewUrl = existing?.previewUrl || null;

        if (!poster || !previewUrl) {
          const itunesRes = await fetchItunesFast(rawItem.sc, rawItem.tc, creatorRaw);
          await sleep(1100);
          if (itunesRes) {
            if (!poster && itunesRes.poster) poster = itunesRes.poster;
            if (!previewUrl && itunesRes.previewUrl) previewUrl = itunesRes.previewUrl;
          }
        }

        if (!poster) {
          poster = await fetchDeezerCover(rawItem.sc, rawItem.tc, creatorRaw);
          await sleep(300);
        }

        const nextItem = {
          id,
          year,
          sc: rawItem.sc,
          tc: rawItem.tc || existing?.tc || rawItem.sc,
          creator: creatorFormatted,
          poster: poster || null,
          overview: existing?.overview || "",
          previewUrl: previewUrl || null,
          youtubeId: existing?.youtubeId || null,
          videoId: existing?.videoId || null,
          tmdbId: null
        };
        outData[year].push(nextItem);
        if (!nextItem.poster) missingReport.push(`[music ${year}] ${rawItem.sc} (缺封面)`);
        continue;
      }

      // 电影 / 剧集 / 动画
      const override = MANUAL_OVERRIDES[`${category}:${year}:${rawItem.sc}`];
      const hasValidCache = existing && existing.poster && (!RETRY_MISSING || !override);

      if (hasValidCache) {
        outData[year].push({
          id,
          year,
          sc: rawItem.sc,
          tc: rawItem.tc || existing.tc || rawItem.sc,
          creator: creatorFormatted,
          poster: existing.poster,
          overview: existing.overview || "",
          previewUrl: existing.previewUrl || null,
          youtubeId: existing.youtubeId || null,
          videoId: existing.videoId || null,
          tmdbId: existing.tmdbId || null
        });
        continue;
      }

      const hit = await searchTmdbMedia(category, rawItem.sc, year, rawItem.tc);
      let poster = override?.posterUrl || existing?.poster || null;
      let overview = existing?.overview || "";
      let tc = rawItem.tc || rawItem.sc;
      let videoId = existing?.videoId || null;
      let tmdbId = existing?.tmdbId || null;

      if (hit) {
        tmdbId = hit.id;
        if (hit.poster_path) poster = `https://image.tmdb.org/t/p/w500${hit.poster_path}`;
        if (hit.overview) overview = hit.overview;

        const [twRes, vidRes] = await Promise.all([
          fetchTmdbDetails(hit.mediaType, hit.id, "zh-TW"),
          fetchTmdbTrailer(hit.mediaType, hit.id)
        ]);
        const twTitle = twRes?.title || twRes?.name || "";
        // 仅在 rawItem 未提供 tc，且 TMDB 繁体名合法时采用
        if (!rawItem.tc && twTitle && !/[)）]$/.test(twTitle)) {
          tc = twTitle;
        }
        if (!overview && twRes?.overview) overview = twRes.overview;
        if (vidRes) videoId = vidRes;
      } else {
        missingReport.push(`[${category} ${year}] ${rawItem.sc} (缺海报)`);
      }

      if (hit && !poster) {
        missingReport.push(`[${category} ${year}] ${rawItem.sc} (缺海报)`);
      }

      outData[year].push({
        id,
        year,
        sc: rawItem.sc,
        tc,
        creator: creatorFormatted,
        poster,
        overview,
        previewUrl: null,
        youtubeId: existing?.youtubeId || null,
        videoId,
        tmdbId
      });

      await sleep(220);
    }
  }

  fs.writeFileSync(outPath, JSON.stringify(outData, null, 2), "utf-8");
  console.log(`✅ [${category}] 已保存`);
}

async function main() {
  if (!TMDB_KEY) console.warn("⚠️ 未配置 TMDB_API_KEY");
  const missingReport = [];
  const targets = ONLY_CATEGORY ? [ONLY_CATEGORY] : CATEGORIES;
  for (const cat of targets) {
    await processCategory(cat, missingReport);
  }
  if (!ONLY_CATEGORY) {
    fs.writeFileSync("missing-report.txt", missingReport.join("\n"), "utf-8");
  }
  console.log(`\n🎉 完成！缺失海报/封面条目数: ${missingReport.length}`);
}

main();
