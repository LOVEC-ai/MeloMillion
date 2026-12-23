import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const toTc = OpenCC.Converter({ from: "cn", to: "tw" });
const toSc = OpenCC.Converter({ from: "t", to: "cn" });
const MUSIC_FILE = path.join("data", "music.json");
const REPORT_FILE = "audit-music-report.md";
const RESET_BAD =
  process.argv.includes("--reset-bad") || process.env.RESET_BAD === "true";

const CHAR_EQUIV = {
  "妳": "你",
  "姊": "姐",
  "孃": "娘",
  "淒": "凄",
  "訣": "决",
  "诀": "决",
  "著": "着",
  "峯": "峰",
  "臺": "台",
  "裏": "里",
  "羣": "群",
  "祕": "秘",
  "鬆": "松",
  "捨": "舍"
};

const BAD_VERSION_RE =
  /\b(live|concert|tour|unplugged|acoustic|remix|karaoke|instrumental|tribute|cover|remake|demo|club mix|radio edit|dj|medley|reprise|orchestral|symphony|sing[- ]?along|off vocal|minus one|tre lune mmxix)\b|演唱[會会]|現場|现场|巡演|巡迴|巡回|音乐节|音樂節|跨年|春晚|我是歌手|歌手·|歌手\s*\d|歌手当打|歌手當打|聲生不息|声生不息|蒙面唱將|蒙面唱将|蒙面歌王|中國好聲音|中国好声音|時光音樂會|时光音乐会|天賜的聲音|天赐的声音|嗨[,，、\s]*唱[起起來来]|鮮聽版|鲜听版|混音|深情搖滾版|深情摇滚版|重燃愛戀|重燃爱恋|電影版|电影版|伴奏|純音樂|纯音乐|卡拉ok|翻唱|重唱|改編|改编|串烧|串燒|组曲|組曲|致敬|音樂會|音乐会/i;

const COMPILATION_RE =
  /精選|精选|greatest hits|best of|essential|collection|anthology|compilation|discography|全集|珍藏|真經典|真经典|極品音色|极品音色|金曲|老歌|回憶|回忆|寶麗金.*系列|宝丽金.*系列|復黑王|复黑王|101|合輯|合辑|群星|various artists|紀念[輯集]?|纪念[辑集]?|典藏|世紀|世纪|經典|经典|super hits|gold|ultimate|renext|妹力四射/i;

const FORCE_RESET_YEAR_MISMATCH = new Set([
  "m1987_2",
  "m1988_9",
  "m1993_10",
  "m2001_2",
  "m2016_2"
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(str = "") {
  let s = toSc(String(str)).toLowerCase();
  for (const [a, b] of Object.entries(CHAR_EQUIV)) {
    if (s.includes(a)) s = s.replaceAll(a, b);
  }
  return s
    .replace(/[\s\u3000·•‧・．:：\-–—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "")
    .trim();
}

function previewKey(url = "") {
  return String(url || "").trim().split("?")[0];
}

async function fetchJsonWithRetry(url, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MeloMillion-MusicAudit/1.1" }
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

  const countries = item.region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];

  for (const country of countries) {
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
    artistMismatch: [],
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

      if (item.previewUrl.includes("dzcdn.net")) {
        checked++;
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
      const yearDiff = relYear ? Math.abs(Number(relYear) - Number(year)) : 0;
      const detail = `${label} => [${hit.storeCountry}] "${track}" / "${artist}" / "${album}" (${relYear || "?"})`;

      const normTitles = [item.sc, item.tc, toTc(item.sc || "")]
        .map(normalizeText)
        .filter(Boolean);
      const normTrack = normalizeText(track);
      const titleOk = normTitles.some(
        (t) => normTrack === t || (t.length >= 2 && (normTrack.includes(t) || t.includes(normTrack)))
      );

      const expectedArtists = `${item.creator || ""}/${item.creatorTc || ""}`
        .split(/[/|、&]/)
        .map(normalizeText)
        .filter(Boolean);
      const isVarious = expectedArtists.some((a) => a.includes("群星"));
      const normArtist = normalizeText(artist);
      const returnedHasCjk = /[\u4e00-\u9fff]/.test(artist);
      const artistOk =
        isVarious ||
        !expectedArtists.length ||
        !returnedHasCjk ||
        expectedArtists.some((a) => normArtist.includes(a) || a.includes(normArtist));

      const forceReset =
        FORCE_RESET_YEAR_MISMATCH.has(item.id) && yearDiff > 1;

      let shouldReset = false;
      if (BAD_VERSION_RE.test(`${track} ${album}`) || forceReset) {
        findings.liveOrBad.push(detail);
        shouldReset = true;
      } else if (!titleOk) {
        findings.titleMismatch.push(detail);
        shouldReset = true;
      } else if (!artistOk) {
        findings.artistMismatch.push(detail);
        shouldReset = true;
      }

      if (COMPILATION_RE.test(album)) {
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
    `- Verified: **${checked}**`,
    `- Reset bad entries: **${resetCount}** (RESET_BAD=${RESET_BAD})`,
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
    `Summary: liveOrBad=${findings.liveOrBad.length}, titleMismatch=${findings.titleMismatch.length}, artistMismatch=${findings.artistMismatch.length}, unverified=${findings.unverified.length}, missing=${findings.missingPreview.length}`
  );
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
