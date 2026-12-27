let CONFIG = null;
let REGIONS = [["all", "全部"]];

const PLAYERS = [
  { id: "phono", era: "1980", icon: "📯", name: "留声机", spec: "78 RPM 黑胶 · 铜喇叭号筒", desc: "全自动旋转黑胶与铜号筒声场" },
  { id: "radio", era: "1990", icon: "📻", name: "晶体管收音机", spec: "AM 540–1620kHz · 电池调频", desc: "转动调频旋钮或滑动刻度盘，扫过沙沙干扰锁定电台" },
  { id: "cassette", era: "2000", icon: "📼", name: "便携磁带机", spec: "立体声磁带 · 温暖中频", desc: "弹开磁带仓插入磁带，双卷盘旋转并支持快进倒带" },
  { id: "cd", era: "2010", icon: "💿", name: "CD 播放器", spec: "16-bit DAC · 5Hz–20kHz · 90dB · 0.004%", desc: "水平托盘载入光盘，VFD 荧光屏与遥控器直选曲" },
  { id: "dap", era: "2020", icon: "📱", name: "数字音频播放器", spec: "1000+ 首随身 · 零底噪", desc: "旋转圆形 Click Wheel 滚轮咔嗒选歌，中心键播放" }
];

const CATS = [
  { id: "music", sc: "中文歌", icon: "🎵", desc: "真实试听与年代音质模拟", emojis: ["🎤","🎧","🎸","🎹","🎷","🥁","🎻","📻","💿","🎶"] },
  { id: "movie", sc: "华语电影", icon: "🎬", desc: "中港澳台院线经典", emojis: ["🎬","🎞️","📽️","🍿","🎭","🏮","🗡️","🌃","🎥","🌟"] },
  { id: "tv", sc: "华语影视", icon: "📺", desc: "神剧与高分剧集", emojis: ["📺","🎭","🏯","🔍","💞","📜","✨","🎙️","🏙️","🎬"] },
  { id: "animation", sc: "华语动画", icon: "🎨", desc: "国漫与港台卡通", emojis: ["🎨","🐉","🦊","✨","🚀","🐼","🏮","⚡","🖌️","🌟"] }
];

const GENRES_BY_CAT = {
  music: [["all","全部"],["mandopop","国语"],["cantopop","粤语"],["hokkien","闽南/方言"],["rock_folk","摇滚/民谣"]],
  movie: [["all","全部"],["drama","剧情"],["comedy","喜剧"],["action","动作/武侠"],["romance","爱情"],["scifi","科幻/奇幻"]],
  tv: [["all","全部"],["costume","古装/武侠"],["modern","都市/偶像"],["crime","悬疑/罪案"],["family","家庭/喜剧"]],
  animation: [["all","全部"],["ani_movie","动画电影"],["ani_series","动画剧集"]]
};

const ERAS = [
  ["all", "全47年 (1980–2026)", "完整经历五代播放器演变", 1980, 2026],
  ["8090", "80·90年代 (1980–1999)", "留声机与晶体管收音机", 1980, 1999],
  ["0015", "千禧黄金 (2000–2015)", "便携磁带机与 CD 时代", 2000, 2015],
  ["1626", "近十年 (2016–2026)", "CD 末期与数字随身听", 2016, 2026]
];

const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } }
function escHtml(s) { return String(s || "").replace(/[&<>"']/g, m => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[m])); }
function dataQuerySuffix() { return CONFIG?.dataVersion != null ? `?v=${encodeURIComponent(String(CONFIG.dataVersion))}` : ""; }
function regionLabel(code) { return CONFIG?.regionLabels?.[code] || code || ""; }
function buildRegionsList() { if (CONFIG?.regionLabels) REGIONS = Object.entries(CONFIG.regionLabels); }
function hash(s) { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); }
function openModal(h) { $("mbody").innerHTML = h; $("modal").hidden = false; }
function closeModal() { $("modal").hidden = true; $("mbody").innerHTML = ""; }

let voterId = ls("so_voter");
if (!voterId || voterId.length < 8) {
  voterId = (crypto.randomUUID ? crypto.randomUUID() : "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36));
  ls("so_voter", voterId);
}

let playerPref = ls("so_player") || "auto";
if (playerPref !== "auto" && !PLAYERS.some(p => p.id === playerPref)) playerPref = "auto";
let activePlayer = "phono";
let autoSeq = ls("so_autoseq") !== "0";
let seqActive = false;
let seqSkipTimer = null;
let uiLang = ls("so_lang") || "cn", conv = null, convToCn = null;
let muted = ls("so_mute") === "1";
let curCat = ls("so_cat") || "music"; if (!CATS.some(c => c.id === curCat)) curCat = "music";
let fGenre = ls("so_genre") || "all";
let fEra = ls("so_era") || "all"; if (!ERAS.some(e => e[0] === fEra)) fEra = "all";

let CATALOGS = Object.create(null), ITEMS_BY_ID = Object.create(null), TRIVIA = Object.create(null);
let ROUNDS = [], S = null, sel = null, pausedAfterVote = false, view = "play", pool = [], saving = false, dmLock = false;
let revealedMax = -1, revealedAll = false;
let votesMap = Object.create(null), rankCache = Object.create(null), dmChampion = null, curRankTab = "save", dmTotal = 0;
let FRIEND_BATTLE = null, _sb = null, _drawWizRef = null, showRailHint = null;
let au = new Audio();
au.muted = muted;
au.preservesPitch = false;

/* Hardware simulation state */
let phonoDiscAngle = 0, phonoRaf = null;
let radioOn = true, radioFreq = 560, radioTuneQ = 1, radioLockTimer = null, radioGlideRaf = null;
let cassOpen = false, cassMode = "stop", flutterTimer = null;
let cdOpen = false, cdReading = false, cdTimer = null;
let dapMenuMode = false, dapStepAccum = 0, dapHighlight = 0;
let playReqToken = 0, playRenderToken = 0;
let seqBannerMsg = "";

function playerForYear(y) {
  if (playerPref !== "auto") return playerPref;
  const n = Number(y) || 1980;
  if (n < 1990) return "phono";
  if (n < 2000) return "radio";
  if (n < 2010) return "cassette";
  if (n < 2020) return "cd";
  return "dap";
}

/* OpenCC pure automatic Simplified <-> Traditional conversion */
function L(s) {
  if (!s) return "";
  if (uiLang !== "tw" || !window.OpenCC) return s;
  try { conv = conv || OpenCC.Converter({ from: "cn", to: "twp" }); return conv(s); } catch { return s; }
}
function toCn(s) {
  if (!s) return "";
  if (!window.OpenCC) return s;
  try { convToCn = convToCn || OpenCC.Converter({ from: "t", to: "cn" }); return convToCn(s); } catch { return s; }
}
function cnYear(y) {
  const d = L("〇壹贰叁肆伍陆柒捌玖");
  return /^\d{4}$/.test(y) ? y.replace(/\d/g, ch => d[ch]) : L("经典");
}
function normalizeMatchText(str) {
  return toCn(String(str || "")).toLowerCase().replace(/[\s\u3000·•‧・．:：\-–—_()（）《》「」『』.,!?'\"`，！？、。；：“”‘’～~]+/g, "");
}
function isVariousArtist(artist) {
  const norm = normalizeMatchText(artist);
  return (CONFIG?.variousArtistLabels || []).some(lbl => norm.includes(normalizeMatchText(lbl)));
}
function itemTitle(it) {
  if (!it) return "";
  const base = (it.sc || "").trim() || toCn((it.tc || "").trim());
  return uiLang === "tw" ? L(base) : base;
}
function itemCreator(it) {
  if (!it) return "";
  const base = (it.creator || "").trim() || toCn((it.creatorTc || "").trim());
  if (!base) return "";
  const parts = base.split(/\s*\/\s*/);
  const dedup = parts.length === 2 && toCn(parts[0]) === toCn(parts[1]) ? parts[0] : base;
  return uiLang === "tw" ? L(dedup) : dedup;
}
function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ============================================================
   Web Audio Era Acoustic Engine (CORS-safe noise/foley synthesis)
   ============================================================ */
let _actx = null, _noiseNode = null, _noiseFilter = null, _noiseGain = null, _noiseType = "";
function ensureCtx() {
  if (muted) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!_actx) _actx = new AC();
    if (_actx.state === "suspended") _actx.resume();
    return _actx;
  } catch { return null; }
}
function makeNoiseBuffer(ctx, mode) {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (mode === "phono") {
      last = (last + 0.08 * w) / 1.08;
      const pop = Math.random() < 0.0011 ? (Math.random() * 2 - 1) * 1.15 : 0;
      data[i] = clamp(last * 2.2 + w * 0.22 + pop, -1, 1);
    } else if (mode === "radio") {
      data[i] = w * 0.85;
    } else {
      last = (last + 0.04 * w) / 1.04;
      data[i] = last * 1.2 + w * 0.16;
    }
  }
  return buf;
}
function stopAmbient() {
  if (_noiseGain && _actx) {
    try { _noiseGain.gain.setTargetAtTime(0, _actx.currentTime, 0.04); } catch {}
  }
}
function setAmbient(mode, level) {
  if (muted || level <= 0.001) { stopAmbient(); return; }
  const ctx = ensureCtx();
  if (!ctx) return;
  if (!_noiseNode || _noiseType !== mode) {
    try { if (_noiseNode) _noiseNode.stop(); } catch {}
    _noiseType = mode;
    _noiseNode = ctx.createBufferSource();
    _noiseNode.buffer = makeNoiseBuffer(ctx, mode);
    _noiseNode.loop = true;
    _noiseFilter = ctx.createBiquadFilter();
    _noiseGain = ctx.createGain();
    _noiseGain.gain.value = 0;
    if (mode === "phono") { _noiseFilter.type = "bandpass"; _noiseFilter.frequency.value = 1150; _noiseFilter.Q.value = 0.7; }
    else if (mode === "radio") { _noiseFilter.type = "bandpass"; _noiseFilter.frequency.value = 1900; _noiseFilter.Q.value = 0.9; }
    else { _noiseFilter.type = "highpass"; _noiseFilter.frequency.value = 2600; }
    _noiseNode.connect(_noiseFilter);
    _noiseFilter.connect(_noiseGain);
    _noiseGain.connect(ctx.destination);
    _noiseNode.start();
  }
  try { _noiseGain.gain.setTargetAtTime(clamp(level, 0, 0.22), ctx.currentTime, 0.05); } catch {}
}
function playFoley(kind) {
  const ctx = ensureCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const tone = (freq, dur, type = "sine", vol = 0.06, delay = 0, endFreq = null) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t + delay);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + delay + dur);
    g.gain.setValueAtTime(0.0001, t + delay);
    g.gain.linearRampToValueAtTime(vol, t + delay + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t + delay); o.stop(t + delay + dur + 0.02);
  };
  if (kind === "switch") tone(900, 0.02, "square", 0.04, 0, 260);
  else if (kind === "eject") { tone(260, 0.08, "sawtooth", 0.04, 0, 110); tone(520, 0.06, "triangle", 0.05, 0.09, 310); }
  else if (kind === "insert") { tone(180, 0.07, "square", 0.04, 0, 95); tone(380, 0.06, "triangle", 0.04, 0.05); }
  else if (kind === "cdTray") tone(210, 0.28, "sine", 0.035, 0, 260);
  else if (kind === "cdLock") { tone(1320, 0.05, "sine", 0.045, 0); tone(1760, 0.07, "sine", 0.04, 0.06); }
  else if (kind === "wheelTick") tone(3200, 0.008, "triangle", 0.032, 0, 2100);
  else if (kind === "confirm") { tone(330, 0.09, "triangle", 0.06, 0, 220); tone(523.25, 0.16, "triangle", 0.05, 0.05); }
  else if (kind === "win") [392, 493.88, 587.33, 783.99].forEach((f, idx) => tone(f, 0.3, "triangle", 0.05, idx * 0.065));
}

function clearTimers() {
  if (phonoRaf) { cancelAnimationFrame(phonoRaf); phonoRaf = null; }
  if (flutterTimer) { clearInterval(flutterTimer); flutterTimer = null; }
  if (cdTimer) { clearTimeout(cdTimer); cdTimer = null; }
  if (seqSkipTimer) { clearTimeout(seqSkipTimer); seqSkipTimer = null; }
  if (radioLockTimer) { clearTimeout(radioLockTimer); radioLockTimer = null; }
  if (radioGlideRaf) { cancelAnimationFrame(radioGlideRaf); radioGlideRaf = null; }
}
function stopPlaybackEngines() {
  clearTimers();
  stopAmbient();
}
function stopAudio(keepSeq = false) {
  playReqToken++;
  if (!keepSeq) seqActive = false;
  stopPlaybackEngines();
  au.pause();
  try { au.currentTime = 0; } catch {}
  au.playbackRate = 1;
  au.volume = muted ? 0 : 1;
  cassMode = "stop";
  syncHardwareVisuals();
}

/* ============================================================
   Turnstile, Supabase, Battle Param & Data Loaders
   ============================================================ */
const yearRandomCache = new Map();
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pickUpToTen(items, cacheKey, lockedId = null) {
  if (items.length <= 10) return items;
  if (yearRandomCache.has(cacheKey)) {
    const ids = yearRandomCache.get(cacheKey);
    const hit = items.filter(it => ids.has(it.id));
    if (hit.length === 10) return hit;
  }
  let picked;
  if (lockedId && items.some(it => it.id === lockedId)) {
    const locked = items.find(it => it.id === lockedId);
    picked = shuffleArray([locked, ...shuffleArray(items.filter(it => it.id !== lockedId)).slice(0, 9)]);
  } else {
    picked = shuffleArray(items).slice(0, 10);
  }
  yearRandomCache.set(cacheKey, new Set(picked.map(it => it.id)));
  return picked;
}

