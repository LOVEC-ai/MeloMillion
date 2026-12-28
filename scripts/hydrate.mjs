import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const CONFIG_PATH = path.join("data", "config.json");
if (!fs.existsSync(CONFIG_PATH)) {
  throw new Error(`Missing required config file: ${CONFIG_PATH}`);
}

const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const PREFIX = CONFIG.idPrefix?.music || "m";

const BAD_VERSION_RE = new RegExp(CONFIG.badVersionPatterns.join("|"), "i");
const COMPILATION_RE = new RegExp(CONFIG.compilationPatterns.join("|"), "i");
const VARIOUS_LABELS = new Set(CONFIG.variousArtistLabels || []);

const rawToTc = OpenCC.Converter({ from: "cn", to: "twp" });
const rawToSc = OpenCC.Converter({ from: "t", to: "cn" });

let rateLimitHits = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  return rawToSc(String(str))
    .toLowerCase()
    .replace(/[\s\u3000·•‧・．:：\-–—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "")
    .trim();
}

function previewKey(url = "") {
  return String(url || "").trim().split("?")[0];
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

function isBadVersion(title = "", album = "") {
  return BAD_VERSION_RE.test(rawToSc(`${title} ${album}`));
}

async function fetchJsonWithRetry(url, { retries = 3, baseDelay = 2000 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-Hydrator/4.0" }
      });

      if (res.status === 429 || res.status === 403) {
        rateLimitHits++;
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`Rate limited (${res.status}), waiting ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
        console.warn(`Rate limit exhausted (${res.status}): ${url}`);
        return { rateLimited: true, data: null };
      }

      if (!res.ok) {
        if (res.status !== 404) {
          console.warn(`Request failed (${res.status}): ${url}`);
        }
        return { rateLimited: false, data: null };
      }

      return { rateLimited: false, data: await res.json() };
    } catch (err) {
      if (attempt < retries) {
        await sleep(1500);
      } else {
        console.warn(`Network error: ${url} (${err?.message || err})`);
      }
    }
  }
  return { rateLimited: false, data: null };
}

function isVariousArtist(rawCreator = "") {
  const norm = normalizeText(rawCreator);
  return [...VARIOUS_LABELS].some((lbl) => norm.includes(normalizeText(lbl)));
}

function scoreItunesTrack(result, normTitles, normArtists, isVarious, year, country, usedPreviewUrls) {
  const rawTrack = result.trackName || "";
  const rawAlbum = result.collectionName || "";
  const rawArtist = result.artistName || "";
  const tName = normalizeText(rawTrack);
  const aName = normalizeText(rawArtist);
  if (!tName) return -1;

  if (isBadVersion(rawTrack, rawAlbum)) return -1;

  const yearTag = /(19\d{2}|20\d{2})/.exec(rawTrack)?.[1];
  if (
    yearTag &&
    !/remaster/i.test(rawTrack) &&
    year &&
    Math.abs(Number(yearTag) - Number(year)) >= 5
  ) {
    return -1;
  }

  if (result.previewUrl && usedPreviewUrls.has(previewKey(result.previewUrl))) {
    return -1;
  }

  let score = 0;
  const exactTitle = normTitles.some((c) => tName === c);
  const partialTitle = normTitles.some(
    (c) => c.length >= 2 && (tName.includes(c) || c.includes(tName))
  );

  if (exactTitle) score += 100;
  else if (partialTitle) score += 45;
  else return -1;

  const hasArtistList = normArtists.length > 0 && !isVarious;
  const artistMatch =
    hasArtistList &&
    normArtists.some((ac) => ac && (aName === ac || aName.includes(ac) || ac.includes(aName)));

  const returnedHasCjk = /[\u4e00-\u9fff]/.test(rawArtist);
  if (hasArtistList && !artistMatch && returnedHasCjk) {
    return -1;
  }

  if (artistMatch) score += 60;
  else if (hasArtistList) score -= 25;

  if (country === "US" && hasArtistList && !artistMatch) {
    return -1;
  }

  if (result.previewUrl) score += 20;

  const relYear = result.releaseDate ? Number(String(result.releaseDate).slice(0, 4)) : 0;
  if (year && relYear) {
    const diff = Math.abs(relYear - Number(year));
    if (diff === 0) score += 40;
    else if (diff === 1) score += 25;
    else if (diff === 2) score += 10;
    else if (diff > 5) score -= 20;
  }

  if (COMPILATION_RE.test(rawToSc(rawAlbum))) {
    score -= 40;
  }

  return score;
}

async function fetchItunesFast(sc, creator, year, region, usedPreviewUrls = new Set()) {
  const tc = rawToTc(sc);
  const artistParts = (creator || "")
    .split(/[/|、&]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const primaryArtist = artistParts[0] || "";
  const primaryArtistTc = rawToTc(primaryArtist);
  const various = isVariousArtist(creator);

  const searchTerms = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtistTc}`.trim() : "",
    `${sc} ${primaryArtistTc}`.trim(),
    sc,
    tc && tc !== sc ? tc : ""
  ].filter(Boolean);

  const normTitles = [...new Set([normalizeText(sc)].filter(Boolean))];
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];

  const countries =
    region === "HK" ? CONFIG.music.hkFirstStores : CONFIG.music.stores;
  const limit = CONFIG.music.searchLimit;
  const minScore = CONFIG.music.minScore;

  for (const country of countries) {
    const countryTerms =
      country === "US"
        ? searchTerms.filter((t) => t !== sc && t !== tc)
        : searchTerms;

    for (const term of [...new Set(countryTerms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${country}`;
      const { data, rateLimited } = await fetchJsonWithRetry(url, {
        retries: 3,
        baseDelay: 4000
      });
      await sleep(rateLimited ? 4000 : 250);
      if (!data?.results?.length) continue;

      const ranked = data.results
        .map((r) => ({
          r,
          score: scoreItunesTrack(r, normTitles, normArtists, various, year, country, usedPreviewUrls)
        }))
        .filter((x) => x.score >= minScore)
        .sort((a, b) => b.score - a.score);

      const best = ranked[0]?.r;
      if (best) {
        const poster = best.artworkUrl100
          ? best.artworkUrl100.replace("100x100bb", "600x600bb")
          : null;
        return {
          poster: poster && isAllowedHttpsUrl(poster, CONFIG.allowedPosterHosts) ? poster : null,
          previewUrl:
            best.previewUrl && isAllowedHttpsUrl(best.previewUrl, CONFIG.allowedAudioHosts)
              ? best.previewUrl
              : null
        };
      }
    }
  }
  return null;
}

async function fetchDeezerTrack(sc, creator, usedPreviewUrls = new Set()) {
  const tc = rawToTc(sc);
  const artistParts = (creator || "")
    .split(/[/|、&]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const primaryArtist = artistParts[0] || "";
  const various = isVariousArtist(creator);
  const queries = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${rawToTc(primaryArtist)}`.trim() : "",
    sc
  ].filter(Boolean);

  const normTitles = [...new Set([normalizeText(sc)].filter(Boolean))];
  const normArtists = [...new Set(artistParts.map(normalizeText).filter(Boolean))];

  for (const q of [...new Set(queries)]) {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${CONFIG.music.deezerLimit}`;
    const { data } = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 1500 });
    await sleep(200);
    const list = data?.data || [];
    if (!list.length) continue;

    const candidates = list.filter((item) => {
      if (isBadVersion(item.title || "", item.album?.title || "")) return false;
      if (item.preview && usedPreviewUrls.has(previewKey(item.preview))) return false;
      const tName = normalizeText(item.title || item.title_short || "");
      const aName = normalizeText(item.artist?.name || "");
      const titleOk = normTitles.some(
        (c) => tName && (tName === c || (c.length >= 2 && (tName.includes(c) || c.includes(tName))))
      );
      const artistOk =
        various ||
        !normArtists.length ||
        normArtists.some((ac) => ac && (aName.includes(ac) || ac.includes(aName)));
      return titleOk && artistOk;
    });

    const hit =
      candidates.find((c) => !COMPILATION_RE.test(rawToSc(c.album?.title || ""))) ||
      candidates[0];

    if (hit) {
      const poster = hit.album
        ? hit.album.cover_xl || hit.album.cover_big || hit.album.cover_medium || null
        : null;
      return {
        poster: poster && isAllowedHttpsUrl(poster, CONFIG.allowedPosterHosts) ? poster : null,
        previewUrl:
          hit.preview && isAllowedHttpsUrl(hit.preview, CONFIG.allowedAudioHosts)
            ? hit.preview
            : null
      };
    }
  }
  return null;
}

function parseRawItem(rawItem) {
  if (Array.isArray(rawItem)) {
    const [titlePair = "", creatorPair = "", region = "", genre = ""] = rawItem;
    const sc = String(titlePair).split("|")[0].trim();
    const creator = String(creatorPair).split("|")[0].trim();
    return { sc, creator, region, genre };
  }
  const sc = String(rawItem?.sc || rawItem?.title || rawItem?.name || "").trim();
  const creator = String(rawItem?.creator || "").split("|")[0].trim();
  return {
    sc,
    creator,
    region: rawItem?.region || "",
    genre: rawItem?.genre || ""
  };
}

function buildCleanItem(id, year, parsed, poster, previewUrl) {
  const item = {
    id,
    year,
    sc: parsed.sc,
    creator: parsed.creator,
    poster: poster || null,
    previewUrl: previewUrl || null
  };
  if (parsed.region) item.region = parsed.region;
  if (parsed.genre) item.genre = parsed.genre;
  return item;
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
}

async function processMusic(missingReport) {
  const rawPath = path.join("data", "raw", "music.json");
  const outPath = path.join("data", "music.json");
  if (!fs.existsSync(rawPath)) {
    throw new Error(`Missing required raw file: ${rawPath}. Aborting to protect existing data.`);
  }

  const rawData = JSON.parse(fs.readFileSync(rawPath, "utf8"));
  let existingData = {};
  if (fs.existsSync(outPath)) {
    try {
      existingData = JSON.parse(fs.readFileSync(outPath, "utf8"));
    } catch {
      console.warn(`Failed to parse existing file, rebuilding: ${outPath}`);
    }
  }

  const duplicatePreviewKeys = new Set();
  const usedPreviewUrls = new Set();
  const counts = new Map();

  for (const list of Object.values(existingData)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.previewUrl) continue;
      const k = previewKey(item.previewUrl);
      if (k) counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  for (const [k, c] of counts.entries()) {
    if (c > 1) duplicatePreviewKeys.add(k);
  }

  for (const [year, list] of Object.entries(rawData)) {
    const existingList = existingData[year] || [];
    for (let i = 0; i < (list || []).length; i++) {
      const parsed = parseRawItem(list[i]);
      const id = `${PREFIX}${year}_${i + 1}`;
      const existing = existingList.find((x) => x.id === id);
      if (!existing?.previewUrl) continue;
      if (!isAllowedHttpsUrl(existing.previewUrl, CONFIG.allowedAudioHosts)) continue;
      const existingTitle = (existing.sc || existing.tc || "").trim();
      const same = existingTitle && normalizeText(existingTitle) === normalizeText(parsed.sc);
      const k = previewKey(existing.previewUrl);
      if (same && k && !duplicatePreviewKeys.has(k)) {
        usedPreviewUrls.add(k);
      }
    }
  }
  if (duplicatePreviewKeys.size > 0) {
    console.log(`Detected ${duplicatePreviewKeys.size} duplicate previewUrl group(s); re-fetching.`);
  }

  const outData = {};
  const years = Object.keys(rawData).sort();

  for (const year of years) {
    outData[year] = [];
    const list = rawData[year] || [];
    const existingList = existingData[year] || [];

    for (let i = 0; i < list.length; i++) {
      const parsed = parseRawItem(list[i]);
      const id = `${PREFIX}${year}_${i + 1}`;
      const existing = existingList.find((x) => x.id === id) || {};

      if (!parsed.sc) {
        missingReport.push(`[music ${year} #${i + 1}] Missing title (skipped)`);
        if (Object.keys(existing).length > 0) {
          outData[year].push(
            buildCleanItem(id, year, { ...parsed, sc: existing.sc || existing.tc || "", creator: existing.creator || "" }, existing.poster, existing.previewUrl)
          );
        }
        continue;
      }

      const existingTitle = (existing.sc || existing.tc || "").trim();
      const sameItemAsCache = Boolean(
        existingTitle && normalizeText(existingTitle) === normalizeText(parsed.sc)
      );

      const isDuplicatePreview = Boolean(
        existing.previewUrl && duplicatePreviewKeys.has(previewKey(existing.previewUrl))
      );

      let poster =
        sameItemAsCache &&
        !isDuplicatePreview &&
        existing.poster &&
        isAllowedHttpsUrl(existing.poster, CONFIG.allowedPosterHosts)
          ? existing.poster
          : null;

      let previewUrl =
        sameItemAsCache &&
        !isDuplicatePreview &&
        existing.previewUrl &&
        isAllowedHttpsUrl(existing.previewUrl, CONFIG.allowedAudioHosts)
          ? existing.previewUrl
          : null;

      if (poster && previewUrl) {
        outData[year].push(buildCleanItem(id, year, parsed, poster, previewUrl));
        continue;
      }

      const hit = await fetchItunesFast(
        parsed.sc,
        parsed.creator,
        year,
        parsed.region,
        usedPreviewUrls
      );
      if (hit) {
        if (!poster && hit.poster) poster = hit.poster;
        if (!previewUrl && hit.previewUrl) {
          previewUrl = hit.previewUrl;
          usedPreviewUrls.add(previewKey(previewUrl));
        }
      }

      if (!poster || !previewUrl) {
        const dz = await fetchDeezerTrack(
          parsed.sc,
          parsed.creator,
          usedPreviewUrls
        );
        if (dz) {
          if (!poster && dz.poster) poster = dz.poster;
          if (!previewUrl && dz.previewUrl) {
            previewUrl = dz.previewUrl;
            usedPreviewUrls.add(previewKey(previewUrl));
          }
        }
      }

      if (!poster) missingReport.push(`[music ${year}] ${parsed.sc} (missing cover)`);
      if (!previewUrl) missingReport.push(`[music ${year}] ${parsed.sc} (missing preview)`);

      outData[year].push(buildCleanItem(id, year, parsed, poster, previewUrl));
      await sleep(CONFIG.music.delayMs || 900);
    }
  }

  writeJsonAtomic(outPath, outData);
  console.log(`Saved: ${outPath}`);
}

async function main() {
  const missingReport = [];
  console.log("Processing music catalog...");
  await processMusic(missingReport);

  const reportFile = "missing-report.txt";
  const content = missingReport.join("\n") + (missingReport.length ? "\n" : "");
  fs.writeFileSync(reportFile, content, "utf8");
  console.log(`Saved report: ${reportFile} (${missingReport.length} entries)`);
  if (rateLimitHits > 0) {
    console.warn(`Rate limit hits during run: ${rateLimitHits}`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
