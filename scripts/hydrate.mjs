import fs from "fs";
import path from "path";
import OpenCC from "opencc-js";

const rawToTc = OpenCC.Converter({ from: "cn", to: "tw" });
const rawToSc = OpenCC.Converter({ from: "t", to: "cn" });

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

const BAD_VERSION_RE =
  /\b(live|concert|tour|unplugged|acoustic|remix|karaoke|instrumental|tribute|cover|remake|demo|club mix|radio edit|dj|medley|reprise|orchestral|symphony|sing[- ]?along|off vocal|minus one|tre lune mmxix)\b|演唱[會会]|現場|现场|巡演|巡迴|巡回|音乐节|音樂節|跨年|春晚|我是歌手|歌手·|歌手\s*\d|歌手当打|歌手當打|聲生不息|声生不息|蒙面唱將|蒙面唱将|蒙面歌王|中國好聲音|中国好声音|時光音樂會|时光音乐会|天賜的聲音|天赐的声音|嗨[,，、\s]*唱[起起來来]|鮮聽版|鲜听版|混音|深情搖滾版|深情摇滚版|重燃愛戀|重燃爱恋|電影版|电影版|伴奏|純音樂|纯音乐|卡拉ok|翻唱|重唱|改編|改编|串烧|串燒|组曲|組曲|致敬|音樂會|音乐会/i;

const COMPILATION_RE =
  /精選|精选|greatest hits|best of|essential|collection|anthology|compilation|discography|全集|珍藏|真經典|真经典|極品音色|极品音色|金曲|老歌|回憶|回忆|寶麗金.*系列|宝丽金.*系列|復黑王|复黑王|101|合輯|合辑|群星|various artists|紀念[輯集]?|纪念[辑集]?|典藏|世紀|世纪|經典|经典|super hits|gold|ultimate|renext|妹力四射/i;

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
  "tv:1999:刑事侦缉档案IV": {
    tmdbId: 210560,
    tmdbType: "tv",
    useBackdrop: true,
    fallbackPoster: "https://image.tmdb.org/t/p/w500/5kqr3YsvW7brWtkj29BtMbPXzNs.jpg"
  },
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
  let s = rawToSc(String(str)).toLowerCase();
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