let _tsWidgetId = null, _tsToken = "", _tsWaiters = [];
function getTurnstileSiteKey() { return String(CONFIG?.public?.turnstileSiteKey || "").trim(); }
function initTurnstile() {
  const siteKey = getTurnstileSiteKey();
  if (!siteKey || !window.turnstile || _tsWidgetId !== null) return;
  try {
    _tsWidgetId = window.turnstile.render("#cfTurnstile", {
      sitekey: siteKey,
      appearance: "interaction-only",
      callback: (tok) => { _tsToken = tok; while (_tsWaiters.length) _tsWaiters.shift()(tok); },
      "expired-callback": () => { _tsToken = ""; try { window.turnstile.reset(_tsWidgetId); } catch {} },
      "error-callback": () => { _tsToken = ""; while (_tsWaiters.length) _tsWaiters.shift()(""); }
    });
  } catch {}
}
function consumeTurnstileToken() {
  return new Promise((resolve) => {
    if (!getTurnstileSiteKey()) { resolve(""); return; }
    initTurnstile();
    if (_tsToken) { const tok = _tsToken; _tsToken = ""; try { window.turnstile.reset(_tsWidgetId); } catch {} resolve(tok); return; }
    const timer = setTimeout(() => resolve(""), 7000);
    _tsWaiters.push((tok) => { clearTimeout(timer); if (tok) { _tsToken = ""; try { window.turnstile.reset(_tsWidgetId); } catch {} } resolve(tok); });
  });
}

function parseBattleParam() {
  try {
    const raw = new URLSearchParams(location.search).get("b");
    const prefixMap = CONFIG?.idPrefix;
    if (!raw || raw.length > 2048 || !prefixMap) return null;
    const parts = raw.split(".");
    const cat = parts[0], era = ERAS.some(e => e[0] === parts[1]) ? parts[1] : "all";
    const pairsStr = parts.length >= 5 ? parts[4] : parts[3];
    if (!cat || !pairsStr || !Object.hasOwn(prefixMap, cat)) return null;
    const expected = prefixMap[cat], picks = Object.create(null);
    pairsStr.split(",").slice(0, 60).forEach(seg => {
      const [y, id] = seg.split(":");
      if (y && id && /^\d{4}$/.test(y) && new RegExp(`^${expected}${y}_\\d+$`).test(id)) picks[y] = id;
    });
    return Object.keys(picks).length ? { cat, era, picks } : null;
  } catch { return null; }
}
function buildBattleUrl() {
  const pairs = pickList().map(p => `${p.y}:${p.s.id}`).join(",");
  return `${location.origin}${location.pathname}?b=${encodeURIComponent(`${curCat}.${fEra}.10.0.${pairs}`)}`;
}

const CATALOG_PROMISES = Object.create(null);
async function ensureCatalogLoaded(cat) {
  if (CATALOGS[cat]) return;
  if (CATALOG_PROMISES[cat]) return CATALOG_PROMISES[cat];
  CATALOG_PROMISES[cat] = (async () => {
    try {
      const r = await fetch(`./data/${cat}.json${dataQuerySuffix()}`);
      if (r.ok) { CATALOGS[cat] = await r.json(); Object.values(CATALOGS[cat]).flat().forEach(it => { ITEMS_BY_ID[it.id] = it; }); }
    } catch {} finally { delete CATALOG_PROMISES[cat]; }
  })();
  return CATALOG_PROMISES[cat];
}
function sb() {
  try {
    const url = String(CONFIG?.public?.supabaseUrl || "").trim();
    const key = String(CONFIG?.public?.supabaseAnonKey || "").trim();
    if (!url.startsWith("https://") || !key || !window.supabase) return null;
    return _sb || (_sb = window.supabase.createClient(url, key));
  } catch { return null; }
}
async function fetchYearVotes(cat, year) {
  const cl = sb(); if (!cl) return;
  const { data, error } = await cl.from("work_votes").select("item_id, save_count, dm_wins").eq("category", cat).eq("year", Number(year));
  if (error) { toast("❌ " + error.message); return; }
  if (data) data.forEach(d => { votesMap[`${cat}_${year}_${d.item_id}`] = d; });
}
async function sendVote(cat, year, item, isDm = false) {
  const cl = sb(); if (!cl) return false;
  const turnstileToken = await consumeTurnstileToken();
  if (!turnstileToken) { toast("Verification blocked or timed out. Disable ad-blockers or refresh and retry."); return false; }
  const { data, error } = await cl.functions.invoke("vote", {
    body: {
      item_id: item.id, category: cat, year: Number(year),
      title: item.sc || toCn(item.tc || ""), region: item.region, genre: item.genre,
      is_dm: isDm, voter_id: voterId, turnstileToken
    }
  });
  if (error || data?.error) { toast("❌ " + (data?.error || error?.message || "Vote verification failed.")); return false; }
  delete rankCache[`${cat}_save`]; delete rankCache[`${cat}_dm`];
  await fetchYearVotes(cat, year);
  return true;
}

function stateKey() { return `so_v5_${curCat}_${fGenre}_${fEra}`; }
function loadState() { try { const s = JSON.parse(ls(stateKey())); if (s && typeof s.round === "number" && s.picks) return s; } catch {} return { round: 0, picks: {} }; }
function persist() { ls(stateKey(), JSON.stringify(S)); }
function buildRounds() {
  const catData = CATALOGS[curCat] || {};
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];
  return Object.keys(catData).sort().filter(y => Number(y) >= eraMeta[3] && Number(y) <= eraMeta[4]).map(y => {
    const filtered = (catData[y] || []).filter(it => fGenre === "all" || it.genre === fGenre);
    return { y, items: pickUpToTen(filtered, `${curCat}:${fGenre}:${y}`, S?.picks?.[y] || null) };
  }).filter(r => r.items.length > 0);
}
function getPickedIndex(r) {
  if (!r || !S?.picks) return null;
  const v = S.picks[r.y]; if (v == null) return null;
  if (typeof v === "number") return v < r.items.length ? v : null;
  const idx = r.items.findIndex(it => it.id === v); return idx >= 0 ? idx : null;
}
function pickList() {
  return ROUNDS.map(r => { const idx = getPickedIndex(r); return idx != null ? { y: r.y, s: r.items[idx] } : null; }).filter(Boolean);
}

/* ============================================================
   Audio resolution, era playback engine & sequential autoplay
   ============================================================ */
async function resolveAudioUrl(it, forceRefresh = false) {
  if (it.previewUrl && !forceRefresh) return it.previewUrl;
  const titleQuery = (it.sc || toCn(it.tc || "")).trim();
  if (!titleQuery) return "";
  const artist = (it.creator || toCn(it.creatorTc || "")).split(/[/|、&]/)[0].trim();
  const countries = it.region === "HK" ? (CONFIG?.music?.hkFirstStores || ["HK", "TW", "US"]) : (CONFIG?.music?.stores || ["TW", "HK", "US"]);
  const badRe = Array.isArray(CONFIG?.badVersionPatterns) && CONFIG.badVersionPatterns.length ? new RegExp(CONFIG.badVersionPatterns.join("|"), "i") : null;
  const qNorm = normalizeMatchText(titleQuery), aNorm = normalizeMatchText(artist), various = isVariousArtist(artist);
  for (const country of countries) {
    try {
      const q = encodeURIComponent(various || !artist ? titleQuery : `${titleQuery} ${artist}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=${country}&entity=song&limit=${CONFIG?.music?.searchLimit || 10}`);
      if (!res.ok) continue;
      const json = await res.json();
      const hit = json.results?.find(r => {
        if (!r.previewUrl) return false;
        if (badRe && badRe.test(toCn(`${r.trackName || ""} ${r.collectionName || ""}`))) return false;
        const tn = normalizeMatchText(r.trackName), an = normalizeMatchText(r.artistName);
        return (tn === qNorm || (qNorm.length >= 2 && (tn.includes(qNorm) || qNorm.includes(tn)))) && (!aNorm || various || an.includes(aNorm) || aNorm.includes(an));
      });
      if (hit) { it.previewUrl = hit.previewUrl; if (!it.poster && hit.artworkUrl100) it.poster = hit.artworkUrl100.replace("100x100", "600x600"); return hit.previewUrl; }
    } catch {}
  }
  return "";
}

function startEraEngine() {
  if (phonoRaf) { cancelAnimationFrame(phonoRaf); phonoRaf = null; }
  if (flutterTimer) { clearInterval(flutterTimer); flutterTimer = null; }
  if (curCat !== "music" || au.paused) { stopAmbient(); return; }

  if (activePlayer === "phono") {
    au.volume = muted ? 0 : 0.92;
    au.playbackRate = 1;
    let lastT = performance.now();
    const tick = (now) => {
      if (activePlayer !== "phono" || au.paused) { phonoRaf = null; return; }
      const dt = Math.min(0.08, (now - lastT) / 1000);
      lastT = now;
      // Subtle authentic mechanical wobble
      au.playbackRate = 1 + 0.005 * Math.sin(now / 420);
      setAmbient("phono", 0.072);
      phonoDiscAngle = (phonoDiscAngle + dt * 168) % 360;
      const disc = $("phonoDisc");
      if (disc) disc.style.transform = `rotate(${phonoDiscAngle}deg)`;
      phonoRaf = requestAnimationFrame(tick);
    };
    phonoRaf = requestAnimationFrame(tick);
  } else if (activePlayer === "radio") {
    if (!radioOn) { stopAmbient(); au.volume = 0; return; }
    au.playbackRate = 1;
    au.volume = muted ? 0 : (0.08 + 0.92 * radioTuneQ * radioTuneQ);
    setAmbient("radio", 0.014 + 0.14 * (1 - radioTuneQ));
  } else if (activePlayer === "cassette") {
    au.volume = muted ? 0 : 0.96;
    cassMode = "play";
    setAmbient("cassette", 0.022);
    const t0 = performance.now();
    flutterTimer = setInterval(() => {
      if (au.paused || activePlayer !== "cassette") { clearInterval(flutterTimer); flutterTimer = null; return; }
      const s = (performance.now() - t0) / 1000;
      au.playbackRate = 1 + 0.0045 * Math.sin(s * 2.6) + 0.002 * Math.sin(s * 7.1);
    }, 80);
  } else {
    au.volume = muted ? 0 : 1;
    au.playbackRate = 1;
    stopAmbient();
  }
}

function scheduleAutoSkip(reason) {
  const r = ROUNDS[S.round];
  if (!seqActive || !autoSeq || !r || curCat !== "music" || view !== "play") return;
  const nextIdx = (sel ?? -1) + 1;
  if (nextIdx >= r.items.length) {
    seqActive = false;
    seqBannerMsg = `✅ ${L("本年全部")} ${r.items.length} ${L("首已自动揭晓完毕，请留下你的选择！")}`;
    syncSeqBar();
    return;
  }
  seqBannerMsg = reason;
  syncSeqBar();
  if (seqSkipTimer) clearTimeout(seqSkipTimer);
  seqSkipTimer = setTimeout(() => {
    seqSkipTimer = null;
    if (seqActive && autoSeq && view === "play" && curCat === "music") selectTrack(nextIdx, true, true);
  }, 1400);
}

async function playCurrentTrack(it, isManual = false, fromSeq = false) {
  const token = ++playReqToken;
  if (curCat !== "music" || !it) return false;
  if (muted) {
    seqActive = false;
    seqBannerMsg = `🔇 ${L("当前已静音，请点左侧栏开启声音后试听")}`;
    syncSeqBar();
    if (isManual) toast(L("当前已静音，点左侧栏 🔇 开启声音"));
    return false;
  }
  if (activePlayer === "radio" && !radioOn) {
    if (isManual) toast(L("收音机电源未打开，请先点 POWER"));
    return false;
  }

  const hadCached = Boolean(it.previewUrl);
  let url = await resolveAudioUrl(it, false);
  if (token !== playReqToken) return false;
  if (!url) {
    if (fromSeq && seqActive) scheduleAutoSkip(`⏭ 《${itemTitle(it)}》${L("暂缺试听源，即将切下一首...")}`);
    else if (isManual) toast(L("未找到官方试听"));
    return false;
  }

  au.volume = muted ? 0 : (activePlayer === "radio" ? (0.08 + 0.92 * radioTuneQ * radioTuneQ) : 1);
  au.playbackRate = 1;
  if (au.src !== url) au.src = url;
  if (au.paused) {
    try {
      await au.play();
    } catch (err) {
      if (token !== playReqToken) return false;
      if (hadCached && err?.name !== "NotAllowedError") {
        url = await resolveAudioUrl(it, true);
        if (token !== playReqToken) return false;
        if (url) {
          au.src = url;
          try { await au.play(); } catch {
            if (fromSeq && seqActive) scheduleAutoSkip(`⏭ 《${itemTitle(it)}》${L("音频加载失败，切下一首...")}`);
            return false;
          }
        } else {
          if (fromSeq && seqActive) scheduleAutoSkip(`⏭ 《${itemTitle(it)}》${L("暂缺试听源，切下一首...")}`);
          return false;
        }
      } else {
        if (fromSeq) {
          seqActive = false;
          seqBannerMsg = `▶ ${L("浏览器拦截了自动播放，请点播放器上的 ▶ 开始连播")}`;
          syncSeqBar();
        } else if (isManual) {
          toast(L("播放失败"));
        }
        return false;
      }
    }
  }
  if (token !== playReqToken) return false;
  if (fromSeq) seqBannerMsg = "";
  startEraEngine();
  syncHardwareVisuals();
  return true;
}

function togglePlayPause() {
  const r = ROUNDS[S.round]; if (!r || sel == null) return;
  const it = r.items[sel];
  if (curCat !== "music") { openTrailer(it, r.y); return; }
  if (!au.paused) {
    seqActive = false;
    au.pause();
    stopPlaybackEngines();
    cassMode = "stop";
    syncHardwareVisuals();
  } else {
    seqActive = autoSeq;
    seqBannerMsg = "";
    playCurrentTrack(it, true, autoSeq);
  }
}

