import fs from "node:fs";
import path from "node:path";

const TMDB_KEY = process.env.TMDB_KEY || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function splitBilingual(str) {
  if (!str) return { sc: "", tc: "" };
  const parts = String(str).split("|");
  return { sc: parts[0].trim(), tc: (parts[1] || parts[0]).trim() };
}

async function fetchItunes(title, creator, region) {
  const cleanArtist = (creator || "").split("/")[0].split("|")[0].trim();
  const countries = region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];
  for (const country of countries) {
    try {
      const q = encodeURIComponent(`${title} ${cleanArtist}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=${country}&entity=song&limit=5`);
      if (!res.ok) continue;
      const data = await res.json();
      const hit = data.results?.find((x) => x.previewUrl) || data.results?.[0];
      if (hit && hit.previewUrl) {
        return {
          poster: (hit.artworkUrl100 || "").replace("100x100", "600x600"),
          previewUrl: hit.previewUrl
        };
      }
    } catch {}
    await sleep(160);
  }
  return null;
}

async function searchTmdbEndpoint(endpoint, title, year, useStrictYear) {
  const yearParam = useStrictYear
    ? (endpoint === "movie" ? `&year=${year}` : `&first_air_date_year=${year}`)
    : "";
  const url = `https://api.themoviedb.org/3/search/${endpoint}?api_key=${encodeURIComponent(TMDB_KEY)}&query=${encodeURIComponent(title)}${yearParam}&language=zh-CN`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = await res.json();
  const results = json.results || [];
  if (!results.length) return null;

  if (useStrictYear) return results[0];

  // 宽松年份匹配：优先找中港澳台地区且年份在 year ± 2 范围内的作品
  const targetYear = Number(year);
  const scored = results.find((r) => {
    const d = r.release_date || r.first_air_date || "";
    const y = Number(d.slice(0, 4));
    const isChineseOrigin = (r.origin_country || []).some((c) => ["CN", "HK", "TW", "MO"].includes(c)) || ["zh", "cn"].includes(r.original_language);
    return isChineseOrigin && (!y || Math.abs(y - targetYear) <= 2);
  });
  return scored || results[0];
}

async function fetchTmdb(cat, title, year, genre) {
  if (!TMDB_KEY) return null;
  let primaryType = cat === "movie" ? "movie" : "tv";
  if (cat === "animation") {
    primaryType = genre === "ani_movie" ? "movie" : "tv";
  }
  const secondaryType = primaryType === "movie" ? "tv" : "movie";

  try {
    let hit = await searchTmdbEndpoint(primaryType, title, year, true);
    let matchedType = primaryType;

    if (!hit) {
      hit = await searchTmdbEndpoint(primaryType, title, year, false);
    }
    if (!hit && cat === "animation") {
      hit = await searchTmdbEndpoint(secondaryType, title, year, true) || await searchTmdbEndpoint(secondaryType, title, year, false);
      if (hit) matchedType = secondaryType;
    }
    if (!hit) return null;

    const [twRes, vidRes] = await Promise.all([
      fetch(`https://api.themoviedb.org/3/${matchedType}/${hit.id}?api_key=${encodeURIComponent(TMDB_KEY)}&language=zh-TW`),
      fetch(`https://api.themoviedb.org/3/${matchedType}/${hit.id}/videos?api_key=${encodeURIComponent(TMDB_KEY)}`)
    ]);
    const twJson = twRes.ok ? await twRes.json() : {};
    const vidJson = vidRes.ok ? await vidRes.json() : {};
    const videos = vidJson.results || [];
    const ytVideos = videos.filter((v) => v.site === "YouTube");
    const trailer =
      ytVideos.find((v) => (v.type === "Trailer" || v.type === "Teaser") && ["zh", "cn"].includes(v.iso_639_1)) ||
      ytVideos.find((v) => v.type === "Trailer" || v.type === "Teaser") ||
      ytVideos[0];

    return {
      poster: hit.poster_path ? `https://image.tmdb.org/t/p/w500${hit.poster_path}` : "",
      tc: twJson.title || twJson.name || "",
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
  if (!fs.existsSync(rawPath)) {
    console.log(`Skip ${cat}: ${rawPath} not found yet.`);
    return;
  }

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

      const item = {
        id,
        sc: titleParts.sc,
        tc: customTc || titleParts.tc,
        creator: (creatorRaw || "").replace("|", " / "),
        region: region || "CN",
        genre: genre || "all",
        poster: oldItem?.poster || "",
        previewUrl: oldItem?.previewUrl || "",
        trailerKey: oldItem?.trailerKey || ""
      };

      if (cat === "music") {
        if (!item.previewUrl) {
          const info = await fetchItunes(item.sc, item.creator, item.region);
          if (info) {
            if (info.poster) item.poster = info.poster;
            if (info.previewUrl) item.previewUrl = info.previewUrl;
          }
          await sleep(120);
        }
        if (!item.previewUrl) missing.push(`[${cat} ${year}] ${item.sc} - ${item.creator}`);
      } else {
        if (!item.poster || !item.trailerKey) {
          const info = await fetchTmdb(cat, item.sc, year, item.genre);
          if (info) {
            if (!item.poster && info.poster) item.poster = info.poster;
            if (info.tc && item.tc === item.sc) item.tc = info.tc;
            if (!item.trailerKey && info.trailerKey) item.trailerKey = info.trailerKey;
          }
          await sleep(120);
        }
        if (!item.poster) missing.push(`[${cat} ${year}] ${item.sc} (缺海报)`);
      }

      result[year].push(item);
    }
    console.log(`Processed ${cat} ${year} (${result[year].length} items)`);
  }

  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf8");
  if (missing.length) {
    fs.appendFileSync("missing-report.txt", missing.join("\n") + "\n", "utf8");
  }
}

(async () => {
  fs.writeFileSync("missing-report.txt", "", "utf8");
  for (const cat of ["music", "movie", "tv", "animation"]) {
    await processCategory(cat);
  }
  console.log("All done!");
})();
