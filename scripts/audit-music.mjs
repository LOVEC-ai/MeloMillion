import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const CONFIG_PATH = path.join("data", "config.json");
if (!fs.existsSync(CONFIG_PATH)) {
  throw new Error(`Missing required config file: ${CONFIG_PATH}`);
}

const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const BAD_VERSION_RE = new RegExp(CONFIG.badVersionPatterns.join("|"), "i");
const COMPILATION_RE = new RegExp(CONFIG.compilationPatterns.join("|"), "i");
const VARIOUS_LABELS = new Set(CONFIG.variousArtistLabels || []);

const toTc = OpenCC.Converter({ from: "cn", to: "twp" });
const toSc = OpenCC.Converter({ from: "t", to: "cn" });

const MUSIC_FILE = path.join("data", "music.json");
const REPORT_FILE = "audit-music-report.md";
const RESET_BAD =
  process.argv.includes("--reset-bad") || process.env.RESET_BAD === "true";

let rateLimitHits = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  return toSc(String(str))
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

async function fetchJsonWithRetry(url, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-MusicAudit/3.0" }
      });
      if (res.status === 429 || res.status === 403) {
        rateLimitHits++;
        if (i < retries) {
          await sleep(3000 * Math.pow(2, i));
          continue;
        }
        return null;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (i < retries) await sleep(1500);
    }
  }
  return null;
}

async function lookupTrackByPreview(item) {
  const targetKey = previewKey(item.previewUrl);
  if (!targetKey) return null;

  const sc = (item.sc || "").trim();
  const tc = toTc(sc).trim();
  const primaryArtist = (item.creator || "").split(/[/|、&]/)[0].trim();
  const primaryArtistTc = toTc(primaryArtist).trim();

  const terms = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtistTc}`.trim() : "",
    sc
  ].filter(Boolean);

  const countries =
    item.region === "HK" ? CONFIG.music.hkFirstStores : CONFIG.music.stores;

  for (const country of countries) {
    for (const term of [...new Set(terms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${CONFIG.music.searchLimit}&country=${country}`;
      const data = await fetchJsonWithRetry(url);
      await sleep(200);
      const hit = (data?.results || []).find(
        (r) => r.previewUrl && previewKey(r.previewUrl) === targetKey
      );
      if (hit) return { ...hit, storeCountry: country };
    }
  }
  return null;
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
}