/* Radio frequency & smooth needle glide */
function stationFreqForIndex(idx, total) {
  return Math.round(560 + (idx / Math.max(1, total - 1)) * 1000);
}
function glideRadioTo(targetFreq, onDone) {
  if (radioGlideRaf) cancelAnimationFrame(radioGlideRaf);
  const start = radioFreq, diff = targetFreq - start;
  const dur = 380, t0 = performance.now();
  const step = (now) => {
    const p = clamp((now - t0) / dur, 0, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    radioFreq = start + diff * ease;
    const dist = Math.abs(radioFreq - targetFreq);
    radioTuneQ = clamp(1 - dist / 55, 0, 1);
    if (activePlayer === "radio" && radioOn && !muted) setAmbient("radio", 0.014 + 0.12 * (1 - radioTuneQ));
    syncHardwareVisuals();
    if (p < 1) radioGlideRaf = requestAnimationFrame(step);
    else { radioGlideRaf = null; radioFreq = targetFreq; radioTuneQ = 1; if (onDone) onDone(); }
  };
  radioGlideRaf = requestAnimationFrame(step);
}
function applyRadioTuneFromDrag() {
  const r = ROUNDS[S.round];
  if (!r || !radioOn) { stopAmbient(); au.volume = 0; syncHardwareVisuals(); return; }
  let bestIdx = 0, bestDist = 9999;
  r.items.forEach((_, idx) => {
    const d = Math.abs(radioFreq - stationFreqForIndex(idx, r.items.length));
    if (d < bestDist) { bestDist = d; bestIdx = idx; }
  });
  radioTuneQ = clamp(1 - bestDist / 52, 0, 1);
  if (activePlayer === "radio") {
    au.volume = muted ? 0 : (0.08 + 0.92 * radioTuneQ * radioTuneQ);
    setAmbient("radio", 0.014 + 0.14 * (1 - radioTuneQ));
  }
  syncHardwareVisuals();
  if (radioLockTimer) clearTimeout(radioLockTimer);
  if (radioTuneQ > 0.74 && sel !== bestIdx) {
    radioLockTimer = setTimeout(() => {
      radioLockTimer = null;
      if (activePlayer !== "radio" || !radioOn) return;
      sel = bestIdx;
      revealedMax = Math.max(revealedMax, sel);
      const it = r.items[sel];
      if (getPickedIndex(r) != null) showTriviaFor(it, r.y);
      upd();
      if (curCat === "music") playCurrentTrack(it, false, seqActive);
      else syncHardwareVisuals();
    }, 110);
  }
}

/* ============================================================
   Gramophone queue drawer (modal)
   ============================================================ */
function openPhonoQueueModal() {
  const r = ROUNDS[S.round]; if (!r) return;
  revealedAll = true;
  const picked = getPickedIndex(r);
  const showVotes = picked != null;
  const totalVotes = r.items.reduce((s, it) => s + (votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0), 0);
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const rows = r.items.map((it, i) => {
    const vCount = votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0;
    const pct = totalVotes > 0 ? Math.round((vCount / totalVotes) * 100) : 0;
    const em = catMeta.emojis[(i * 3 + hash(it.sc || "")) % catMeta.emojis.length];
    return `
      <div class="pickrow" data-pq="${i}" style="${i === sel ? "border-color:var(--acc)" : ""}">
        <div class="y">${String(i + 1).padStart(2, "0")}${i === picked ? " ✓" : ""}</div>
        ${it.poster ? `<img class="rart loaded" src="${escHtml(it.poster)}" alt=""/>` : `<div class="tthumb">${em}</div>`}
        <div class="t"><b>${escHtml(itemTitle(it))}</b><small>${escHtml(itemCreator(it))} · ${escHtml(L(regionLabel(it.region)))}</small></div>
        ${showVotes ? `<span class="glob">${pct}% (${vCount})</span>` : `<button class="play" type="button">${curCat === "music" ? "▶" : "🎬"}</button>`}
      </div>`;
  }).join("");
  openModal(`<h3>${escHtml(r.y)} · ${escHtml(L("本年唱片队列"))} (${r.items.length})</h3><div style="max-height:60vh;overflow:auto">${rows}</div>`);
  $("mbody").querySelectorAll("[data-pq]").forEach(row => {
    row.onclick = () => {
      const idx = Number(row.dataset.pq);
      closeModal();
      selectTrack(idx, true, autoSeq);
    };
  });
  syncHardwareVisuals();
}

/* ============================================================
   Visual sync & autoplay bars
   ============================================================ */
function buildTriviaHtml(it, year) {
  let battleHtml = "";
  if (FRIEND_BATTLE && FRIEND_BATTLE.cat === curCat && FRIEND_BATTLE.picks[year]) {
    const fid = FRIEND_BATTLE.picks[year], fItem = ITEMS_BY_ID[fid];
    if (fItem) {
      const same = fid === it.id;
      battleHtml = `<div style="margin-bottom:5px;padding:5px 9px;border-radius:7px;background:${same ? "rgba(16,185,129,.18)" : "rgba(244,63,94,.18)"};font-weight:700;font-size:12px">
        ${same ? `🤝 ${escHtml(L("默契！好友这一年也留了"))}《${escHtml(itemTitle(fItem))}》` : `💥 ${escHtml(L("分歧！好友这一年选的是"))}《${escHtml(itemTitle(fItem))}》`}
      </div>`;
    }
  }
  if (TRIVIA[it.id]) return `${battleHtml}<b>💡 ${escHtml(L("作品冷知识"))} · 《${escHtml(itemTitle(it))}》</b>：${escHtml(L(TRIVIA[it.id]))}`;
  return `${battleHtml}<b>💡 《${escHtml(itemTitle(it))}》(${escHtml(year)})</b> · ${escHtml(itemCreator(it))}`;
}

function showTriviaFor(it, year) {
  const box = $("triviaBox");
  if (!it) {
    if (box) box.hidden = true;
    const gp = $("phonoTriviaSlot"); if (gp) gp.hidden = true;
    return;
  }
  const html = buildTriviaHtml(it, year);
  if (box) { box.hidden = false; box.innerHTML = `<div class="tb-inner">${html}</div>`; }
  const gp = $("phonoTriviaSlot");
  if (gp) { gp.hidden = false; gp.innerHTML = html; }
}

function syncSeqBar() {
  const r = ROUNDS[S.round];
  const it = r && sel != null ? r.items[sel] : null;
  const playing = !au.paused;
  const pct = au.duration ? clamp((au.currentTime / au.duration) * 100, 0, 100) : 0;
  const msg = seqBannerMsg || (it
    ? `${seqActive ? L("自动连播") : L("当前曲目")} ${(sel ?? 0) + 1} / ${r?.items.length || 0} · 《${itemTitle(it)}》`
    : L("点击开始试听"));

  // Sync integrated Gramophone progress bar
  if (activePlayer === "phono") {
    const pDot = $("phonoSeqDot"), pMsg = $("phonoSeqMsg"), pTime = $("phonoSeqTime"), pFill = $("phonoSeqFill"), pAuto = $("phonoSeqAutoBtn"), pNext = $("phonoSeqNextBtn");
    const strip = $("phonoSeqStrip");
    if (strip) strip.hidden = curCat !== "music";
    if (pDot) pDot.classList.toggle("paused", !playing);
    if (pMsg) pMsg.textContent = msg;
    if (pTime) pTime.textContent = `${fmtTime(au.currentTime)} / ${fmtTime(au.duration || 30)}`;
    if (pFill) pFill.style.width = `${pct}%`;
    if (pAuto) { pAuto.classList.toggle("on", autoSeq); pAuto.textContent = `🔁 ${L(autoSeq ? "连播: 开" : "连播: 关")}`; }
    if (pNext) pNext.textContent = `⏭ ${L("下一首")}`;
  }

  // Sync external seqBar (used by Radio / Cassette / CD / DAP)
  const bar = $("seqBar"); if (!bar) return;
  if (curCat !== "music" || view !== "play" || !r || activePlayer === "phono") { bar.hidden = true; return; }
  bar.hidden = false;

  if (!bar.dataset.ready) {
    bar.dataset.ready = "1";
    bar.innerHTML = `
      <div class="seq-top">
        <div class="seq-left"><span class="seq-dot" id="seqDot"></span><span class="seq-msg" id="seqMsg"></span></div>
        <div class="seq-right">
          <span class="seq-time" id="seqTime">0:00 / 0:30</span>
          <button type="button" class="seq-btn" id="seqAutoBtn"></button>
          <button type="button" class="seq-btn" id="seqNextBtn"></button>
        </div>
      </div>
      <div class="seq-prog"><div class="seq-fill" id="seqFill"></div></div>`;
    $("seqAutoBtn").onclick = toggleAutoSeqMode;
    $("seqNextBtn").onclick = jumpNextTrack;
  }

  $("seqDot").classList.toggle("paused", !playing);
  $("seqMsg").textContent = msg;
  $("seqTime").textContent = `${fmtTime(au.currentTime)} / ${fmtTime(au.duration || 30)}`;
  $("seqFill").style.width = `${pct}%`;
  const ab = $("seqAutoBtn");
  ab.classList.toggle("on", autoSeq);
  ab.textContent = `🔁 ${L(autoSeq ? "自动连播: 开" : "自动连播: 关")}`;
  $("seqNextBtn").textContent = `⏭ ${L("下一首")}`;
}

function toggleAutoSeqMode() {
  autoSeq = !autoSeq;
  ls("so_autoseq", autoSeq ? "1" : "0");
  seqActive = autoSeq && !au.paused;
  seqBannerMsg = "";
  syncSeqBar();
  if (autoSeq && au.paused && curCat === "music") {
    const curR = ROUNDS[S.round];
    if (curR) selectTrack(sel ?? 0, true, true);
  }
}
function jumpNextTrack() {
  const curR = ROUNDS[S.round]; if (!curR) return;
  const nextIdx = ((sel ?? -1) + 1) % curR.items.length;
  seqActive = autoSeq;
  seqBannerMsg = "";
  selectTrack(nextIdx, true, autoSeq);
}
function jumpPrevTrack() {
  const curR = ROUNDS[S.round]; if (!curR) return;
  const prevIdx = ((sel ?? 0) - 1 + curR.items.length) % curR.items.length;
  seqActive = autoSeq;
  seqBannerMsg = "";
  selectTrack(prevIdx, true, autoSeq);
}

function syncHardwareVisuals() {
  const r = ROUNDS[S.round];
  const it = r && sel != null ? r.items[sel] : null;
  const playing = !au.paused && curCat === "music";
  const pct = au.duration ? clamp((au.currentTime / au.duration) * 100, 0, 100) : 0;
  const picked = getPickedIndex(r);
  const showVotes = picked != null;

  document.querySelectorAll("#trackRack .titem").forEach((el, idx) => {
    el.classList.toggle("active", idx === sel);
    el.classList.toggle("voted", idx === picked);
    const showBlind = curCat === "music" && !showVotes && !revealedAll && idx > revealedMax && idx !== sel;
    el.classList.toggle("blind", showBlind);
  });

  if (activePlayer === "phono") {
    const tonearm = $("phonoTonearm"), waves = $("phonoWaves"), lbl = $("phonoLabel");
    if (tonearm) {
      const deg = playing ? 36 + (pct / 100) * 20 : 24;
      tonearm.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
    if (waves) waves.classList.toggle("on", playing);
    if (lbl) {
      const nextSrc = it?.poster || "";
      if (lbl.dataset.src !== nextSrc || lbl.dataset.title !== (it?.sc || "")) {
        lbl.dataset.src = nextSrc;
        lbl.dataset.title = it?.sc || "";
        lbl.innerHTML = nextSrc ? `<img src="${escHtml(nextSrc)}" alt=""/>` : escHtml(it ? itemTitle(it).slice(0, 6) : "78");
      }
    }
    const pCard = $("phonoNowCard");
    if (pCard) pCard.classList.toggle("voted", sel != null && sel === picked);
    const pArt = $("phonoNowArt"), pInfo = $("phonoNowInfo");
    const isBlind = curCat === "music" && !showVotes && !revealedAll && (sel ?? 0) > revealedMax;
    if (pArt) {
      pArt.classList.toggle("blind", isBlind);
      const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
      const em = it ? catMeta.emojis[hash(it.sc || "") % catMeta.emojis.length] : "🎵";
      const src = it?.poster || "";
      if (pArt.dataset.src !== src) {
        pArt.dataset.src = src;
        pArt.innerHTML = src ? `<img src="${escHtml(src)}" alt=""/>` : em;
      }
    }
    if (pInfo) pInfo.classList.toggle("blind", isBlind);
    const pTitle = $("phonoNowTitle"), pSub = $("phonoNowSub"), pReg = $("phonoNowReg"), pQ = $("phonoQpill"), pVbar = $("phonoNowVbar");
    if (pTitle) pTitle.textContent = it ? itemTitle(it) : "";
    if (pSub) pSub.textContent = it ? itemCreator(it) : "";
    if (pReg) pReg.textContent = it ? L(regionLabel(it.region)) : "";
    if (pQ && r) pQ.textContent = `${(sel ?? 0) + 1} / ${r.items.length} · ${L("队列")}`;
    if (pVbar && r && it) {
      if (showVotes) {
        const tot = r.items.reduce((s, x) => s + (votesMap[`${curCat}_${r.y}_${x.id}`]?.save_count || 0), 0);
        const cnt = votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0;
        const vpct = tot > 0 ? Math.round((cnt / tot) * 100) : 0;
        pVbar.hidden = false;
        pVbar.innerHTML = `<span class="gram-vtrack"><i style="width:${vpct}%"></i></span><span>${vpct}% (${cnt} ${escHtml(L("票"))})</span>`;
      } else {
        pVbar.hidden = true;
      }
    }
    const pBtn = $("phonoPlayBtn");
    if (pBtn) {
      pBtn.textContent = curCat === "music" ? (playing ? "⏸" : "▶") : "🎬";
      pBtn.title = curCat === "music" ? L(playing ? "抬针暂停" : "落针播放") : L("观看预告片");
    }
    const trBtn = $("phonoTrailerBtn");
    if (trBtn) trBtn.hidden = curCat === "music";
  } else if (activePlayer === "radio") {
    const needle = $("radioNeedle"), fVal = $("radioFreqVal"), pLed = $("radioPowerLed"), tLed = $("radioTunedLed");
    const grille = $("radioGrille"), scale = $("radioScale"), nowT = $("radioNowTitle"), nowS = $("radioNowSub"), kDot = $("radioKnobDot");
    const pos = clamp((radioFreq - 530) / (1620 - 530), 0, 1) * 100;
    if (needle) needle.style.left = `${pos}%`;
    if (kDot) kDot.style.transform = `rotate(${-140 + (pos / 100) * 280}deg)`;
    if (fVal) fVal.textContent = `${Math.round(radioFreq)} kHz`;
    if (scale) scale.classList.toggle("off", !radioOn);
    if (pLed) pLed.classList.toggle("on", radioOn);
    if (tLed) tLed.classList.toggle("on", radioOn && radioTuneQ > 0.72);
    if (grille) grille.classList.toggle("pulse", playing && radioTuneQ > 0.72);
    if (nowT) nowT.textContent = !radioOn ? L("电源已关闭") : (radioTuneQ > 0.65 && it ? `《${itemTitle(it)}》` : L("电台搜寻中... 沙沙沙"));
    if (nowS) nowS.textContent = !radioOn ? "POWER OFF" : (radioTuneQ > 0.65 && it ? itemCreator(it) : `AM ${Math.round(radioFreq)} kHz`);
    const bars = $("radioSigBars");
    if (bars) { const lit = radioOn ? Math.round(radioTuneQ * 5) : 0; [...bars.children].forEach((b, i) => b.classList.toggle("on", i < lit)); }
    document.querySelectorAll(".radio-pip").forEach((p, i) => p.classList.toggle("on", radioOn && i === sel && radioTuneQ > 0.72));
    const btn = $("radioPlayBtn"); if (btn) btn.textContent = playing ? "⏸" : "▶";
  } else if (activePlayer === "cassette") {
    const door = $("cassDoor"), rL = $("reelL"), rR = $("reelR"), tL = $("tapeRingL"), tR = $("tapeRingR");
    if (door) door.classList.toggle("open", cassOpen);
    if (rL) { rL.classList.toggle("spin", playing && cassMode === "play"); rL.classList.toggle("fast", cassMode === "ff" || cassMode === "rew"); }
    if (rR) { rR.classList.toggle("spin", playing && cassMode === "play"); rR.classList.toggle("fast", cassMode === "ff" || cassMode === "rew"); }
    if (tL) { const sz = Math.round(38 - (pct / 100) * 14); tL.style.width = `${sz}px`; tL.style.height = `${sz}px`; }
    if (tR) { const sz = Math.round(24 + (pct / 100) * 14); tR.style.width = `${sz}px`; tR.style.height = `${sz}px`; }
    const cPlay = $("cassPlayBtn"), cEj = $("cassEjectBtn");
    if (cPlay) cPlay.classList.toggle("down", playing);
    if (cEj) cEj.classList.toggle("down", cassOpen);
    const lblT = $("cassLabelTitle"), lblS = $("cassLabelSub"), lblI = $("cassLabelImg");
    if (lblT) lblT.textContent = cassOpen ? L("仓门已开：点右侧磁带插入") : (it ? itemTitle(it) : L("未插入磁带"));
    if (lblS) lblS.textContent = it && !cassOpen ? `${itemCreator(it)} · SIDE A` : L("点 EJECT 选带");
    if (lblI) { if (it?.poster && !cassOpen) { lblI.src = it.poster; lblI.hidden = false; } else lblI.hidden = true; }
  } else if (activePlayer === "cd") {
    const tray = $("cdTray"), disc = $("cdDisc"), vTr = $("cdVfdTrack"), vTm = $("cdVfdTime"), vSt = $("cdVfdStatus"), bars = $("cdVfdBars"), img = $("cdDiscImg");
    if (tray) tray.classList.toggle("open", cdOpen);
    if (disc) disc.classList.toggle("spin", playing && !cdOpen && !cdReading);
    if (img) { if (it?.poster) { img.src = it.poster; img.hidden = false; } else img.hidden = true; }
    if (vTr) vTr.textContent = `TRK ${String((sel ?? -1) + 1).padStart(2, "0")}/${String(r?.items.length || 0).padStart(2, "0")}`;
    if (vTm) vTm.textContent = cdReading ? "TOC.." : fmtTime(au.currentTime);
    if (vSt) vSt.textContent = cdOpen ? "OPEN" : (cdReading ? "READING TOC" : (playing ? "PLAY" : "STOP"));
    if (bars) bars.classList.toggle("live", playing && !cdOpen);
    document.querySelectorAll(".cd-rkey").forEach((k, i) => k.classList.toggle("on", i === sel));
  } else if (activePlayer === "dap") {
    const fill = $("dapFill"), curT = $("dapTimeCur"), remT = $("dapTimeRem");
    const art = $("dapArt"), dTitle = $("dapTitle"), dArtist = $("dapArtist"), dReg = $("dapReg");
    if (fill) fill.style.width = `${pct}%`;
    if (curT) curT.textContent = fmtTime(au.currentTime);
    if (remT) remT.textContent = au.duration ? `-${fmtTime(Math.max(0, au.duration - au.currentTime))}` : "-0:30";
    if (!dapMenuMode) {
      if (dTitle) dTitle.textContent = it ? itemTitle(it) : L("请旋转滚轮选歌");
      if (dArtist) dArtist.textContent = it ? itemCreator(it) : "";
      if (dReg) dReg.textContent = it ? L(regionLabel(it.region)) : "";
      if (art) {
        const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
        const em = it ? catMeta.emojis[hash(it.sc || "") % catMeta.emojis.length] : "🎵";
        const nextSrc = it?.poster || "";
        if (art.dataset.src !== nextSrc) {
          art.dataset.src = nextSrc;
          art.innerHTML = nextSrc ? `<img src="${escHtml(nextSrc)}" alt=""/>` : em;
        }
      }
    } else {
      document.querySelectorAll("#dapList div").forEach((row, i) => {
        row.classList.toggle("on", i === dapHighlight);
        if (i === dapHighlight) row.scrollIntoView({ block: "nearest" });
      });
    }
  }

  syncSeqBar();
}

au.ontimeupdate = () => syncHardwareVisuals();
au.onended = () => {
  const wasSeq = seqActive && autoSeq;
  const r = ROUNDS[S.round];
  stopPlaybackEngines();
  cassMode = "stop";
  if (wasSeq && r && curCat === "music" && view === "play") {
    const nextIdx = (sel ?? -1) + 1;
    if (nextIdx < r.items.length) {
      selectTrack(nextIdx, true, true);
      return;
    }
    seqActive = false;
    seqBannerMsg = `✅ ${L("本年全部")} ${r.items.length} ${L("首已自动揭晓完毕，请选中要留下的一首！")}`;
  }
  syncHardwareVisuals();
};

/* ============================================================
   Render the 5 authentic interactive players
   ============================================================ */
function buildRackHtml(r) {
  const picked = getPickedIndex(r);
  const showVotes = picked != null;
  const totalVotes = r.items.reduce((s, it) => s + (votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0), 0);
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  return `<div class="rack" id="trackRack">${r.items.map((it, i) => {
    const blind = curCat === "music" && !showVotes && !revealedAll && i > revealedMax && i !== sel;
    const vCount = votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0;
    const pct = totalVotes > 0 ? Math.round((vCount / totalVotes) * 100) : 0;
    const numTxt = activePlayer === "radio" ? String(stationFreqForIndex(i, r.items.length)) : String(i + 1).padStart(2, "0");
    const em = catMeta.emojis[(i * 3 + hash(it.sc || "")) % catMeta.emojis.length];
    return `
      <button type="button" class="titem ${i === sel ? "active" : ""} ${i === picked ? "voted" : ""} ${blind ? "blind" : ""}" data-idx="${i}">
        <span class="tnum">${escHtml(numTxt)}</span>
        <span class="tthumb">${it.poster ? `<img src="${escHtml(it.poster)}" alt=""/>` : em}</span>
        <span class="tinfo">
          <b>${escHtml(itemTitle(it))}</b>
          <small>${escHtml(itemCreator(it))}</small>
        </span>
        ${curCat !== "music" ? `<span class="tr-btn" data-trailer="${i}">🎬 ${escHtml(L("预告"))}</span>` : ""}
        <span class="treg">${escHtml(L(regionLabel(it.region)))}</span>
        ${showVotes ? `<span class="tmini"><span class="tvpct">${pct}%</span><span class="tvbar"><i style="width:${pct}%"></i></span></span>` : ""}
      </button>`;
  }).join("")}</div>`;
}

function selectTrack(idx, autoPlay = true, fromSeq = false) {
  const r = ROUNDS[S.round];
  if (!r || idx < 0 || idx >= r.items.length) return;
  const myRound = S.round;
  if (seqSkipTimer) { clearTimeout(seqSkipTimer); seqSkipTimer = null; }
  if (cdTimer) { clearTimeout(cdTimer); cdTimer = null; }
  if (radioLockTimer) { clearTimeout(radioLockTimer); radioLockTimer = null; }

  sel = idx;
  dapHighlight = idx;
  revealedMax = Math.max(revealedMax, idx);
  if (fromSeq) seqActive = true;
  else if (autoPlay) seqActive = autoSeq;
  seqBannerMsg = "";

  const it = r.items[idx];
  if (getPickedIndex(r) != null) showTriviaFor(it, r.y);
  upd();

  if (activePlayer === "radio") {
    const targetFreq = stationFreqForIndex(idx, r.items.length);
    if (!radioOn) radioOn = true;
    playFoley("switch");
    if (fromSeq) {
      au.pause();
      glideRadioTo(targetFreq, () => {
        if (activePlayer !== "radio" || S.round !== myRound || sel !== idx) return;
        if (autoPlay && curCat === "music") playCurrentTrack(it, false, fromSeq);
      });
      return;
    }
    radioFreq = targetFreq;
    radioTuneQ = 1;
  } else if (activePlayer === "cassette") {
    cassOpen = false;
    playFoley("insert");
  } else if (activePlayer === "cd") {
    cdOpen = false;
    cdReading = true;
    playFoley("cdTray");
    syncHardwareVisuals();
    cdTimer = setTimeout(() => {
      cdTimer = null;
      if (activePlayer !== "cd" || S.round !== myRound || sel !== idx) return;
      cdReading = false;
      playFoley("cdLock");
      syncHardwareVisuals();
      if (autoPlay && curCat === "music") playCurrentTrack(it, false, fromSeq);
    }, 480);
    return;
  } else if (activePlayer === "phono") {
    playFoley("switch");
  } else if (activePlayer === "dap") {
    playFoley("wheelTick");
    if (dapMenuMode) { dapMenuMode = false; renderPlayerDeck(); }
  }

  syncHardwareVisuals();
  if (autoPlay && curCat === "music") {
    playCurrentTrack(it, !fromSeq, fromSeq);
  }
}

function renderPlayerDeck() {
  const deck = $("playerDeck");
  const r = ROUNDS[S.round];
  if (!deck || !r) return;
  const it = sel != null ? r.items[sel] : null;
  const meta = PLAYERS.find(p => p.id === activePlayer) || PLAYERS[0];
  document.body.dataset.player = activePlayer;
  $("eraTag").textContent = activePlayer === "phono" ? "" : `${meta.icon} ${L(meta.name)} (${meta.era}) · ${L(meta.spec)}`;
  const rackHtml = buildRackHtml(r);

  if (activePlayer === "phono") {
    const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
    const em = it ? catMeta.emojis[hash(it.sc || "") % catMeta.emojis.length] : "🎵";
    deck.innerHTML = `
      <div class="hw-shell hw-phono">
        <div class="gram-top">
          <svg class="gram-svg-back" viewBox="0 0 560 248" aria-hidden="true">
            <defs>
              <linearGradient id="gramWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6b3e1b"/><stop offset="55%" stop-color="#44250f"/><stop offset="100%" stop-color="#2a1507"/></linearGradient>
              <linearGradient id="gramBrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f5d282"/><stop offset="50%" stop-color="#c38e37"/><stop offset="100%" stop-color="#764b13"/></linearGradient>
              <radialGradient id="gramBell" cx="44%" cy="46%" r="58%"><stop offset="0%" stop-color="#1b0c02"/><stop offset="26%" stop-color="#6c3e0d"/><stop offset="68%" stop-color="#eab95e"/><stop offset="100%" stop-color="#8b5a19"/></radialGradient>
            </defs>
            <!-- Wooden plinth deck -->
            <rect x="64" y="16" width="322" height="218" rx="22" fill="url(#gramWood)" stroke="#b8883a" stroke-width="3"/>
            <rect x="74" y="26" width="302" height="198" rx="16" fill="none" stroke="rgba(245,210,130,.28)" stroke-width="1.2"/>
            <!-- Corner rivets -->
            <circle cx="82" cy="34" r="3.5" fill="url(#gramBrass)"/>
            <circle cx="368" cy="34" r="3.5" fill="url(#gramBrass)"/>
            <circle cx="82" cy="216" r="3.5" fill="url(#gramBrass)"/>
            <circle cx="368" cy="216" r="3.5" fill="url(#gramBrass)"/>
            <!-- Brass platter rim under disc -->
            <circle cx="200" cy="126" r="101" fill="#2d2015" stroke="url(#gramBrass)" stroke-width="4"/>
            <!-- Tonearm rest post outside outer disc edge -->
            <circle cx="299" cy="185" r="7" fill="url(#gramBrass)" stroke="#2d1a08" stroke-width="1.5"/>
            <circle cx="299" cy="185" r="2.5" fill="#2d1a08"/>
            <!-- Rear mounting bracket & flared morning-glory brass horn (zero overlap with disc) -->
            <path d="M 352 66 C 378 46, 404 44, 434 56 L 444 74 C 412 66, 382 68, 356 80 Z" fill="url(#gramBrass)" stroke="#5b370d" stroke-width="1.6"/>
            <ellipse cx="478" cy="66" rx="46" ry="52" transform="rotate(-12 478 66)" fill="url(#gramBell)" stroke="#f6d58b" stroke-width="2.8"/>
            <path d="M438 30 L468 58 M462 15 L476 54 M496 16 L484 55 M519 37 L489 62 M522 72 L490 68 M510 104 L483 75 M472 117 L477 77" stroke="rgba(45,22,4,.36)" stroke-width="1.6"/>
            <ellipse cx="468" cy="66" rx="12" ry="15" transform="rotate(-12 468 66)" fill="#180a02"/>
            <!-- Sound waves radiating from horn bell -->
            <g id="phonoWaves" fill="none" stroke="#f5cf7c" stroke-width="2.6" stroke-linecap="round">
              <path d="M 529 48 Q 539 66 529 84"/>
              <path d="M 538 37 Q 553 66 538 95" opacity=".75"/>
              <path d="M 547 26 Q 566 66 547 106" opacity=".45"/>
            </g>
          </svg>
          <div class="gram-disc" id="phonoDisc">
            <div class="gram-label" id="phonoLabel" data-src="${escHtml(it?.poster || "")}" data-title="${escHtml(it?.sc || "")}">
              ${it?.poster ? `<img src="${escHtml(it.poster)}" alt=""/>` : escHtml(it ? itemTitle(it).slice(0, 6) : "78")}
            </div>
          </div>
          <svg class="gram-svg-front" viewBox="0 0 560 248" aria-hidden="true">
            <circle cx="352" cy="66" r="14" fill="url(#gramBrass)" stroke="#4e2e0b" stroke-width="2"/>
            <circle cx="352" cy="66" r="5" fill="#2d1a08"/>
            <g id="phonoTonearm" style="transform:rotate(24deg)">
              <line x1="352" y1="66" x2="352" y2="188" stroke="#e9bd64" stroke-width="8.5" stroke-linecap="round"/>
              <line x1="352" y1="66" x2="352" y2="188" stroke="#623d10" stroke-width="2" stroke-linecap="round" opacity=".45"/>
              <circle cx="352" cy="196" r="14" fill="#d9ab54" stroke="#3e2409" stroke-width="2"/>
              <circle cx="352" cy="196" r="8.5" fill="#f3e6ca" opacity=".88"/>
              <line x1="352" y1="204" x2="352" y2="213" stroke="#e2eaf2" stroke-width="2.2" stroke-linecap="round"/>
            </g>
          </svg>
        </div>

        <div class="gram-cabinet">
          <div class="gram-deck-stack">
            <div class="gram-stack-bg2"></div>
            <div class="gram-stack-bg1"></div>
            <div class="gram-now-card" id="phonoNowCard">
              <div class="gram-now-art" id="phonoNowArt" data-src="${escHtml(it?.poster || "")}">${it?.poster ? `<img src="${escHtml(it.poster)}" alt=""/>` : em}</div>
              <div class="gram-now-info" id="phonoNowInfo">
                <div class="gram-now-meta">
                  <span class="gram-qpill" id="phonoQpill" title="${escHtml(L("查看本年全部曲目"))}">${(sel ?? 0) + 1} / ${r.items.length} · ${escHtml(L("队列"))}</span>
                  <span id="phonoNowReg">${it ? escHtml(L(regionLabel(it.region))) : ""}</span>
                  <button type="button" class="tr-btn" id="phonoTrailerBtn" ${curCat === "music" ? "hidden" : ""}>🎬 ${escHtml(L("预告"))}</button>
                </div>
                <div class="gram-now-title" id="phonoNowTitle">${it ? escHtml(itemTitle(it)) : ""}</div>
                <div class="gram-now-sub" id="phonoNowSub">${it ? escHtml(itemCreator(it)) : ""}</div>
                <div class="gram-vbar" id="phonoNowVbar" hidden></div>
              </div>
              <div class="gram-transport">
                <button type="button" class="gram-tbtn" id="phonoPrevBtn" aria-label="${escHtml(L("上一首"))}">⏮</button>
                <button type="button" class="gram-tbtn main" id="phonoPlayBtn" aria-label="${escHtml(L("播放"))}">${curCat === "music" ? "▶" : "🎬"}</button>
                <button type="button" class="gram-tbtn" id="phonoNextBtn" aria-label="${escHtml(L("下一首"))}">⏭</button>
              </div>
            </div>
          </div>

          <div class="gram-seq-strip" id="phonoSeqStrip" ${curCat === "music" ? "" : "hidden"}>
            <div class="gram-seq-row">
              <div class="gram-seq-left"><span class="seq-dot" id="phonoSeqDot"></span><span id="phonoSeqMsg"></span></div>
              <div class="gram-seq-right">
                <span class="gram-seq-time" id="phonoSeqTime">0:00 / 0:30</span>
                <button type="button" class="seq-btn" id="phonoSeqAutoBtn"></button>
                <button type="button" class="seq-btn" id="phonoSeqNextBtn"></button>
              </div>
            </div>
            <div class="gram-prog"><i id="phonoSeqFill"></i></div>
          </div>

          <div class="gram-trivia" id="phonoTriviaSlot" hidden></div>

          <div class="gram-actions">
            <button type="button" class="btn main" id="phonoSaveBtn"></button>
            <button type="button" class="btn" id="phonoAllBtn">👁 ${escHtml(L("全部揭晓"))}</button>
            <button type="button" class="btn" id="phonoResetBtn">🔄 ${escHtml(L("重置"))}</button>
          </div>
        </div>
      </div>`;
  } else if (activePlayer === "radio") {
    const pips = r.items.map((_, idx) => {
      const f = stationFreqForIndex(idx, r.items.length);
      const left = ((f - 530) / (1620 - 530)) * 100;
      return `<span class="radio-pip ${idx === sel ? "on" : ""}" data-pip="${idx}" style="left:${left}%" title="${f} kHz"></span>`;
    }).join("");
    deck.innerHTML = `
      <div class="hw-shell hw-radio">
        <div class="radio-handle"></div>
        <div class="hw-grid">
          <div class="radio-face">
            <div class="radio-top">
              <span class="spec-pill">AM TRANSISTOR · ${meta.era}</span>
              <div class="radio-lamps">
                <span><i class="led red ${radioOn ? "on" : ""}" id="radioPowerLed"></i>PWR</span>
                <span><i class="led green" id="radioTunedLed"></i>TUNED</span>
                <button type="button" class="hw-btn ${radioOn ? "on" : ""}" id="radioPowerBtn">${radioOn ? "ON" : "OFF"}</button>
              </div>
            </div>
            <div class="radio-scale-wrap ${radioOn ? "" : "off"}" id="radioScale">
              <div class="radio-pips">${pips}</div>
              <div class="radio-ticks"><span>540</span><span>750</span><span>950</span><span>1150</span><span>1350</span><span>1600</span></div>
              <div class="radio-needle" id="radioNeedle"></div>
            </div>
            <div class="radio-mid">
              <div class="radio-grille" id="radioGrille">
                <div class="radio-freq" id="radioFreqVal">${Math.round(radioFreq)} kHz</div>
                <div style="font-size:12px;font-weight:800;margin-top:2px" id="radioNowTitle"></div>
                <div style="font-size:10px;opacity:.75" id="radioNowSub"></div>
                <div class="radio-sig" id="radioSigBars" style="margin-top:5px">
                  <i style="height:4px"></i><i style="height:6px"></i><i style="height:9px"></i><i style="height:11px"></i><i style="height:14px"></i>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
                <div class="radio-knob" id="radioKnob" title="${escHtml(L("拖拽旋转调频"))}"><div class="radio-knob-dot" id="radioKnobDot"></div></div>
                <button type="button" class="hw-btn" id="radioPlayBtn">▶</button>
              </div>
            </div>
          </div>
          ${rackHtml}
        </div>
      </div>`;
  } else if (activePlayer === "cassette") {
    deck.innerHTML = `
      <div class="hw-shell hw-cassette">
        <div class="hw-grid">
          <div class="cass-deck">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="spec-pill">STEREO CASSETTE · ${meta.era}</span>
              <span style="font-size:11px;opacity:.82">🎧 ${escHtml(L("已接入耳机"))}</span>
            </div>
            <div class="cass-door ${cassOpen ? "open" : ""}" id="cassDoor">
              <div class="cass-body">
                <div class="cass-label">
                  <img id="cassLabelImg" ${it?.poster ? `src="${escHtml(it.poster)}"` : "hidden"} alt=""/>
                  <div class="cass-label-txt">
                    <b id="cassLabelTitle">${it ? escHtml(itemTitle(it)) : escHtml(L("未插入磁带"))}</b>
                    <small id="cassLabelSub">${it ? `${escHtml(itemCreator(it))} · SIDE A` : escHtml(L("点 EJECT 选带"))}</small>
                  </div>
                </div>
                <div class="cass-window">
                  <div class="reel-slot"><div class="tape-ring" id="tapeRingL"></div><div class="reel" id="reelL"></div></div>
                  <div class="reel-slot"><div class="tape-ring" id="tapeRingR"></div><div class="reel" id="reelR"></div></div>
                </div>
              </div>
            </div>
            <div class="cass-keys">
              <button type="button" class="ckey" id="cassRewBtn">⏪ REW</button>
              <button type="button" class="ckey" id="cassPlayBtn">▶ PLAY</button>
              <button type="button" class="ckey" id="cassStopBtn">■ STOP</button>
              <button type="button" class="ckey" id="cassFfBtn">⏩ FF</button>
              <button type="button" class="ckey" id="cassEjectBtn">⏏ EJECT</button>
            </div>
            <div style="font-size:11px;opacity:.76;text-align:center">${escHtml(L(meta.desc))}</div>
          </div>
          ${rackHtml}
        </div>
      </div>`;
  } else if (activePlayer === "cd") {
    const remoteBtns = r.items.map((_, i) => `<button type="button" class="cd-rkey ${i === sel ? "on" : ""}" data-cdnum="${i}">${String(i + 1).padStart(2, "0")}</button>`).join("");
    deck.innerHTML = `
      <div class="hw-shell hw-cd">
        <div class="hw-grid">
          <div class="cd-chassis">
            <div class="cd-vfd">
              <div class="cd-vfd-top">
                <span class="cd-vfd-num" id="cdVfdTrack">TRK --/--</span>
                <span class="cd-vfd-num" id="cdVfdTime">0:00</span>
                <span class="spec-pill" id="cdVfdStatus">STOP</span>
              </div>
              <div class="cd-vfd-bars" id="cdVfdBars">${"<i></i>".repeat(16)}</div>
              <div class="cd-vfd-specs">
                <span>16-BIT DAC</span><span>5Hz–20kHz</span><span>90dB</span><span>THD 0.004%</span>
              </div>
            </div>
            <div class="cd-bay">
              <div class="cd-tray ${cdOpen ? "open" : ""}" id="cdTray">
                <div class="cd-disc" id="cdDisc"><img id="cdDiscImg" ${it?.poster ? `src="${escHtml(it.poster)}"` : "hidden"} alt=""/></div>
              </div>
            </div>
            <div class="cd-btns">
              <button type="button" class="hw-btn" id="cdOpenBtn">⏏ OPEN/CLOSE</button>
              <button type="button" class="hw-btn" id="cdPrevBtn">⏮</button>
              <button type="button" class="hw-btn" id="cdPlayBtn">▶ / ⏸</button>
              <button type="button" class="hw-btn" id="cdStopBtn">■</button>
              <button type="button" class="hw-btn" id="cdNextBtn">⏭</button>
            </div>
            <div style="font-size:10px;opacity:.68;font-family:var(--mono);text-align:center">${escHtml(L("遥控器直选曲"))}</div>
            <div class="cd-remote" id="cdRemote">${remoteBtns}</div>
          </div>
          ${rackHtml}
        </div>
      </div>`;
  } else {
    const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
    const em = it ? catMeta.emojis[hash(it.sc || "") % catMeta.emojis.length] : "🎵";
    const screenBody = dapMenuMode
      ? `<div class="dap-slist" id="dapList">${r.items.map((x, i) => `<div class="${i === dapHighlight ? "on" : ""}"><span>${escHtml(itemTitle(x))}</span><span>›</span></div>`).join("")}</div>`
      : `<div class="dap-now">
          <div class="dap-art" id="dapArt" data-src="${escHtml(it?.poster || "")}">${it?.poster ? `<img src="${escHtml(it.poster)}" alt=""/>` : em}</div>
          <div class="dap-meta">
            <b id="dapTitle">${it ? escHtml(itemTitle(it)) : escHtml(L("请旋转滚轮选歌"))}</b>
            <small id="dapArtist">${it ? escHtml(itemCreator(it)) : ""}</small>
            <small id="dapReg" style="margin-top:4px;opacity:.65">${it ? escHtml(L(regionLabel(it.region))) : ""}</small>
          </div>
        </div>
        <div class="dap-prog-wrap">
          <div class="dap-prog"><i id="dapFill"></i></div>
          <div class="dap-times"><span id="dapTimeCur">0:00</span><span id="dapTimeRem">-0:30</span></div>
        </div>`;
    deck.innerHTML = `
      <div class="hw-shell hw-dap">
        <div class="hw-grid">
          <div class="dap-device">
            <div class="dap-screen" id="dapScreen">
              <div class="dap-sbar"><span>${escHtml(L(dapMenuMode ? "歌曲列表" : "正在播放"))}</span><span>1000+ · 🔋</span></div>
              ${screenBody}
            </div>
            <div class="dap-wheel" id="dapWheel" title="${escHtml(L("在圆环上顺/逆时针拖拽旋转选歌"))}">
              <button type="button" class="dw-btn dw-menu" id="dapMenuBtn">MENU</button>
              <button type="button" class="dw-btn dw-prev" id="dapPrevBtn">⏮</button>
              <button type="button" class="dw-btn dw-next" id="dapNextBtn">⏭</button>
              <button type="button" class="dw-btn dw-play" id="dapPlayBtn">▶⏸</button>
              <button type="button" class="dw-center" id="dapCenterBtn" aria-label="确认"></button>
            </div>
          </div>
          ${rackHtml}
        </div>
      </div>`;
  }

  bindPlayerEvents();
  syncHardwareVisuals();
  upd();
}

function bindPlayerEvents() {
  const r = ROUNDS[S.round]; if (!r) return;

  document.querySelectorAll("#trackRack .titem").forEach(btn => {
    btn.onclick = () => selectTrack(Number(btn.dataset.idx), true, false);
  });
  document.querySelectorAll("[data-trailer]").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.trailer);
      sel = idx; syncHardwareVisuals(); upd();
      openTrailer(r.items[idx], r.y);
    };
  });

  if (activePlayer === "phono") {
    $("phonoPrevBtn").onclick = jumpPrevTrack;
    $("phonoNextBtn").onclick = jumpNextTrack;
    $("phonoPlayBtn").onclick = () => { if (sel == null) selectTrack(0, true, autoSeq); else togglePlayPause(); };
    $("phonoSeqAutoBtn").onclick = toggleAutoSeqMode;
    $("phonoSeqNextBtn").onclick = jumpNextTrack;
    $("phonoQpill").onclick = openPhonoQueueModal;
    $("phonoTrailerBtn").onclick = () => { if (sel != null) openTrailer(r.items[sel], r.y); };
    $("phonoSaveBtn").onclick = doSave;
    $("phonoAllBtn").onclick = openPhonoQueueModal;
    $("phonoResetBtn").onclick = () => $("newBtn").click();
  } else if (activePlayer === "radio") {
    $("radioPowerBtn").onclick = () => {
      radioOn = !radioOn;
      playFoley("switch");
      if (!radioOn) { seqActive = false; au.pause(); stopAmbient(); }
      else if (sel != null && curCat === "music") { seqActive = autoSeq; playCurrentTrack(r.items[sel], true, autoSeq); }
      renderPlayerDeck();
    };
    $("radioPlayBtn").onclick = () => { if (sel == null) selectTrack(0, true, autoSeq); else togglePlayPause(); };
    document.querySelectorAll(".radio-pip").forEach(p => {
      p.onclick = (e) => { e.stopPropagation(); selectTrack(Number(p.dataset.pip), true, false); };
    });
    const scale = $("radioScale");
    if (scale) {
      let dragging = false;
      const setByX = (x) => {
        const rc = scale.getBoundingClientRect();
        radioFreq = 530 + clamp((x - rc.left) / rc.width, 0, 1) * (1620 - 530);
        applyRadioTuneFromDrag();
      };
      scale.onpointerdown = (e) => { dragging = true; try { scale.setPointerCapture(e.pointerId); } catch {} setByX(e.clientX); };
      scale.onpointermove = (e) => { if (dragging) setByX(e.clientX); };
      scale.onpointerup = () => { dragging = false; }; scale.onpointercancel = () => { dragging = false; };
    }
    const knob = $("radioKnob");
    if (knob) {
      let dragging = false, lastA = 0;
      const ang = (e) => {
        const rc = knob.getBoundingClientRect();
        return Math.atan2(e.clientY - (rc.top + rc.height / 2), e.clientX - (rc.left + rc.width / 2)) * (180 / Math.PI);
      };
      knob.onpointerdown = (e) => { dragging = true; lastA = ang(e); try { knob.setPointerCapture(e.pointerId); } catch {} };
      knob.onpointermove = (e) => {
        if (!dragging) return;
        const a = ang(e); let d = a - lastA;
        if (d > 180) d -= 360; if (d < -180) d += 360;
        lastA = a;
        radioFreq = clamp(radioFreq + d * 4.5, 530, 1620);
        applyRadioTuneFromDrag();
      };
      knob.onpointerup = () => { dragging = false; }; knob.onpointercancel = () => { dragging = false; };
    }
  } else if (activePlayer === "cassette") {
    $("cassEjectBtn").onclick = () => { cassOpen = !cassOpen; playFoley(cassOpen ? "eject" : "insert"); if (cassOpen) stopAudio(false); syncHardwareVisuals(); };
    $("cassPlayBtn").onclick = () => { cassOpen = false; playFoley("switch"); if (sel == null) selectTrack(0, true, autoSeq); else togglePlayPause(); };
    $("cassStopBtn").onclick = () => { playFoley("switch"); stopAudio(false); };
    $("cassFfBtn").onclick = () => {
      if (!au.duration) return;
      cassMode = "ff"; playFoley("switch"); au.currentTime = Math.min(au.duration - 0.5, au.currentTime + 4);
      syncHardwareVisuals(); setTimeout(() => { cassMode = au.paused ? "stop" : "play"; syncHardwareVisuals(); }, 320);
    };
    $("cassRewBtn").onclick = () => {
      if (!au.duration) return;
      cassMode = "rew"; playFoley("switch"); au.currentTime = Math.max(0, au.currentTime - 4);
      syncHardwareVisuals(); setTimeout(() => { cassMode = au.paused ? "stop" : "play"; syncHardwareVisuals(); }, 320);
    };
  } else if (activePlayer === "cd") {
    $("cdOpenBtn").onclick = () => { cdOpen = !cdOpen; playFoley("cdTray"); if (cdOpen) { seqActive = false; au.pause(); stopPlaybackEngines(); } syncHardwareVisuals(); };
    $("cdPlayBtn").onclick = () => { cdOpen = false; if (sel == null) selectTrack(0, true, autoSeq); else togglePlayPause(); };
    $("cdStopBtn").onclick = () => { playFoley("switch"); stopAudio(false); };
    $("cdPrevBtn").onclick = jumpPrevTrack;
    $("cdNextBtn").onclick = jumpNextTrack;
    document.querySelectorAll(".cd-rkey").forEach(k => {
      k.onclick = () => selectTrack(Number(k.dataset.cdnum), true, autoSeq);
    });
  } else if (activePlayer === "dap") {
    $("dapMenuBtn").onclick = () => { dapMenuMode = !dapMenuMode; dapHighlight = sel ?? 0; playFoley("wheelTick"); renderPlayerDeck(); };
    $("dapPrevBtn").onclick = jumpPrevTrack;
    $("dapNextBtn").onclick = jumpNextTrack;
    $("dapPlayBtn").onclick = () => { if (sel == null) selectTrack(0, true, autoSeq); else togglePlayPause(); };
    $("dapCenterBtn").onclick = () => {
      if (dapMenuMode) selectTrack(dapHighlight, true, autoSeq);
      else if (sel == null) selectTrack(0, true, autoSeq);
      else togglePlayPause();
    };
    const wheel = $("dapWheel");
    if (wheel) {
      let dragging = false, lastA = 0;
      const ang = (e) => {
        const rc = wheel.getBoundingClientRect();
        return Math.atan2(e.clientY - (rc.top + rc.height / 2), e.clientX - (rc.left + rc.width / 2)) * (180 / Math.PI);
      };
      wheel.onpointerdown = (e) => {
        if (e.target.closest("button")) return;
        dragging = true; lastA = ang(e); dapStepAccum = 0;
        try { wheel.setPointerCapture(e.pointerId); } catch {}
      };
      wheel.onpointermove = (e) => {
        if (!dragging) return;
        const a = ang(e); let d = a - lastA;
        if (d > 180) d -= 360; if (d < -180) d += 360;
        lastA = a; dapStepAccum += d;
        if (Math.abs(dapStepAccum) >= 34) {
          const step = dapStepAccum > 0 ? 1 : -1;
          dapStepAccum = 0;
          dapHighlight = (dapHighlight + step + r.items.length) % r.items.length;
          if (!dapMenuMode) { dapMenuMode = true; renderPlayerDeck(); }
          else syncHardwareVisuals();
          playFoley("wheelTick");
        }
      };
      wheel.onpointerup = () => { dragging = false; }; wheel.onpointercancel = () => { dragging = false; };
    }
  }
}

