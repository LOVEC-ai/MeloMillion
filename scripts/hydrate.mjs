import fs from "node:fs";
import path from "node:path";

const TMDB_KEY = process.env.TMDB_KEY || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function splitBilingual(str) {
  if (!str) return { sc: "", tc: "" };
  const parts = String(str).split("|");
  return { sc: parts[0].trim(), tc: (parts[1] || parts[0]).trim() };
}

function isBadTc(sc, tc) {
  if (!tc) return true;
  if (/[\u3040-\u30ff]/.test(tc)) return true; // 含日文假名（如超新星フラッシュマン）
  if (/[\u4e00-\u9fa5]/.test(sc) && /^[A-Za-z0-9\s:,'".!?&-]+$/.test(tc)) return true; // 纯英文译名
  return false;
}

async function fetchItunesWithRetry(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 || res.status === 403) {
      console.log(`iTunes rate limited (${res.status}), waiting 30s...`);
      await sleep(30000);
      continue;
    }
    if (!res.ok) return null;
    return await res.json();
  }
  return null;
}

async function fetchItunes(title, creator, region) {
  const cleanArtist = (creator || "").split("/")[0].split("|")[0].trim();
  const countries = region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];
  for (const country of countries) {
    const queries = cleanArtist && cleanArtist !== "群星" ? [`${title} ${cleanArtist}`, title] : [title];
    for (const qText of queries) {
      try {
        const data = await fetchItunesWithRetry(`https://itunes.apple.com/search?term=${encodeURIComponent(qText)}&country=${country}&entity=song&limit=8`);
        const results = (data?.results || []).filter((x) => x.previewUrl);
        if (results.length) {
          const studio = results.find((x) => !/live|演唱/i.test(x.collectionName || "") && (cleanArtist === "群星" || (x.artistName || "").includes(cleanArtist.slice(0, 2))));
          const hit = studio || results.find((x) => cleanArtist === "群星" || (x.artistName || "").includes(cleanArtist.slice(0, 2))) || results[0];
          if (hit?.previewUrl) {
            return {
              poster: (hit.artworkUrl100 || "").replace("100x100", "600x600"),
              previewUrl: hit.previewUrl
            };
          }
        }
      } catch {}
      await sleep(2200);
    }
  }
  return null;
}

function isChineseOrigin(r) {
  const langs = ["zh", "cn", "yue", "bo"];
  const countries = ["CN", "HK", "TW", "MO"];
  return (r.origin_country || []).some((c) => countries.includes(c)) || langs.includes(r.original_language);
}

function cleanFallbackQueries(title) {
  const list = [title];
  const noSeason = title.replace(/\s*(第[一二三四五六七八九十\d]+[季部]|II+|2|3|4|5|6)$/g, "").trim();
  if (noSeason && !list.includes(noSeason)) list.push(noSeason);
  const noSub = noSeason.split(/[：:之·]/)[0].trim();
  if (noSub.length >= 2 && !list.includes(noSub)) list.push(noSub);
  if (noSeason.startsWith("新") && noSeason.length >= 3) list.push(noSeason.slice(1));
  if (title.includes("伍六七")) list.push("刺客伍六七");
  return list;
}

async function searchTmdbEndpoint(endpoint, title, year, useStrictYear) {
  const yearParam = useStrictYear
    ? (endpoint === "movie" ? `&year=${year}` : `&first_air_date_year=${year}`)
    : "";
  const url = `https://api.themoviedb.org/3/search/${endpoint}?api_key=${encodeURIComponent(TMDB_KEY)}&query=${encodeURIComponent(title)}${yearParam}&language=zh-CN`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = await res.json();
  const chineseResults = (json.results || []).filter(isChineseOrigin);
  if (!chineseResults.length) return null;

  if (useStrictYear) return chineseResults[0];

  const targetYear = Number(year);
  const near = chineseResults.find((r) => {
    const d = r.release_date || r.first_air_date || "";
    const y = Number(d.slice(0, 4));
    return !y || Math.abs(y - targetYear) <= 3;
  });
  return near || chineseResults[0];
}

