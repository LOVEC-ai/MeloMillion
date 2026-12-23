import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const toTc = OpenCC.Converter({ from: "cn", to: "tw" });
const MUSIC_FILE = path.join("data", "music.json");
const REPORT_FILE = "audit-music-report.md";
const RESET_BAD =
  process.argv.includes("--reset-bad") || process.env.RESET_BAD === "true";

const BAD_VERSION_RE =
  /\b(live|concert|tour|unplugged|acoustic|remix|karaoke|instrumental|tribute|cover|remake|demo|club mix|radio edit|dj|medley|reprise|orchestral|symphony|sing[- ]?along|off vocal|minus one)\b|演唱[會会]|現場|现场|巡演|巡迴|巡回|音乐节|音樂節|跨年|春晚|我是歌手|歌手·|歌手\s*\d|歌手当打|歌手當打|聲生不息|声生不息|蒙面唱將|蒙面唱将|蒙面歌王|中國好聲音|中国好声音|伴奏|純音樂|纯音乐|卡拉ok|翻唱|重唱|改編|改编|串烧|串燒|组曲|組曲|致敬|音樂會|音乐会/i;

const COMPILATION_RE =
  /精選|精选|greatest hits|best of|essential|collection|anthology|compilation|discography|全集|珍藏|真經典|真经典|極品音色|极品音色|金曲|老歌|回憶|回忆|寶麗金.*系列|宝丽金.*系列|復黑王|复黑王|101|合輯|合辑|群星|various artists|紀念[輯集]?|纪念[辑集]?|典藏|世紀|世纪|經典|经典|super hits|gold|ultimate|renext/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  return String(str)
    .toLowerCase()
    .replace(/[\s\u3000·•:：\-—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "")
    .trim();
}

function previewKey(url = "") {
  return String(url || "").trim().split("?")[0];
}

async function fetchJsonWithRetry(url, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-MusicAudit/1.0" }
      });
      if (res.status === 429 || res.status === 403) {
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
  const tc = (item.tc || toTc(sc)).trim();
  const primaryArtist = (item.creator || "").split(/[/|、&]/)[0].trim();
  const primaryArtistTc = (item.creatorTc || toTc(primaryArtist)).split(/[/|、&]/)[0].trim();

  const terms = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtistTc}`.trim() : "",
    sc
  ].filter(Boolean);

  for (const country of ["TW", "HK", "US"]) {
    for (const term of [...new Set(terms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=25&country=${country}`;
      const data = await fetchJsonWithRetry(url);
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
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

async function main() {
  if (!fs.existsSync(MUSIC_FILE)) {
    throw new Error(`Missing ${MUSIC_FILE}`);
  }
  const musicData = JSON.parse(fs.readFileSync(MUSIC_FILE, "utf8"));

  const findings = {
    liveOrBad: [],
    titleMismatch: [],
    unverified: [],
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
      const label = `${item.id} (${year} ${item.sc || item.tc} - ${item.creator})`;
      if (!item.previewUrl) {
        findings.missingPreview.push(label);
        continue;
      }

      const hit = await lookupTrackByPreview(item);
      checked++;
      if (!hit) {
        findings.unverified.push(label);
        await sleep(750);
        continue;
      }

      const track = hit.trackName || "";
      const album = hit.collectionName || "";
      const artist = hit.artistName || "";
      const relYear = hit.releaseDate ? String(hit.releaseDate).slice(0, 4) : "";
      const detail = `${label} => [${hit.storeCountry}] "${track}" / "${artist}" / "${album}" (${relYear || "?"})`;

      const normTitles = [item.sc, item.tc, toTc(item.sc || "")]
        .map(normalizeText)
        .filter(Boolean);
      const normTrack = normalizeText(track);
      const titleOk = normTitles.some(
        (t) => normTrack === t || (t.length >= 2 && (normTrack.includes(t) || t.includes(normTrack)))
      );

      let shouldReset = false;
      if (BAD_VERSION_RE.test(`${track} ${album}`)) {
        findings.liveOrBad.push(detail);
        shouldReset = true;
      } else if (!titleOk) {
        findings.titleMismatch.push(detail);
        shouldReset = true;
      }

      if (COMPILATION_RE.test(album)) {
        findings.compilations.push(detail);
      }

      if (relYear && Math.abs(Number(relYear) - Number(year)) > 1) {
        findings.yearMismatch.push(detail);
      }

      if (RESET_BAD && shouldReset) {
        item.poster = null;
        item.previewUrl = null;
        resetCount++;
      }

      await sleep(750);
    }
  }

  if (RESET_BAD && resetCount > 0) {
    writeJsonAtomic(MUSIC_FILE, musicData);
  }

  const lines = [
    `# Music Audit Report`,
    ``,
    `- Total songs: **${total}**`,
    `- Verified via Apple iTunes: **${checked}**`,
    `- Reset bad entries: **${resetCount}** (RESET_BAD=${RESET_BAD})`,
    ``,
    `## Live / Concert / Cover / Remix (${findings.liveOrBad.length})`,
    ...(findings.liveOrBad.length ? findings.liveOrBad.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Title Mismatch (${findings.titleMismatch.length})`,
    ...(findings.titleMismatch.length ? findings.titleMismatch.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Unverified Preview URL (${findings.unverified.length})`,
    ...(findings.unverified.length ? findings.unverified.map((x) => `- ${x}`) : [`- None`]),
    ``,
    `## Compilation Album Cover (${findings.compilations.length})`,
    ...(findings.compilations.length ? findings.compilations.slice(0, 80).map((x) => `- ${x}`) : [`- None`]),
    ...(findings.compilations.length > 80 ? [`- ... (${findings.compilations.length - 80} more)`] : []),
    ``,
    `## Release Year Diff > 1 (${findings.yearMismatch.length})`,
    ...(findings.yearMismatch.length ? findings.yearMismatch.slice(0, 80).map((x) => `- ${x}`) : [`- None`]),
    ...(findings.yearMismatch.length > 80 ? [`- ... (${findings.yearMismatch.length - 80} more)`] : []),
    ``,
    `## Missing Preview (${findings.missingPreview.length})`,
    ...(findings.missingPreview.length ? findings.missingPreview.map((x) => `- ${x}`) : [`- None`])
  ];

  fs.writeFileSync(REPORT_FILE, lines.join("\n"), "utf8");
  console.log(`Audit report saved: ${REPORT_FILE}`);
  console.log(
    `Summary: liveOrBad=${findings.liveOrBad.length}, titleMismatch=${findings.titleMismatch.length}, unverified=${findings.unverified.length}, compilations=${findings.compilations.length}, yearMismatch=${findings.yearMismatch.length}`
  );
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