/* ============================================================
   Navigation, Stage, Wizard, Result, Duel & Share Poster
   ============================================================ */
function renderEraBar() {
  const bar = $("eraBar"); if (!bar) return;
  bar.innerHTML =
    `<button type="button" class="era-chip ${playerPref === "auto" ? "on" : ""}" data-p="auto">${escHtml(L("自动按年代"))}</button>` +
    PLAYERS.map(p => `<button type="button" class="era-chip ${playerPref === p.id ? "on" : ""}" data-p="${p.id}" title="${escHtml(L(p.name))} (${p.era})">${p.icon} ${p.era}</button>`).join("");
  bar.querySelectorAll("[data-p]").forEach(b => {
    b.onclick = () => {
      const r = ROUNDS[S.round];
      const wasPlaying = !au.paused;
      playerPref = b.dataset.p;
      ls("so_player", playerPref);
      if (cdTimer) { clearTimeout(cdTimer); cdTimer = null; }
      if (radioLockTimer) { clearTimeout(radioLockTimer); radioLockTimer = null; }
      if (radioGlideRaf) { cancelAnimationFrame(radioGlideRaf); radioGlideRaf = null; }
      activePlayer = playerForYear(r?.y);
      cdReading = false; cassOpen = false; cdOpen = false; dapMenuMode = false;
      au.volume = muted ? 0 : 1;
      au.playbackRate = 1;
      if (activePlayer === "radio" && r) { radioFreq = stationFreqForIndex(sel ?? 0, r.items.length); radioTuneQ = 1; }
      playFoley("switch");
      renderPlayerDeck();
      if (getPickedIndex(r) != null && r?.items[sel]) showTriviaFor(r.items[sel], r.y);
      if (wasPlaying) startEraEngine();
      else stopAmbient();
    };
  });
}