async function main() {
  if (!fs.existsSync(MUSIC_FILE)) {
    throw new Error(`Missing ${MUSIC_FILE}`);
  }
  const musicData = JSON.parse(fs.readFileSync(MUSIC_FILE, "utf8"));
  const cap = CONFIG.music.reportCap;

  const findings = {
    badHost: [],
    liveOrBad: [],
    titleMismatch: [],
    artistMismatch: [],
    unverified: [],
    skippedDeezer: [],
    yearMismatch: [],
    compilations: [],
    missingPreview: []
  };

  let total = 0;
  let checked = 0;
  let resetCount = 0;

  for (const year of Object.keys(musicData).sort()) {
    const list = musicData[year];
    if (!Array.isArray(list)) continue;

    for (const item of list) {
      total++;
      const label = `${item.id} (${year} ${item.sc || ""} - ${item.creator || ""})`;
      if (!item.previewUrl) {
        findings.missingPreview.push(label);
        continue;
      }

      if (!isAllowedHttpsUrl(item.previewUrl, CONFIG.allowedAudioHosts)) {
        findings.badHost.push(`${label} => ${item.previewUrl}`);
        continue;
      }

      if (!isAllowedHttpsUrl(item.previewUrl, ["apple.com", "mzstatic.com"])) {
        findings.skippedDeezer.push(label);
        continue;
      }

      const hit = await lookupTrackByPreview(item);
      checked++;
      if (!hit) {
        findings.unverified.push(label);
        await sleep(CONFIG.music.auditDelayMs);
        continue;
      }

      const track = hit.trackName || "";
      const album = hit.collectionName || "";
      const artist = hit.artistName || "";
      const relYear = hit.releaseDate ? String(hit.releaseDate).slice(0, 4) : "";
      const yearDiff = relYear ? Math.abs(Number(relYear) - Number(year)) : 0;
      const detail = `${label} => [${hit.storeCountry}] "${track}" / "${artist}" / "${album}" (${relYear || "?"})`;

      const normExpected = normalizeText(item.sc || "");
      const normTrack = normalizeText(track);
      const titleOk =
        normExpected &&
        (normTrack === normExpected ||
          (normExpected.length >= 2 &&
            (normTrack.includes(normExpected) || normExpected.includes(normTrack))));

      const expectedArtists = (item.creator || "")
        .split(/[/|、&]/)
        .map(normalizeText)
        .filter(Boolean);
      const isVarious = [...VARIOUS_LABELS].some((lbl) =>
        normalizeText(item.creator || "").includes(normalizeText(lbl))
      );
      const normArtist = normalizeText(artist);
      const returnedHasCjk = /[\u4e00-\u9fff]/.test(artist);
      const artistOk =
        isVarious ||
        !expectedArtists.length ||
        !returnedHasCjk ||
        expectedArtists.some((a) => normArtist.includes(a) || a.includes(normArtist));

      let shouldReset = false;
      if (BAD_VERSION_RE.test(toSc(`${track} ${album}`))) {
        findings.liveOrBad.push(detail);
        shouldReset = true;
      } else if (!titleOk) {
        findings.titleMismatch.push(detail);
        shouldReset = true;
      } else if (!artistOk) {
        findings.artistMismatch.push(detail);
        shouldReset = true;
      }

      if (COMPILATION_RE.test(toSc(album))) {
        findings.compilations.push(detail);
      }

      if (relYear && yearDiff > 1) {
        findings.yearMismatch.push(detail);
      }

      if (RESET_BAD && shouldReset) {
        item.poster = null;
        item.previewUrl = null;
        resetCount++;
      }

      await sleep(CONFIG.music.auditDelayMs);
    }
  }

  if (RESET_BAD && resetCount > 0) {
    writeJsonAtomic(MUSIC_FILE, musicData);
  }

  const lines = [
    `# Music Audit Report`,
    ``,
    `- Total songs: **${total}**`,
    `- Verified (Apple/iTunes): **${checked}**`,
    `- Skipped non-Apple (Deezer): **${findings.skippedDeezer.length}**`,
    `- Rate limit hits: **${rateLimitHits}**`,
    `- Reset bad entries: **${resetCount}** (RESET_BAD=${RESET_BAD})`,
    ``,
    `## Disallowed Audio Host (${findings.badHost.length})`,
    ...(findings.badHost.length ? findings.badHost.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Live / Concert / Cover / Remix (${findings.liveOrBad.length})`,
    ...(findings.liveOrBad.length ? findings.liveOrBad.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Title Mismatch (${findings.titleMismatch.length})`,
    ...(findings.titleMismatch.length ? findings.titleMismatch.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Artist Mismatch (${findings.artistMismatch.length})`,
    ...(findings.artistMismatch.length ? findings.artistMismatch.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Unverified Preview URL (${findings.unverified.length})`,
    ...(findings.unverified.length ? findings.unverified.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Skipped Non-Apple Preview (${findings.skippedDeezer.length})`,
    ...(findings.skippedDeezer.length ? findings.skippedDeezer.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Compilation Album Cover (${findings.compilations.length})`,
    ...(findings.compilations.length ? findings.compilations.slice(0, cap).map((x) => `- ${x}`) : [`- None`]),
    ...(findings.compilations.length > cap ? [`- ... (${findings.compilations.length - cap} more)`] : []),
    ``,
    `## Release Year Diff > 1 (${findings.yearMismatch.length})`,
    ...(findings.yearMismatch.length ? findings.yearMismatch.slice(0, cap).map((x) => `- ${x}`) : [`- None`]),
    ...(findings.yearMismatch.length > cap ? [`- ... (${findings.yearMismatch.length - cap} more)`] : []),
    ``,
    `## Missing Preview (${findings.missingPreview.length})`,
    ...(findings.missingPreview.length ? findings.missingPreview.map((x) => `- ${x}`) : [`- None`])
  ];

  fs.writeFileSync(REPORT_FILE, lines.join("\n") + "\n", "utf8");
  console.log(`Audit report saved: ${REPORT_FILE}`);
  console.log(
    `Summary: badHost=${findings.badHost.length}, liveOrBad=${findings.liveOrBad.length}, titleMismatch=${findings.titleMismatch.length}, artistMismatch=${findings.artistMismatch.length}, unverified=${findings.unverified.length}, skippedDeezer=${findings.skippedDeezer.length}, missing=${findings.missingPreview.length}, rateLimitHits=${rateLimitHits}`
  );
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
