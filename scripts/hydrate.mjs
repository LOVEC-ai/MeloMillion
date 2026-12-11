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
  if (/[\u3040-\u30ff]/.test(tc)) return true;
  if (/[\u4e00-\u9fa5]/.test(sc) && /^[A-Za-z0-9\s:,'".!?&-]+$/.test(tc)) return true;
  return false;
}

let itunesFailStreak = 0;
let itunesDisabled = false;

async function fetchItunesFast(title, creator, region) {
  if (itunesDisabled) return null;
  const cleanArtist = (creator || "").split("/")[0].split("|")[0].trim();
  const country = region === "HK" ? "HK" : "TW";
  const qText = cleanArtist && cleanArtist !== "群星" ? `${title} ${cleanArtist}` : title;
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(qText)}&country=${country}&entity=song&limit=6`);
    if (res.status === 429 || res.status === 403) {
      itunesFailStreak++;
      if (itunesFailStreak >= 2) {
        itunesDisabled = true;
        console.log("iTunes rate-limited, switching remaining covers to Deezer fast mode.");
      }
      return null;
    }
    if (!res.ok) return null;
    itunesFailStreak = 0;
    const data = await res.json();
    const results = (data?.results || []).filter((x) => x.previewUrl);
    if (!results.length) return null;
    const studio = results.find((x) => !/live|演唱/i.test(x.collectionName || "") && (cleanArtist === "群星" || (x.artistName || "").includes(cleanArtist.slice(0, 2))));
    const hit = studio || results[0];
    return {
      poster: (hit.artworkUrl100 || "").replace("100x100", "600x600"),
      previewUrl: hit.previewUrl
    };
  } catch {
    return null;
  }
}

async function fetchDeezerCover(title, creator) {
  const cleanArtist = (creator || "").split("/")[0].split("|")[0].trim();
  const q = cleanArtist && cleanArtist !== "群星" ? `${title} ${cleanArtist}` : title;
  try {
    const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`);
    if (!res.ok) return "";
    const json = await res.json();
    const hit = (json.data || []).find((x) => x.album?.cover_big || x.album?.cover_medium);
    return hit?.album?.cover_big || hit?.album?.cover_medium || "";
  } catch {
    return "";
  }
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
        await sleep(60);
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
        if (!item.previewUrl && !itunesDisabled) {
          const info = await fetchItunesFast(item.sc, item.creator, item.region);
          if (info) {
            if (info.poster && !item.poster) item.poster = info.poster;
            if (info.previewUrl) item.previewUrl = info.previewUrl;
          }
          await sleep(1200);
        }
        if (!item.poster) {
          item.poster = await fetchDeezerCover(item.sc, item.creator);
          await sleep(180);
        }
        if (!item.poster) missing.push(`[${cat} ${year}] ${item.sc} - ${item.creator} (缺封面)`);
      } else {
        if (!item.poster || !item.trailerKey) {
          const info = await fetchTmdb(cat, item.sc, year, item.genre);
          if (info) {
            if (!item.poster && info.poster) item.poster = info.poster;
            if (info.tc && !isBadTc(item.sc, info.tc)) item.tc = info.tc;
            if (!item.trailerKey && info.trailerKey) item.trailerKey = info.trailerKey;
          }
          await sleep(80);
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
  // 先跑影视动画（2分钟），最后跑音乐（3分钟），绝不阻塞！
  for (const cat of ["movie", "tv", "animation", "music"]) {
    await processCategory(cat);
  }
  console.log("All done!");
})();