function renderNav() {
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];
  document.body.dataset.player = activePlayer;
  [["homeBtn", "🏠", "切换分类 / 播放器"], ["rankBtn", "🏆", "榜单"], ["dmNavBtn", "⚔️", "决斗"], ["muteBtn", muted ? "🔇" : "🔊", muted ? "开启声音" : "静音"]].forEach(([id, icon, tip]) => {
    const el = $(id);
    if (el) { el.textContent = icon; el.title = L(tip); el.setAttribute("aria-label", L(tip)); }
  });
  const langBtn = $("langBtn");
  if (langBtn) { langBtn.textContent = uiLang === "tw" ? "简" : "繁"; langBtn.title = L(uiLang === "tw" ? "切换简体" : "切换繁体"); }
  document.title = L("只能留一个") + " · " + L(catMeta.sc) + ` ${eraMeta[3]}–${eraMeta[4]}`;
  document.documentElement.lang = uiLang === "tw" ? "zh-Hant" : "zh-CN";
}

function upd() {
  const r = ROUNDS[S.round];
  const pickedIdx = getPickedIndex(r);
  const label = pausedAfterVote
    ? ((sel != null && sel !== pickedIdx)
      ? ("🔄 " + L("改选这一部"))
      : (S.round + 1 >= ROUNDS.length ? ("🏆 " + L("查看全部结果")) : ("➡️ " + L("继续下一年"))))
    : ("💾 " + L("留下这一年"));
  const disabled = pausedAfterVote ? false : !(r && sel != null && !saving);

  const s1 = $("saveBtn");
  if (s1) { s1.textContent = label; s1.disabled = disabled; }
  const s2 = $("phonoSaveBtn");
  if (s2) { s2.textContent = label; s2.disabled = disabled; }
}