function isBadVersion(title = "", album = "") {
  return BAD_VERSION_RE.test(`${title} ${album}`);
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
        headers: { "User-Agent": "MeloMillion-Hydrator/2.4" }
      });

      if (res.status === 401) {
        throw new Error(`Authentication failed (401): ${maskSecret(url)}`);
      }

      if (res.status === 429 || res.status === 403) {
        rateLimitHits++;
        if (attempt < retries) {
          const waitMs = baseDelay * Math.pow(2, attempt);
          console.warn(`Rate limited (${res.status}), waiting ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
        console.warn(`Rate limit exhausted (${res.status}): ${maskSecret(url)}`);
        return { rateLimited: true, data: null };
      }

      if (!res.ok) {
        if (res.status !== 404) {
          console.warn(`Request failed (${res.status}): ${maskSecret(url)}`);
        }
        return { rateLimited: false, data: null };
      }

      return { rateLimited: false, data: await res.json() };
    } catch (err) {
      if (String(err?.message || "").includes("Authentication failed (401)")) throw err;
      if (attempt < retries) {
        await sleep(1500);
      } else {
        console.warn(`Network error: ${maskSecret(url)} (${err?.message || err})`);
      }
    }
  }
  return { rateLimited: false, data: null };
}

async function verifyTmdbKey() {
  if (!TMDB_KEY) {
    throw new Error("Missing TMDB_API_KEY (or TMDB_KEY). Aborting to protect existing data.");
  }
  const { data, rateLimited } = await fetchJsonWithRetry(
    `${TMDB_BASE}/configuration?api_key=${TMDB_KEY}`,
    { retries: 2, baseDelay: 2000 }
  );
  if (rateLimited) {
    throw new Error("TMDB /configuration preflight rate limited. Aborting.");
  }
  if (!data?.images) {
    throw new Error("TMDB API preflight failed. Please check the API key and network.");
  }
  console.log("TMDB API key preflight passed.");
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

function scoreItunesTrack(result, normTitles, normArtists, year, country, usedPreviewUrls) {
  const rawTrack = result.trackName || "";
  const rawAlbum = result.collectionName || "";
  const rawArtist = result.artistName || "";
  const tName = normalizeText(rawTrack);
  const aName = normalizeText(rawArtist);
  if (!tName) return -1;

  if (isBadVersion(rawTrack, rawAlbum)) return -1;

  // Reject year-tagged remake singles like "2019" when catalog year is much older
  const yearTag = /(19\d{2}|20\d{2})/.exec(rawTrack)?.[1];
  if (yearTag && year && Math.abs(Number(yearTag) - Number(year)) >= 5) {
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

  const hasArtistList = normArtists.length > 0 && !normArtists.includes("群星");
  const artistMatch =
    hasArtistList &&
    normArtists.some((ac) => ac && (aName === ac || aName.includes(ac) || ac.includes(aName)));

  // Reject wrong CJK cover singers cleanly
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

  if (COMPILATION_RE.test(rawAlbum)) {
    score -= 40;
  }

  return score;
}

async function fetchItunesFast(sc, tc, creator, creatorTc, year, region, usedPreviewUrls = new Set()) {
  const splitArtists = (s) =>
    (s || "")
      .split(/[/|、&]/)
      .map((x) => x.trim())
      .filter(Boolean);

  const artistParts = splitArtists(creator);
  const artistTcParts = splitArtists(creatorTc);
  const primaryArtist = artistParts[0] || "";
  const primaryArtistTc = artistTcParts[0] || toTc(primaryArtist);

  const searchTerms = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${primaryArtistTc}`.trim() : "",
    `${sc} ${primaryArtistTc}`.trim(),
    sc,
    tc && tc !== sc ? tc : ""
  ].filter(Boolean);

  const normTitles = [
    ...new Set([sc, tc, toTc(sc)].filter(Boolean).map(normalizeText).filter(Boolean))
  ];
  const normArtists = [
    ...new Set(
      [...artistParts, ...artistTcParts, ...artistParts.map(toTc)]
        .map(normalizeText)
        .filter(Boolean)
    )
  ];

  const countries = region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];

  for (const country of countries) {
    const countryTerms =
      country === "US"
        ? searchTerms.filter((t) => t !== sc && t !== tc)
        : searchTerms;

    for (const term of [...new Set(countryTerms)]) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=25&country=${country}`;
      const { data, rateLimited } = await fetchJsonWithRetry(url, {
        retries: 3,
        baseDelay: 4000
      });
      if (rateLimited) await sleep(4000);
      if (!data?.results?.length) continue;

      const ranked = data.results
        .map((r) => ({
          r,
          score: scoreItunesTrack(r, normTitles, normArtists, year, country, usedPreviewUrls)
        }))
        .filter((x) => x.score >= 95)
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

async function fetchDeezerTrack(sc, tc, creator, creatorTc, usedPreviewUrls = new Set()) {
  const splitArtists = (s) =>
    (s || "")
      .split(/[/|、&]/)
      .map((x) => x.trim())
      .filter(Boolean);

  const artistParts = splitArtists(creator);
  const artistTcParts = splitArtists(creatorTc);
  const primaryArtist = artistParts[0] || "";
  const queries = [
    `${sc} ${primaryArtist}`.trim(),
    tc && tc !== sc ? `${tc} ${artistTcParts[0] || primaryArtist}`.trim() : "",
    sc
  ].filter(Boolean);

  const normTitles = [
    ...new Set([sc, tc, toTc(sc)].filter(Boolean).map(normalizeText).filter(Boolean))
  ];
  const normArtists = [
    ...new Set(
      [...artistParts, ...artistTcParts, ...artistParts.map(toTc)]
        .map(normalizeText)
        .filter(Boolean)
    )
  ];

  for (const q of [...new Set(queries)]) {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10`;
    const { data } = await fetchJsonWithRetry(url, { retries: 2, baseDelay: 1500 });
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
        !normArtists.length ||
        normArtists.some((ac) => ac && (aName.includes(ac) || ac.includes(aName)));
      return titleOk && artistOk;
    });

    const hit =
      candidates.find((c) => !COMPILATION_RE.test(c.album?.title || "")) ||
      candidates[0];

    if (hit) {
      return {
        poster: hit.album
          ? hit.album.cover_xl || hit.album.cover_big || hit.album.cover_medium || null
          : null,
        previewUrl: hit.preview || null
      };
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
    console.warn(`Raw file not found: ${rawPath}`);
    return;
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
  if (category === "music") {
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
        const id = `${ID_PREFIX[category]}${year}_${i + 1}`;
        const existing = existingList.find((x) => x.id === id);
        if (!existing?.previewUrl) continue;
        const existingTitle = (existing.sc || existing.tc || "").trim();
        const same = existingTitle && (existingTitle === parsed.sc || existingTitle === parsed.tc);
        const k = previewKey(existing.previewUrl);
        if (same && k && !duplicatePreviewKeys.has(k)) {
          usedPreviewUrls.add(k);
        }
      }
    }
    if (duplicatePreviewKeys.size > 0) {
      console.log(`Detected ${duplicatePreviewKeys.size} duplicate previewUrl group(s); affected songs will be re-fetched.`);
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
        missingReport.push(`[${category} ${year} #${i + 1}] Missing title (skipped)`);
        if (Object.keys(existing).length > 0) outData[year].push({ ...existing, id });
        continue;
      }

      const existingTitle = (existing.sc || existing.tc || "").trim();
      const sameItemAsCache = Boolean(
        existingTitle && (existingTitle === parsed.sc || existingTitle === parsed.tc)
      );

      const isDuplicatePreview =
        category === "music" &&
        existing.previewUrl &&
        duplicatePreviewKeys.has(previewKey(existing.previewUrl));

      const override = MANUAL_OVERRIDES[`${category}:${year}:${parsed.sc}`];

      const cacheComplete =
        sameItemAsCache &&
        !isDuplicatePreview &&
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

      let poster = sameItemAsCache && !isDuplicatePreview ? existing.poster || null : null;
      let overview = sameItemAsCache ? existing.overview || "" : "";
      let previewUrl = sameItemAsCache && !isDuplicatePreview ? existing.previewUrl || null : null;
      let trailerKey = sameItemAsCache ? existing.trailerKey || "" : "";
      let tmdbId = sameItemAsCache ? existing.tmdbId || null : null;

      if (category === "music") {
        if (!poster || !previewUrl) {
          const hit = await fetchItunesFast(
            parsed.sc,
            parsed.tc,
            parsed.creator,
            parsed.creatorTc,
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
              parsed.tc,
              parsed.creator,
              parsed.creatorTc,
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
        }
        if (!poster) {
          missingReport.push(`[${category} ${year}] ${parsed.sc} (missing cover)`);
        }
        if (!previewUrl) {
          missingReport.push(`[${category} ${year}] ${parsed.sc} (missing preview)`);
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
          } else if (override?.fallbackPoster) {
            poster = override.fallbackPoster;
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
          missingReport.push(`[${category} ${year}] ${parsed.sc} (missing poster)`);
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
      await sleep(category === "music" ? 900 : 120);
    }
  }

  writeJsonAtomic(outPath, outData);
  console.log(`Saved: ${outPath}`);
}

async function main() {
  if (ONLY_CATEGORY && !CATEGORIES.includes(ONLY_CATEGORY)) {
    throw new Error(`Invalid category: ${ONLY_CATEGORY} (allowed: ${CATEGORIES.join(", ")})`);
  }

  const targets = ONLY_CATEGORY ? [ONLY_CATEGORY] : CATEGORIES;
  const needsTmdb = targets.some((c) => ["movie", "tv", "animation"].includes(c));
  if (needsTmdb) {
    await verifyTmdbKey();
  }

  const missingReport = [];
  for (const cat of targets) {
    console.log(`Processing category: ${cat}`);
    await processCategory(cat, missingReport);
  }

  const reportFile = ONLY_CATEGORY
    ? `missing-report-${ONLY_CATEGORY}.txt`
    : "missing-report.txt";
  fs.writeFileSync(reportFile, missingReport.join("\n"), "utf8");
  console.log(`Saved report: ${reportFile} (${missingReport.length} entries)`);
  if (rateLimitHits > 0) {
    console.warn(`Rate limit hits during run: ${rateLimitHits}`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