async function fetchTmdb(cat, title, year, genre) {
  if (!TMDB_KEY) return null;
  let primaryType = cat === "movie" ? "movie" : "tv";
  if (cat === "animation") primaryType = genre === "ani_movie" ? "movie" : "tv";
  const secondaryType = primaryType === "movie" ? "tv" : "movie";

  try {
    let hit = await searchTmdbEndpoint(primaryType, title, year, true);
    let matchedType = primaryType;

    if (!hit) {
      for (const q of cleanFallbackQueries(title)) {
        hit = await searchTmdbEndpoint(primaryType, q, year, false);
        if (hit) break;
        await sleep(80);
      }
    }
    if (!hit && cat === "animation") {
      for (const q of cleanFallbackQueries(title)) {
        hit = await searchTmdbEndpoint(secondaryType, q, year, true) || await searchTmdbEndpoint(secondaryType, q, year, false);
        if (hit) { matchedType = secondaryType; break; }
      }
    }
    if (!hit) return null;

    const [twRes, vidRes] = await Promise.all([
      fetch(`https://api.themoviedb.org/3/${matchedType}/${hit.id}?api_key=${encodeURIComponent(TMDB_KEY)}&language=zh-TW`),
      fetch(`https://api.themoviedb.org/3/${matchedType}/${hit.id}/videos?api_key=${encodeURIComponent(TMDB_KEY)}`)
    ]);
    const twJson = twRes.ok ? await twRes.json() : {};
    const vidJson = vidRes.ok ? await vidRes.json() : {};
    const ytVideos = (vidJson.results || []).filter((v) => v.site === "YouTube");
    const trailer =
      ytVideos.find((v) => (v.type === "Trailer" || v.type === "Teaser") && ["zh", "cn"].includes(v.iso_639_1)) ||
      ytVideos.find((v) => v.type === "Trailer" || v.type === "Teaser") ||
      ytVideos[0];

    const twTitle = twJson.title || twJson.name || "";
    return {
      poster: hit.poster_path ? `https://image.tmdb.org/t/p/w500${hit.poster_path}` : "",
      tc: isBadTc(title, twTitle) ? "" : twTitle,
      trailerKey: trailer?.key || ""
    };
  } catch {
    return null;
  }
}

const PREFIX = { music: "m", movie: "f", tv: "t", animation: "a" };

async function processCategory(cat) {
  const rawPath = path.join("data", "raw", `${cat}.json`);
  const outPath = path.join("data", `${cat}.json`);
  if (!fs.existsSync(rawPath)) return;

  const raw = JSON.parse(fs.readFileSync(rawPath, "utf8"));
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {};
  const result = {};
  const missing = [];

  for (const year of Object.keys(raw).sort()) {
    const entries = raw[year];
    result[year] = [];

    for (let idx = 0; idx < entries.length; idx++) {
      const entry = entries[idx];
      const isArr = Array.isArray(entry);
      const titleParts = splitBilingual(isArr ? entry[0] : entry.sc);
      const creatorRaw = isArr ? entry[1] : entry.creator;
      const region = isArr ? entry[2] : entry.region;
      const genre = isArr ? entry[3] : entry.genre;
      const customTc = isArr ? entry[4] : entry.tc;

      const id = (!isArr && entry.id) ? entry.id : `${PREFIX[cat]}${year}_${idx + 1}`;
      const oldItem = (existing[year] || []).find((x) => x.id === id);

      // 如果旧条目曾错配为日文/英文（例如新星错配），强制清空重抓
      const corruptedOld = oldItem && isBadTc(titleParts.sc, oldItem.tc);

      const item = {
        id,
        sc: titleParts.sc,
        tc: corruptedOld ? (customTc || titleParts.tc) : (oldItem?.tc || customTc || titleParts.tc),
        creator: (creatorRaw || "").replace("|", " / "),
        region: region || "CN",
        genre: genre || "all",
        poster: corruptedOld ? "" : (oldItem?.poster || ""),
        previewUrl: oldItem?.previewUrl || "",
        trailerKey: corruptedOld ? "" : (oldItem?.trailerKey || "")
      };

      if (cat === "music") {
        if (!item.previewUrl || !item.poster) {
          const info = await fetchItunes(item.sc, item.creator, item.region);
          if (info) {
            if (info.poster) item.poster = info.poster;
            if (info.previewUrl) item.previewUrl = info.previewUrl;
          }
        }
        if (!item.previewUrl) missing.push(`[${cat} ${year}] ${item.sc} - ${item.creator}`);
      } else {
        if (!item.poster || !item.trailerKey) {
          const info = await fetchTmdb(cat, item.sc, year, item.genre);
          if (info) {
            if (!item.poster && info.poster) item.poster = info.poster;
            if (info.tc && !isBadTc(item.sc, info.tc)) item.tc = info.tc;
            if (!item.trailerKey && info.trailerKey) item.trailerKey = info.trailerKey;
          }
          await sleep(100);
        }
        if (!item.poster) missing.push(`[${cat} ${year}] ${item.sc} (缺海报)`);
      }

      result[year].push(item);
    }
    console.log(`Processed ${cat} ${year}`);
  }

  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf8");
  if (missing.length) fs.appendFileSync("missing-report.txt", missing.join("\n") + "\n", "utf8");
}

(async () => {
  fs.writeFileSync("missing-report.txt", "", "utf8");
  for (const cat of ["music", "movie", "tv", "animation"]) {
    await processCategory(cat);
  }
  console.log("All done!");
})();