async function renderPlay(triggerAutoplay = false) {
  const myToken = ++playRenderToken;
  const r = ROUNDS[S.round];
  const tb = $("triviaBox"); if (tb) tb.hidden = true;
  if (!r) { $("playerDeck").innerHTML = `<div class="note">${escHtml(L("当前设定下暂无作品，请点左侧 🏠 重新选择。"))}</div>`; return; }

  await fetchYearVotes(curCat, r.y);
  if (myToken !== playRenderToken || view !== "play") return;

  activePlayer = playerForYear(r.y);
  const pickedIdx = getPickedIndex(r);
  if (sel == null) sel = pickedIdx != null ? pickedIdx : 0;
  revealedMax = pickedIdx != null ? r.items.length - 1 : Math.max(revealedMax, sel);
  revealedAll = pickedIdx != null;
  dapHighlight = sel;
  radioFreq = stationFreqForIndex(sel, r.items.length);
  radioTuneQ = 1;
  cassOpen = false; cdOpen = false; cdReading = false; dapMenuMode = false;

  $("yearVert").textContent = cnYear(r.y);
  $("yearText").textContent = r.y;
  renderEraBar();
  renderNav();
  renderPlayerDeck();

  if (pickedIdx != null && r.items[sel]) showTriviaFor(r.items[sel], r.y);
  $("fastBtn").textContent = L("👁 全部揭晓");
  $("newBtn").textContent = L("🔄 重置");
  upd();

  const wizardOpen = !$("wizardOverlay").hidden;
  if (triggerAutoplay && autoSeq && curCat === "music" && pickedIdx == null && !wizardOpen && !muted) {
    seqActive = true;
    seqBannerMsg = "";
    playCurrentTrack(r.items[sel], false, true);
  }
}

function computeDecadeTitle(list) {
  const regCount = Object.create(null), genCount = Object.create(null);
  list.forEach(p => { if (p.s.region) regCount[p.s.region] = (regCount[p.s.region] || 0) + 1; if (p.s.genre) genCount[p.s.genre] = (genCount[p.s.genre] || 0) + 1; });
  const n = list.length || 1;
  const topReg = Object.entries(regCount).sort((a, b) => b[1] - a[1])[0];
  let mainTitle = "全能品鉴家";
  if (topReg && topReg[1] / n >= 0.55) mainTitle = `${regionLabel(topReg[0])}经典控`;
  const topG = Object.entries(genCount).sort((a, b) => b[1] - a[1])[0]?.[0];
  const gName = (GENRES_BY_CAT[curCat] || []).find(g => g[0] === topG)?.[1] || "";
  return gName && topG !== "all" ? `${mainTitle} · ${gName}` : mainTitle;
}

function openHalftimeModal(dStart, dEnd, picks) {
  const tag = computeDecadeTitle(picks);
  openModal(`
    <h3>☕ ${escHtml(L("中场休息"))} · ${dStart}–${dEnd}</h3>
    <div style="margin:6px 0 12px;padding:10px 14px;border-radius:10px;border:1px solid var(--acc);background:rgba(128,128,128,.12)">
      <div style="font-size:11.5px;opacity:.75">${escHtml(L("本十年品味称号"))}</div>
      <div style="font-size:18px;font-weight:900;color:var(--acc)">🏅 ${escHtml(L(tag))}</div>
    </div>
    <div style="max-height:40vh;overflow:auto">${picks.map(p => `<div class="pickrow" data-hy="${escHtml(p.y)}"><div class="y">${escHtml(p.y)}</div>${p.s.poster ? `<img class="rart loaded" src="${escHtml(p.s.poster)}" alt=""/>` : ""}<div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div><button class="play" type="button">${curCat === "music" ? "▶" : "🎬"}</button></div>`).join("")}</div>
    <div class="controls" style="justify-content:space-between;margin-bottom:0">
      <button class="btn" id="htDmBtn" ${picks.length < 2 ? "disabled" : ""}>⚔️ ${escHtml(L("十年小死斗"))}</button>
      <button class="btn main" id="htNextBtn">${escHtml(L("继续下一代播放器"))} ➡️</button>
    </div>`);
  $("mbody").querySelectorAll("[data-hy]").forEach(row => {
    const p = picks.find(x => x.y === row.dataset.hy); if (!p) return;
    row.onclick = () => { if (curCat === "music") playCurrentTrack(p.s, true, false); else openTrailer(p.s, p.y); };
  });
  $("htNextBtn").onclick = () => { stopAudio(false); closeModal(); if (view === "play" && curCat === "music" && autoSeq) { seqActive = true; const r = ROUNDS[S.round]; if (r) playCurrentTrack(r.items[sel ?? 0], false, true); } };
  $("htDmBtn").onclick = () => { if (picks.length < 2) return; stopAudio(false); closeModal(); pool = [...picks]; dmTotal = pool.length; view = "dm"; render(); };
}

function advanceRound() {
  const finishedYear = Number(ROUNDS[S.round]?.y);
  pausedAfterVote = false; S.round++; persist(); stopAudio(false); sel = null; revealedMax = -1;
  view = S.round >= ROUNDS.length ? "result" : "play";
  const willShowHalftime = view === "play" && Number.isInteger(finishedYear) && finishedYear % 10 === 9;
  render(!willShowHalftime);
  if (willShowHalftime) {
    const dStart = finishedYear - 9;
    const dec = pickList().filter(p => Number(p.y) >= dStart && Number(p.y) <= finishedYear);
    if (dec.length >= 1) setTimeout(() => openHalftimeModal(dStart, finishedYear, dec), 220);
  }
}

async function doSave() {
  const r = ROUNDS[S.round]; if (!r) return;
  const oldIdx = getPickedIndex(r);
  if (pausedAfterVote && sel === oldIdx) { advanceRound(); return; }
  if (saving || sel == null) return;
  const item = r.items[sel];
  saving = true; stopAudio(false); upd();
  playFoley("confirm");
  const ok = await sendVote(curCat, r.y, item, false);
  S.picks[r.y] = item.id; persist();
  saving = false; pausedAfterVote = true; revealedAll = true;
  if (ok) toast(L("已留下") + "《" + itemTitle(item) + "》· " + L("点击「继续下一年」进入下一轮"));
  await renderPlay(false);
}

async function computeTasteStats(list) {
  const reg = Object.create(null);
  list.forEach(p => { if (p.s.region) reg[p.s.region] = (reg[p.s.region] || 0) + 1; });
  const n = list.length || 1, regPct = Object.create(null);
  for (const code of CONFIG?.allowedRegions || Object.keys(reg)) regPct[code] = Math.round(((reg[code] || 0) / n) * 100);
  let syncPct = null; const cl = sb();
  if (cl && list.length) {
    try {
      const { data } = await cl.from("work_votes").select("year, item_id, save_count").eq("category", curCat).in("year", list.map(p => Number(p.y)));
      if (data?.length) {
        const byY = {}; data.forEach(d => { (byY[d.year] = byY[d.year] || []).push(d); });
        let sum = 0, cnt = 0;
        list.forEach(p => {
          const arr = byY[Number(p.y)] || [], maxV = Math.max(0, ...arr.map(x => x.save_count));
          if (maxV > 0) { sum += (arr.find(x => x.item_id === p.s.id)?.save_count || 0) / maxV; cnt++; }
        });
        if (cnt > 0) syncPct = Math.round((sum / cnt) * 100);
      }
    } catch {}
  }
  const syncLabel = syncPct == null ? "暂无足够全网数据" : (syncPct >= 80 ? "全民公约数 · 时代风向标" : (syncPct >= 50 ? "雅俗共赏 · 经典派" : "遗珠猎人 · 独行侠品味"));
  return { regPct, syncPct, syncLabel, title: computeDecadeTitle(list) };
}

async function renderResult() {
  const list = pickList();
  $("rTitle").textContent = L("你的年度档案");
  $("rNote").textContent = `${L("已留")} ${list.length} / ${ROUNDS.length} ${L("年")}`;
  $("picks").innerHTML = "";
  if (list.length) {
    const statBox = document.createElement("div");
    statBox.style.cssText = "margin:10px 0 14px;padding:14px;border-radius:14px;border:1px solid var(--border);background:var(--panel);";
    statBox.textContent = L("正在生成品味鉴定报告...");
    $("picks").appendChild(statBox);
    computeTasteStats(list).then(st => {
      const regHtml = Object.entries(st.regPct).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).map(([c, p]) => `<span>${escHtml(L(regionLabel(c)))} <b>${p}%</b></span>`).join("");
      statBox.innerHTML = `<div style="font-size:11.5px;opacity:.7">${escHtml(L("专属品味鉴定"))}</div><div style="font-size:19px;font-weight:900;color:var(--acc);margin:3px 0 8px">🏅 ${escHtml(L(st.title))}</div><div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px">${regHtml}</div><div style="margin-top:6px;font-size:13px">🌍 ${escHtml(L("大众同步率"))}：<b>${st.syncPct != null ? st.syncPct + "%" : "--"}</b> <span style="opacity:.7">(${escHtml(L(st.syncLabel))})</span></div>`;
    });
  }
  list.forEach(p => {
    const row = document.createElement("div"); row.className = "pickrow";
    row.innerHTML = `<div class="y">${escHtml(p.y)}</div>${p.s.poster ? `<img class="rart loaded" src="${escHtml(p.s.poster)}" alt=""/>` : ""}<div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div><button class="play">${curCat === "music" ? "▶" : "🎬"}</button>`;
    row.onclick = () => { if (curCat === "music") playCurrentTrack(p.s, true, false); else openTrailer(p.s, p.y); };
    $("picks").appendChild(row);
  });
  $("shareBtn").textContent = L("📋 复制分享文本");
  $("posterBtn").textContent = L("📥 生成 9:16 鉴定海报");
  $("dmBtn").textContent = L("⚔️ 决斗模式"); $("dmBtn").disabled = list.length < 2;
  $("againBtn").textContent = L("🔄 重新挑战");

  let backBtn = $("backToPlayBtn");
  if (!backBtn) { backBtn = document.createElement("button"); backBtn.id = "backToPlayBtn"; backBtn.className = "btn"; $("againBtn").insertAdjacentElement("beforebegin", backBtn); }
  backBtn.textContent = "↩ " + L("返回年份修改");
  backBtn.onclick = () => { stopAudio(false); S.round = Math.max(0, ROUNDS.length - 1); persist(); view = "play"; render(false); };

  let bBtn = $("battleLinkBtn");
  if (!bBtn) { bBtn = document.createElement("button"); bBtn.id = "battleLinkBtn"; bBtn.className = "btn"; $("shareBtn").insertAdjacentElement("afterend", bBtn); }
  bBtn.textContent = "⚔️ " + L("发起好友 Battle");
  bBtn.onclick = () => { if (!list.length) return; copyText(`【${L("只能留一个")}】${L("敢来测测我们的品味默契度吗？")}\n${buildBattleUrl()}`); };
  if (FRIEND_BATTLE && FRIEND_BATTLE.cat === curCat && list.length) {
    let m = 0, c = 0; list.forEach(p => { if (FRIEND_BATTLE.picks[p.y]) { c++; if (FRIEND_BATTLE.picks[p.y] === p.s.id) m++; } });
    if (c > 0) {
      const rate = Math.round((m / c) * 100);
      const card = document.createElement("div");
      card.style.cssText = "margin:0 0 12px;padding:12px 14px;border-radius:12px;border:2px solid var(--acc2);background:var(--panel);";
      card.innerHTML = `<div style="font-weight:800;margin-bottom:6px">⚔️ ${escHtml(L("好友 Battle 默契度"))}：${rate}% (${m}/${c})</div><button type="button" class="btn" id="copyBattleResBtn">${escHtml(L("📋 复制战果回复好友"))}</button>`;
      $("picks").prepend(card);
      $("copyBattleResBtn").onclick = () => copyText(`【${L("只能留一个")} Battle】${rate}% (${m}/${c})`);
    }
  }
}

function renderDM() {
  dmLock = false;
  if (!dmTotal || pool.length > dmTotal) dmTotal = pool.length;
  const done = dmTotal - pool.length, tot = Math.max(1, dmTotal - 1);
  $("dmTitle").textContent = `${L("决斗模式")} · ${L(pool.length === 2 ? "终极总决赛" : pool.length <= 4 ? "半决赛" : "淘汰赛")}`;
  $("dmNote").textContent = `${L("第")} ${done + 1} / ${tot} ${L("场")} · ${L("还剩")} ${pool.length}`;
  $("dmVs").textContent = L("VS · 点谁谁留");
  const g = $("dmGrid"); g.innerHTML = "";
  let i = Math.floor(Math.random() * pool.length), j = Math.floor(Math.random() * (pool.length - 1));
  if (j >= i) j++;
  [i, j].forEach(k => {
    const p = pool[k], el = document.createElement("div"); el.className = "dm-card";
    el.innerHTML = `<div class="dm-cov">${p.s.poster ? `<img src="${escHtml(p.s.poster)}" alt=""/>` : "🎵"}</div><div class="dm-meta"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(p.y)} · ${escHtml(itemCreator(p.s))}</small></div>`;
    el.onclick = () => {
      if (dmLock) return; dmLock = true; stopAudio(false); playFoley("confirm");
      const other = k === i ? j : i;
      el.classList.add("win"); g.children[k === i ? 1 : 0].classList.add("lose");
      setTimeout(() => { pool.splice(other, 1); if (pool.length <= 1) { dmTotal = 0; view = "champ"; render(false); } else renderDM(); }, 340);
    };
    g.appendChild(el);
  });
}

async function renderChamp() {
  $("cup").textContent = "🏆"; $("champTitle").textContent = L("唯一的幸存者");
  const p = pool[0]; dmChampion = p;
  if (p) {
    playFoley("win");
    await sendVote(curCat, p.y, p.s, true);
    $("champCard").innerHTML = `<div class="pickrow"><div class="y">${escHtml(p.y)}</div>${p.s.poster ? `<img class="rart loaded" src="${escHtml(p.s.poster)}" alt=""/>` : ""}<div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div></div>`;
  }
  $("champPosterBtn").textContent = L("📥 导出冠军海报 (PNG)");
  $("backBtn").textContent = S.round < ROUNDS.length ? L("↩ 继续挑战") : L("↩ 返回名单");
  $("dmAgainBtn").textContent = L("⚔️ 再来一次");
}

function render(triggerAutoplay = false) {
  renderNav();
  for (const v of ["play", "result", "dm", "champ"]) $(v).hidden = (v !== view);
  if (view === "play") renderPlay(triggerAutoplay);
  else {
    const sbEl = $("seqBar"); if (sbEl) sbEl.hidden = true;
    if (view === "result") renderResult();
    else if (view === "dm") renderDM();
    else renderChamp();
  }
}

function openTrailer(it, year) {
  const qTitle = it.sc || toCn(it.tc || "");
  const safeKey = /^[A-Za-z0-9_-]{6,20}$/.test(it.trailerKey || "") ? it.trailerKey : "";
  openModal(`
    <h3>🎬 ${escHtml(itemTitle(it))} (${escHtml(year)})</h3>
    ${safeKey ? `<iframe class="tframe" src="https://www.youtube.com/embed/${safeKey}?autoplay=1" allowfullscreen></iframe>` : `<div class="note">${escHtml(L("暂未匹配到内置 YouTube 预告片："))}</div>`}
    <div class="controls" style="margin-bottom:0">
      <a class="btn main" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(qTitle + " 预告片")}" target="_blank" rel="noopener noreferrer">📺 ${escHtml(L("B站搜预告"))}</a>
      <a class="btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(qTitle + " trailer")}" target="_blank" rel="noopener noreferrer">▶ ${escHtml(L("YouTube 搜预告"))}</a>
    </div>`);
}

async function openRankings(tab = curRankTab) {
  curRankTab = tab; await ensureCatalogLoaded(curCat); const cl = sb();
  const tabsHtml = `<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="fchip ${tab === "save" ? "on" : ""}" data-rtab="save">📊 ${escHtml(L("年度保留总榜"))}</button><button class="fchip ${tab === "dm" ? "on" : ""}" data-rtab="dm">⚔️ ${escHtml(L("死斗冠军榜"))}</button></div>`;
  const bindTabs = () => { $("mbody").querySelectorAll("[data-rtab]").forEach(tb => tb.onclick = () => openRankings(tb.dataset.rtab)); };
  if (!cl) { openModal(`<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">${escHtml(L("排行榜服务未配置。"))}</div>`); bindTabs(); return; }
  const ck = `${curCat}_${tab}`;
  let data = rankCache[ck] && Date.now() - rankCache[ck].t < 60000 ? rankCache[ck].d : null;
  if (!data) {
    openModal(`<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">${escHtml(L("加载中..."))}</div>`); bindTabs();
    let q = cl.from("work_votes").select("*").eq("category", curCat);
    q = tab === "dm" ? q.gt("dm_wins", 0).order("dm_wins", { ascending: false }).limit(25) : q.order("save_count", { ascending: false }).limit(25);
    const res = await q;
    if (res.error) { $("mbody").innerHTML = `<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">❌ ${escHtml(res.error.message)}</div>`; bindTabs(); return; }
    data = res.data || []; rankCache[ck] = { t: Date.now(), d: data };
  }
  const rows = data.map((it, idx) => {
    const meta = ITEMS_BY_ID[it.item_id];
    const title = meta ? itemTitle(meta) : L(it.title);
    return `<div class="pickrow" data-rid="${escHtml(it.item_id)}" data-ry="${escHtml(it.year)}"><div class="y">#${idx + 1} · ${escHtml(it.year)}</div>${meta?.poster ? `<img class="rart loaded" src="${escHtml(meta.poster)}" alt=""/>` : ""}<div class="t"><b>${escHtml(title)}</b><small>${escHtml(L(regionLabel(it.region)))}</small></div><div class="glob">${tab === "dm" ? `🏆 ${it.dm_wins} · ${it.save_count}` : `🌍 ${it.save_count}`}</div></div>`;
  }).join("");
  $("mbody").innerHTML = `<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}${rows || `<div class="note">${escHtml(L("暂无记录"))}</div>`}`;
  bindTabs();
  $("mbody").querySelectorAll("[data-rid]").forEach(row => {
    const m = ITEMS_BY_ID[row.dataset.rid]; if (!m) return;
    row.onclick = () => { if (curCat === "music") playCurrentTrack(m, true, false); else openTrailer(m, row.dataset.ry); };
  });
}

async function exportSharePoster(champ) {
  const list = pickList(); if (!list.length && !champ) { toast(L("请先留下至少 1 部作品")); return; }
  const stats = await computeTasteStats(list.length ? list : [champ]);
  const top = champ || list[0], cv = document.createElement("canvas");
  cv.width = 1080; cv.height = 1920; const ctx = cv.getContext("2d");
  const fit = (t, w) => { let s = String(t || ""); while (s.length > 1 && ctx.measureText(s).width > w) s = s.slice(0, -1); return s === String(t || "") ? s : s.slice(0, -1) + "…"; };
  const g = ctx.createLinearGradient(0, 0, 1080, 1920); g.addColorStop(0, "#1c140c"); g.addColorStop(1, "#0d0906");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  ctx.strokeStyle = "#c9963b"; ctx.lineWidth = 4; ctx.strokeRect(36, 36, 1008, 1848);
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  ctx.fillStyle = "#d49e47"; ctx.font = "bold 36px sans-serif"; ctx.fillText(`${L("只能留一个")} · ${L(catMeta.sc)}`, 76, 120);
  if (top) {
    ctx.fillStyle = "#f4ead4"; ctx.font = "bold 56px sans-serif"; ctx.fillText(fit(`《${itemTitle(top.s)}》`, 920), 76, 260);
    ctx.fillStyle = "#a89476"; ctx.font = "28px sans-serif"; ctx.fillText(fit(`${top.y} · ${itemCreator(top.s)}`, 920), 76, 316);
  }
  ctx.fillStyle = "#d49e47"; ctx.font = "bold 32px sans-serif"; ctx.fillText(fit(`🏅 ${L(stats.title)}`, 920), 76, 400);
  const topRegs = Object.entries(stats.regPct).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  topRegs.forEach(([c, p], idx) => {
    const x = 76 + idx * 310;
    ctx.fillStyle = "#a89476"; ctx.font = "24px sans-serif"; ctx.fillText(`${L(regionLabel(c))} ${p}%`, x, 490);
    ctx.fillStyle = "#3a2e22"; ctx.fillRect(x, 508, 270, 14);
    ctx.fillStyle = ["#d49e47", "#e0633b", "#28f0c8"][idx]; ctx.fillRect(x, 508, Math.round(270 * p / 100), 14);
  });
  ctx.fillStyle = "#f4ead4"; ctx.font = "bold 26px sans-serif";
  ctx.fillText(`🌍 ${L("大众同步率")}：${stats.syncPct != null ? stats.syncPct + "% (" + L(stats.syncLabel) + ")" : L("待更多投票解锁")}`, 76, 580);
  const step = Math.max(1, Math.floor(list.length / 16));
  list.filter((_, i) => i % step === 0).slice(0, 16).forEach((p, idx) => {
    const x = 76 + (idx % 2) * 476, y = 680 + Math.floor(idx / 2) * 110;
    ctx.fillStyle = "#261b12"; ctx.fillRect(x, y - 42, 452, 84);
    ctx.strokeStyle = "#5c4529"; ctx.strokeRect(x, y - 42, 452, 84);
    ctx.fillStyle = "#d49e47"; ctx.font = "bold 24px sans-serif"; ctx.fillText(p.y, x + 18, y + 8);
    ctx.fillStyle = "#f4ead4"; ctx.font = "bold 24px sans-serif"; ctx.fillText(fit(`《${itemTitle(p.s)}》`, 330), x + 98, y + 8);
  });
  const url = cv.toDataURL("image/png");
  openModal(`<h3>📥 ${escHtml(L("9:16 海报已生成"))}</h3><div style="text-align:center;margin:10px 0"><img src="${url}" style="max-height:54vh;max-width:100%;border-radius:12px" alt="poster"/></div><div class="controls center" style="margin-bottom:0"><a class="btn main" href="${url}" download="saveone-${curCat}.png">📥 ${escHtml(L("下载 PNG"))}</a></div>`);
}

function openWizard(battleMode = false) {
  stopAudio(false);
  const rail = $("sideRail"); if (rail) rail.hidden = true;
  const ov = $("wizardOverlay"); ov.classList.remove("exiting"); ov.hidden = false;
  $("stage").classList.add("entering");
  let tmpCat = battleMode && FRIEND_BATTLE ? FRIEND_BATTLE.cat : curCat;
  let tmpEra = battleMode && FRIEND_BATTLE ? FRIEND_BATTLE.era : fEra;
  let tmpGenre = battleMode && FRIEND_BATTLE ? "all" : fGenre;
  let tmpPlayer = playerPref;
  if (!(GENRES_BY_CAT[tmpCat] || []).some(g => g[0] === tmpGenre)) tmpGenre = "all";

  function drawWiz() {
    document.body.dataset.player = tmpPlayer === "auto" ? "phono" : tmpPlayer;
    const pCards =
      `<button type="button" class="wopt ${tmpPlayer === "auto" ? "on" : ""}" data-wp="auto"><b>⏳ ${escHtml(L("按年代自动进化"))}</b><small>${escHtml(L("80s留声机 → 90s收音机 → 00s磁带机 → 10sCD机 → 20s数字播放器"))}</small></button>` +
      PLAYERS.map(p => `<button type="button" class="wopt ${tmpPlayer === p.id ? "on" : ""}" data-wp="${p.id}"><b>${p.icon} ${escHtml(L(p.name))} (${p.era})</b><small>${escHtml(L(p.spec))}</small></button>`).join("");
    $("wizCard").innerHTML = `
      <div class="wiz-top">
        <div class="wiz-title">${escHtml(L("只能留一个"))} · 1980–2026</div>
        <button type="button" class="btn" id="wizLangBtn">${uiLang === "tw" ? "简" : "繁"}</button>
      </div>
      <div class="wiz-sec">01 · ${escHtml(L("选择你的播放器体验"))}</div>
      <div class="wiz-players">${pCards}</div>
      <div class="wiz-sec">02 · ${escHtml(L("选择挑战分类"))}</div>
      <div class="wiz-cats">${CATS.map(c => `<button type="button" class="wopt ${c.id === tmpCat ? "on" : ""}" data-wc="${c.id}"><b>${c.icon} ${escHtml(L(c.sc))}</b><small>${escHtml(L(c.desc))}</small></button>`).join("")}</div>
      <div class="wiz-sec">03 · ${escHtml(L("筛选流派"))}</div>
      <div class="wiz-genres">${(GENRES_BY_CAT[tmpCat] || []).map(([k, n]) => `<button type="button" class="fchip ${k === tmpGenre ? "on" : ""}" data-wg="${k}">${escHtml(L(n))}</button>`).join("")}</div>
      <div class="wiz-sec">04 · ${escHtml(L("年代跨度"))}</div>
      <div class="wiz-eras">${ERAS.map(([k, n, d]) => `<button type="button" class="wopt ${k === tmpEra ? "on" : ""}" data-we="${k}"><b>${escHtml(L(n))}</b><small>${escHtml(L(d))}</small></button>`).join("")}</div>
      <button type="button" class="wiz-go" id="wizGoBtn">▶ ${escHtml(L("开机进入播放器舞台"))}</button>
      <div class="tmdb-mini"><a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" class="tmdb-pill">TMDB</a><span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></div>`;
    $("wizLangBtn").onclick = () => { uiLang = uiLang === "cn" ? "tw" : "cn"; ls("so_lang", uiLang); drawWiz(); renderNav(); };
    $("wizCard").querySelectorAll("[data-wp]").forEach(b => b.onclick = () => { tmpPlayer = b.dataset.wp; playFoley("switch"); drawWiz(); });
    $("wizCard").querySelectorAll("[data-wc]").forEach(b => b.onclick = () => { tmpCat = b.dataset.wc; tmpGenre = "all"; playFoley("switch"); ensureCatalogLoaded(tmpCat); drawWiz(); });
    $("wizCard").querySelectorAll("[data-wg]").forEach(b => b.onclick = () => { tmpGenre = b.dataset.wg; playFoley("switch"); drawWiz(); });
    $("wizCard").querySelectorAll("[data-we]").forEach(b => b.onclick = () => { tmpEra = b.dataset.we; playFoley("switch"); drawWiz(); });
    $("wizGoBtn").onclick = async () => {
      playFoley("confirm"); initTurnstile(); $("wizGoBtn").disabled = true;
      await ensureCatalogLoaded(tmpCat);
      playerPref = tmpPlayer; curCat = tmpCat; fGenre = tmpGenre; fEra = tmpEra;
      ls("so_player", playerPref); ls("so_cat", curCat); ls("so_genre", fGenre); ls("so_era", fEra);
      S = battleMode && FRIEND_BATTLE ? { round: 0, picks: {} } : loadState();
      if (battleMode && FRIEND_BATTLE) persist();
      ROUNDS = buildRounds(); if (S.round < 0) S.round = 0;
      sel = null; revealedMax = -1; view = S.round >= ROUNDS.length ? "result" : "play";
      ov.classList.add("exiting");
      setTimeout(() => {
        if (rail) rail.hidden = false;
        if (showRailHint) showRailHint(3500);
        ov.hidden = true; ov.classList.remove("exiting");
        $("stage").classList.remove("entering");
        render(true);
      }, 420);
    };
  }
  _drawWizRef = drawWiz; drawWiz();
}

function copyText(t) {
  navigator.clipboard?.writeText(t).then(() => toast(L("已复制"))).catch(() => {
    const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); toast(L("已复制"));
  });
}

/* Global bindings */
$("saveBtn").onclick = doSave;
$("fastBtn").onclick = () => {
  revealedAll = true;
  seqActive = false;
  if (seqSkipTimer) { clearTimeout(seqSkipTimer); seqSkipTimer = null; }
  seqBannerMsg = `👁 ${L("已揭晓本年全部曲目，可自由点击试听")}`;
  syncHardwareVisuals();
};
$("newBtn").onclick = () => { if (confirm(L("清空当前进度重新开始？"))) { pausedAfterVote = false; stopAudio(false); yearRandomCache.clear(); S = { round: 0, picks: {} }; persist(); ROUNDS = buildRounds(); sel = null; revealedMax = -1; view = "play"; render(true); } };
$("shareBtn").onclick = () => copyText(`【${L("只能留一个")}】\n` + pickList().map(p => `${p.y} 《${itemTitle(p.s)}》`).join("\n"));
$("posterBtn").onclick = () => exportSharePoster(null);
$("champPosterBtn").onclick = () => exportSharePoster(dmChampion);
$("againBtn").onclick = () => { pausedAfterVote = false; stopAudio(false); yearRandomCache.clear(); S = { round: 0, picks: {} }; persist(); ROUNDS = buildRounds(); sel = null; revealedMax = -1; view = "play"; render(true); };
$("dmBtn").onclick = () => { pausedAfterVote = false; stopAudio(false); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("dmNavBtn").onclick = () => { const list = pickList(); if (list.length < 2) { toast(L("请至少留下 2 年作品再开启决斗")); return; } pausedAfterVote = false; stopAudio(false); pool = list; dmTotal = pool.length; view = "dm"; render(false); };
$("dmAgainBtn").onclick = () => { stopAudio(false); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("backBtn").onclick = () => { stopAudio(false); view = S.round < ROUNDS.length ? "play" : "result"; render(false); };
$("homeBtn").onclick = () => openWizard(false);
$("rankBtn").onclick = () => openRankings("save");
$("langBtn").onclick = () => { uiLang = uiLang === "cn" ? "tw" : "cn"; ls("so_lang", uiLang); render(false); if (!$("wizardOverlay").hidden && _drawWizRef) _drawWizRef(); };
$("muteBtn").onclick = () => { muted = !muted; au.muted = muted; ls("so_mute", muted ? "1" : "0"); if (muted) stopAudio(false); renderNav(); syncSeqBar(); };
$("mclose").onclick = closeModal; $("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };

const sideRail = $("sideRail"), railToggle = $("railToggle");
if (sideRail && railToggle) {
  let railTimer = null;
  const clearT = () => { if (railTimer) { clearTimeout(railTimer); railTimer = null; } };
  const closeRail = () => { clearT(); sideRail.classList.remove("open"); railToggle.textContent = "›"; railToggle.setAttribute("aria-expanded", "false"); };
  const openRail = (ms = 0) => { clearT(); sideRail.classList.add("open"); railToggle.textContent = "‹"; railToggle.setAttribute("aria-expanded", "true"); if (ms > 0) railTimer = setTimeout(closeRail, ms); };
  showRailHint = (ms = 3500) => { if (!sideRail.hidden) openRail(ms); };
  railToggle.onclick = e => { e.stopPropagation(); if (sideRail.classList.contains("open")) closeRail(); else openRail(0); };
  sideRail.addEventListener("mouseenter", () => { clearT(); railToggle.textContent = "‹"; });
  sideRail.addEventListener("mouseleave", () => { if (sideRail.classList.contains("open")) railTimer = setTimeout(closeRail, 2000); else railToggle.textContent = "›"; });
  document.addEventListener("click", e => { if (sideRail.classList.contains("open") && !sideRail.contains(e.target)) closeRail(); });
  ["homeBtn", "rankBtn", "dmNavBtn"].forEach(id => { const el = $(id); if (el) el.addEventListener("click", closeRail); });
  ["langBtn", "muteBtn"].forEach(id => { const el = $(id); if (el) el.addEventListener("click", () => { if (sideRail.classList.contains("open")) openRail(3000); }); });
}

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeModal(); return; }
  if (!$("wizardOverlay").hidden || !$("modal").hidden || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
  const r = ROUNDS[S.round];
  if (view === "play" && r) {
    if (e.key >= "1" && e.key <= "9") selectTrack(Number(e.key) - 1, true, autoSeq);
    else if (e.key === "0") selectTrack(9, true, autoSeq);
    else if (e.key === "Enter" && !$("saveBtn").disabled) $("saveBtn").click();
    else if (e.key === " " && curCat === "music") { e.preventDefault(); togglePlayPause(); }
    else if (e.key === "ArrowLeft" && S.round > 0) { pausedAfterVote = false; stopAudio(false); S.round--; persist(); sel = null; revealedMax = -1; render(true); }
    else if (e.key === "ArrowRight" && S.round + 1 < ROUNDS.length) { pausedAfterVote = false; stopAudio(false); S.round++; persist(); sel = null; revealedMax = -1; render(true); }
  } else if (view === "dm") {
    const cards = [...$("dmGrid").children];
    if (e.key === "1" || e.key === "ArrowLeft") cards[0]?.click();
    else if (e.key === "2" || e.key === "ArrowRight") cards[1]?.click();
  }
});

(async () => {
  try {
    const cfgRes = await fetch("./data/config.json", { cache: "no-cache" });
    if (cfgRes.ok) { CONFIG = await cfgRes.json(); buildRegionsList(); }
  } catch {}
  FRIEND_BATTLE = parseBattleParam();
  const initialCat = FRIEND_BATTLE ? FRIEND_BATTLE.cat : curCat;
  if (FRIEND_BATTLE) { curCat = FRIEND_BATTLE.cat; fEra = FRIEND_BATTLE.era; fGenre = "all"; }
  S = loadState();
  renderNav();
  openWizard(!!FRIEND_BATTLE);
  initTurnstile();
  ensureCatalogLoaded(initialCat).then(() => { if (FRIEND_BATTLE && !$("wizardOverlay").hidden && _drawWizRef) _drawWizRef(); });
  (async () => { try { const tr = await fetch(`./data/trivia.json${dataQuerySuffix()}`); if (tr.ok) TRIVIA = await tr.json(); } catch {} })();
})();
