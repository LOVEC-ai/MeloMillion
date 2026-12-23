const SUPABASE_URL = "https://jkxfhyirscneiddbbkvc.supabase.co".trim();
const SUPABASE_ANON_KEY = "sb_publishable_h0cFGsEE1YdYMdKwTx4U6g_qXHPF2Zg".trim();
const TURNSTILE_SITE_KEY = "0x4AAAAAAGq7C9fDvOd0wjYI".trim();

const CATS = [
  { id: "music", sc: "中文歌", tc: "中文歌", icon: "🎵", desc: "盲盒逐首试听揭晓", mark: "音", emojis: ["🎤","🎧","🎸","🎹","🎷","🥁","🎻","📻","💿","🎶"] },
  { id: "movie", sc: "华语电影", tc: "華語電影", icon: "🎬", desc: "中港澳台院线经典", mark: "影", emojis: ["🎬","🎞️","📽️","🍿","🎭","🏮","🗡️","🌃","🎥","🌟"] },
  { id: "tv", sc: "华语影视", tc: "華語影視", icon: "📺", desc: "神剧与高分剧集", mark: "剧", emojis: ["📺","🎭","🏯","🔍","💞","📜","✨","🎙️","🏙️","🎬"] },
  { id: "animation", sc: "华语动画", tc: "華語動畫", icon: "🎨", desc: "国漫与港台卡通", mark: "漫", emojis: ["🎨","🐉","🦊","✨","🚀","🐼","🏮","⚡","🖌️","🌟"] }
];

const THEMES = {
  a: { label:"留声档案", short:"留声", en:"VINYL ARCHIVE", dot:"#d9482b", tag:"四十七载华语声影 · 十选其一，入柜封存", hint:"点左上角试听或看预告，点封面选中后点击底部「留下这一年」。", confirm:"留下这一年", result:"你的年度档案", champ:"🏆", vs:"针锋相对 · 点谁谁留" },
  b: { label:"霓虹夜赛", short:"霓虹", en:"NEON ARENA", dot:"#25e8ff", tag:"1980–2026 华语经典生存淘汰赛 · 强者留名", hint:"试听、锁定、晋级——选出这一年的唯一幸存者。", confirm:"锁定独苗", result:"幸存者名单", champ:"👑", vs:"VS · 点击你想留下的那一个" },
  c: { label:"水墨年鉴", short:"水墨", en:"INK ALMANAC", dot:"#bf2c26", tag:"岁序更替，十选留一 · 钤印为定，以作年鉴", hint:"一年十选，择一而留。点选册页，下方钤印为定。", confirm:"钤印 · 留", result:"你的岁选长卷", champ:"🏮", vs:"对 · 二者择一，落子无悔" }
};

const REGIONS = [["all","全部"],["CN","大陆"],["HK","香港"],["TW","台湾"],["MO","澳门"],["SG","新加坡"],["MY","马来西亚"]];
const GENRES_BY_CAT = {
  music: [["all","全部"],["mandopop","国语"],["cantopop","粤语"],["hokkien","闽南/方言"],["rock_folk","摇滚/民谣"]],
  movie: [["all","全部"],["drama","剧情"],["comedy","喜剧"],["action","动作/武侠"],["romance","爱情"],["scifi","科幻/奇幻"]],
  tv: [["all","全部"],["costume","古装/武侠"],["modern","都市/偶像"],["crime","悬疑/罪案"],["family","家庭/喜剧"]],
  animation: [["all","全部"],["ani_movie","动画电影"],["ani_series","动画剧集"]]
};
const ERAS = [
  ["all", "全47年 (1980–2026)", "完整编年史朝圣", 1980, 2026],
  ["8090", "80·90怀旧 (1980–1999)", "港台黄金期与摇滚初啼", 1980, 1999],
  ["0015", "千禧黄金 (2000–2015)", "华语乐坛神仙打架", 2000, 2015],
  ["1626", "近十年热榜 (2016–2026)", "爆款热歌大片与国漫", 2016, 2026]
];
const BRAND = ["只","能","留","一"];

const $ = id => document.getElementById(id);
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } }
function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, m => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[m]));
}

let voterId = ls("so_voter");
if (!voterId || voterId.length < 8) {
  voterId = (crypto.randomUUID ? crypto.randomUUID() : "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36));
  ls("so_voter", voterId);
}

let design = ls("so_design") || "a"; if (!THEMES[design]) design = "a";
let uiLang = ls("so_lang") || "cn", conv = null, convToCn = null;
let muted = ls("so_mute") === "1";
let curCat = ls("so_cat") || "music"; if (!CATS.some(c => c.id === curCat)) curCat = "music";
let fGenre = ls("so_genre") || "all";
let fEra = ls("so_era") || "all"; if (!ERAS.some(e => e[0] === fEra)) fEra = "all";

let CATALOGS = Object.create(null), ITEMS_BY_ID = Object.create(null), TRIVIA = Object.create(null);
let ROUNDS = [], S = null, sel = null, revealed = 0, timers = [], pausedAfterVote = false, view = "play", pool = [], saving = false, dmLock = false;
let seqActive = false, seqIdx = 0, seqSkipTimer = null, playToken = 0, dmVoted = null;
let votesMap = Object.create(null), rankCache = Object.create(null), dmChampion = null, curRankTab = "save", dmTotal = 0;
let au = new Audio(), playingEl = null, _sb = null;
au.muted = muted;

/* 每年超过 10 首时，每次访问/重置随机抽 10 首（单局会话内稳定） */
const yearRandomCache = new Map();
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pickUpToTen(items, cacheKey, locked = []) {
  if (items.length <= 10) return items;
  if (yearRandomCache.has(cacheKey)) {
    const ids = yearRandomCache.get(cacheKey);
    const hit = items.filter(it => ids.has(it.id));
    if (hit.length === 10) return hit;
  }
  const keep = items.filter(it => locked.includes(it.id));
  const rest = shuffleArray(items.filter(it => !locked.includes(it.id))).slice(0, 10 - keep.length);
  const picked = shuffleArray([...keep, ...rest]);
  yearRandomCache.set(cacheKey, new Set(picked.map(it => it.id)));
  return picked;
}

/* Cloudflare Turnstile 隐形发牌器 */
let _tsWidgetId = null, _tsToken = "", _tsWaiters = [];
function initTurnstile() {
  if (!TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY.includes("在这里填入") || !window.turnstile || _tsWidgetId !== null) return;
  try {
    _tsWidgetId = window.turnstile.render("#cfTurnstile", {
      sitekey: TURNSTILE_SITE_KEY,
      appearance: "interaction-only",
      callback: (tok) => {
        _tsToken = tok;
        while (_tsWaiters.length) _tsWaiters.shift()(tok);
      },
      "expired-callback": () => {
        _tsToken = "";
        try { window.turnstile.reset(_tsWidgetId); } catch {}
      },
      "error-callback": () => {
        _tsToken = "";
        while (_tsWaiters.length) _tsWaiters.shift()("");
      }
    });
  } catch {}
}

function consumeTurnstileToken() {
  return new Promise((resolve) => {
    if (!TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY.includes("在这里填入")) { resolve(""); return; }
    initTurnstile();
    if (_tsToken) {
      const tok = _tsToken; _tsToken = "";
      try { window.turnstile.reset(_tsWidgetId); } catch {}
      resolve(tok);
      return;
    }
    const timer = setTimeout(() => resolve(""), 7000);
    _tsWaiters.push((tok) => {
      clearTimeout(timer);
      if (tok) {
        _tsToken = "";
        try { window.turnstile.reset(_tsWidgetId); } catch {}
      }
      resolve(tok);
    });
  });
}

function parseBattleParam() {
  try {
    const raw = new URLSearchParams(location.search).get("b");
    if (!raw || raw.length > 2048) return null;
    const parts = raw.split(".");
    const cat = parts[0];
    const era = ERAS.some(e => e[0] === parts[1]) ? parts[1] : "all";
    const pairsStr = parts.length >= 5 ? parts[4] : parts[3];
    if (!cat || !pairsStr || !CATS.some(c => c.id === cat)) return null;

    const prefixMap = { movie: "f", tv: "t", animation: "a", music: "m" };
    const expectedPrefix = prefixMap[cat];
    const picks = Object.create(null);

    pairsStr.split(",").slice(0, 60).forEach(seg => {
      const [y, id] = seg.split(":");
      if (
        y &&
        id &&
        /^\d{4}$/.test(y) &&
        new RegExp(`^${expectedPrefix}${y}_\\d+$`).test(id)
      ) {
        picks[y] = id;
      }
    });
    return Object.keys(picks).length ? { cat, era, picks } : null;
  } catch {
    return null;
  }
}
let FRIEND_BATTLE = parseBattleParam();

function buildBattleUrl() {
  const list = pickList();
  const pairs = list.map(p => `${p.y}:${p.s.id}`).join(",");
  const base = location.origin + location.pathname;
  return `${base}?b=${encodeURIComponent(`${curCat}.${fEra}.10.0.${pairs}`)}`;
}

const TC_NAME_FIXES = [
  ["餘安安", "余安安"], ["餘文樂", "余文樂"], ["餘少群", "余少群"],
  ["餘慕蓮", "余慕蓮"], ["餘家倫", "余家倫"], ["餘天", "余天"],
  ["瀋海蓉", "沈海蓉"], ["瀋騰", "沈騰"], ["瀋殿霞", "沈殿霞"], ["瀋傲君", "沈傲君"]
];
function fixTcNames(str) {
  let out = str;
  for (const [w, r] of TC_NAME_FIXES) {
    if (out.includes(w)) out = out.replaceAll(w, r);
  }
  return out;
}
function L(s) {
  if (!s) return "";
  if (uiLang !== "tw" || !window.OpenCC) return s;
  try { conv = conv || OpenCC.Converter({ from: "cn", to: "tw" }); return fixTcNames(conv(s)); } catch { return s; }
}
function toCn(s) {
  if (!s) return "";
  if (!window.OpenCC) return s;
  try { convToCn = convToCn || OpenCC.Converter({ from: "t", to: "cn" }); return convToCn(s); } catch { return s; }
}
function isBadTc(sc, tc) {
  if (!tc) return true;
  if (/[\u3040-\u30ff]/.test(tc)) return true;
  if (/[\u4e00-\u9fa5]/.test(sc) && /^[A-Za-z0-9\s:,'".!?&-]+$/.test(tc)) return true;
  return false;
}
function itemTitle(it) {
  if (!it) return "";
  const sc = (it.sc || "").trim();
  const tc = (it.tc || "").trim();
  if (uiLang === "tw") {
    if (tc && !isBadTc(sc, tc) && (!sc || toCn(tc) !== toCn(sc))) return tc;
    return L(sc || tc);
  }
  return sc || toCn(tc);
}
function itemCreator(it) {
  if (!it) return "";
  const raw = (it.creator || "").trim();
  const rawTc = (it.creatorTc || "").trim();
  if (!raw && !rawTc) return "";
  if (uiLang === "tw") {
    if (rawTc && !isBadTc(raw, rawTc) && (!raw || toCn(rawTc) !== toCn(raw))) return rawTc;
    const parts = raw.split(/\s*\/\s*/);
    if (parts.length === 2 && toCn(parts[0]) === toCn(parts[1])) return L(parts[0]);
    return L(raw || rawTc);
  }
  const parts = raw.split(/\s*\/\s*/);
  if (parts.length === 2 && toCn(parts[0]) === toCn(parts[1])) return toCn(parts[0]);
  return raw ? toCn(raw) : toCn(rawTc);
}

function brandHTML() { return BRAND.map((c, i) => `<span class="${i === 1 || i === 3 ? "hl" : ""}">${L(c)}</span>`).join("") + `<span class="hl">${L("个")}</span>`; }
function cnYear(y) {
  const map = uiLang === "tw" ? "〇壹貳參肆伍陸柒捌玖" : "〇壹贰叁肆伍陆柒捌玖";
  return /^\d{4}$/.test(y) ? y.replace(/\d/g, d => map[d]) : L("经典");
}
function hash(s) { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); }
function openModal(h) { $("mbody").innerHTML = h; $("modal").hidden = false; }
function closeModal() { if (playingEl && $("mbody").contains(playingEl)) stopAudio(); $("modal").hidden = true; $("mbody").innerHTML = ""; }

let _actx = null;
function playSfx(kind) {
  if (muted) return;
  if (kind === "pick" && !au.paused) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_actx) _actx = new AC();
    if (_actx.state === "suspended") _actx.resume();
    const t = _actx.currentTime;
    const tone = (freq, dur, type = "sine", vol = 0.08, delay = 0, endFreq = null) => {
      const o = _actx.createOscillator(), g = _actx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t + delay);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + delay + dur);
      g.gain.setValueAtTime(0.001, t + delay);
      g.gain.linearRampToValueAtTime(vol, t + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g); g.connect(_actx.destination);
      o.start(t + delay); o.stop(t + delay + dur + 0.02);
    };
    if (design === "a") {
      if (kind === "pick") tone(320, 0.06, "triangle", 0.06, 0, 180);
      else if (kind === "confirm") { tone(196, 0.14, "sine", 0.09, 0, 130); tone(523.25, 0.22, "triangle", 0.05, 0.04); }
      else if (kind === "win") [392, 493.88, 587.33, 783.99].forEach((f, idx) => tone(f, 0.35, "triangle", 0.06, idx * 0.07));
    } else if (design === "b") {
      if (kind === "pick") tone(580, 0.07, "sine", 0.06, 0, 880);
      else if (kind === "confirm") { tone(523.25, 0.09, "square", 0.035, 0); tone(783.99, 0.14, "triangle", 0.06, 0.06); }
      else if (kind === "win") [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => tone(f, 0.28, "triangle", 0.06, idx * 0.06));
    } else {
      if (kind === "pick") tone(440, 0.05, "sine", 0.05, 0, 330);
      else if (kind === "confirm") { tone(165, 0.16, "triangle", 0.11, 0, 85); tone(659.25, 0.18, "sine", 0.04, 0.03); }
      else if (kind === "win") [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, idx) => tone(f, 0.36, "sine", 0.06, idx * 0.065));
    }
  } catch {}
}

const CATALOG_PROMISES = Object.create(null);
async function ensureCatalogLoaded(cat) {
  if (CATALOGS[cat]) return;
  if (CATALOG_PROMISES[cat]) return CATALOG_PROMISES[cat];
  CATALOG_PROMISES[cat] = (async () => {
    try {
      const r = await fetch(`./data/${cat}.json?v=25`);
      if (r.ok) {
        CATALOGS[cat] = await r.json();
        Object.values(CATALOGS[cat]).flat().forEach(it => { ITEMS_BY_ID[it.id] = it; });
      }
    } catch {}
    finally {
      delete CATALOG_PROMISES[cat];
    }
  })();
  return CATALOG_PROMISES[cat];
}

function sb() {
  try {
    if (!SUPABASE_URL.startsWith("https://") || SUPABASE_ANON_KEY.includes("在这里填入") || !window.supabase) return null;
    return _sb || (_sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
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
  if (!turnstileToken) {
    toast("Verification blocked or timed out. Disable ad-blockers or refresh and retry.");
    return false;
  }
  const { data, error } = await cl.functions.invoke("vote", {
    body: {
      item_id: item.id, category: cat, year: Number(year),
      title: item.sc || item.tc || "", region: item.region, genre: item.genre,
      is_dm: isDm, voter_id: voterId, turnstileToken
    }
  });
  if (error || data?.error) {
    toast("❌ " + (data?.error || error?.message || "Vote verification failed."));
    return false;
  }
  delete rankCache[`${cat}_save`];
  delete rankCache[`${cat}_dm`];
  await fetchYearVotes(cat, year);
  return true;
}

function stateKey() { return `so_v5_${curCat}_${fGenre}_${fEra}` + (FRIEND_BATTLE ? `_b${hash(location.search)}` : ""); }
function loadState() {
  try {
    const s = JSON.parse(ls(stateKey()));
    if (s && typeof s.round === "number" && s.picks) return s;
  } catch {}
  return { round: 0, picks: {} };
}
function persist() { ls(stateKey(), JSON.stringify(S)); }

function buildRounds() {
  const catData = CATALOGS[curCat] || {};
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];
  const minY = eraMeta[3], maxY = eraMeta[4];
  return Object.keys(catData).sort().filter(y => Number(y) >= minY && Number(y) <= maxY).map(y => {
    const filtered = (catData[y] || []).filter(it => fGenre === "all" || it.genre === fGenre);
    const cacheKey = `${curCat}:${fGenre}:${y}`;
    const locked = [S?.picks?.[y], FRIEND_BATTLE?.cat === curCat ? FRIEND_BATTLE.picks[y] : null];
    return {
      y,
      items: pickUpToTen(filtered, cacheKey, locked)
    };
  }).filter(r => r.items.length > 0);
}

function getPickedIndex(r) {
  if (!r || !S?.picks) return null;
  const v = S.picks[r.y];
  if (v == null) return null;
  if (typeof v === "number") return v < r.items.length ? v : null;
  const idx = r.items.findIndex(it => it.id === v);
  return idx >= 0 ? idx : null;
}

function showTriviaFor(it, year) {
  const box = $("triviaBox");
  if (!it) { box.hidden = true; return; }
  box.hidden = false;

  let battleHtml = "";
  if (FRIEND_BATTLE && FRIEND_BATTLE.cat === curCat && FRIEND_BATTLE.picks[year]) {
    const fid = FRIEND_BATTLE.picks[year];
    const fItem = ITEMS_BY_ID[fid];
    if (fItem) {
      const same = fid === it.id;
      battleHtml = `<div style="margin-bottom:8px;padding:8px 12px;border-radius:8px;background:${same ? "rgba(16,185,129,.16)" : "rgba(244,63,94,.16)"};font-weight:700;font-size:13px;">
        ${same ? `🤝 ${escHtml(L("默契！好友在这一年也救下了"))}《${escHtml(itemTitle(fItem))}》` : `💥 ${escHtml(L("分歧！好友在这一年选的是"))}《${escHtml(itemTitle(fItem))}》`}
      </div>`;
    }
  }

  if (TRIVIA[it.id]) {
    box.innerHTML = `${battleHtml}<div class="tb-head">💡 ${escHtml(L("作品冷知识"))} · 《${escHtml(itemTitle(it))}》</div><div>${escHtml(L(TRIVIA[it.id]))}</div>`;
  } else {
    const cr = itemCreator(it);
    box.innerHTML = `${battleHtml}<div class="tb-head">💡 《${escHtml(itemTitle(it))}》(${escHtml(year)})</div><div style="opacity:.8">${cr ? `${escHtml(L("主创/演唱"))}：${escHtml(cr)} · ` : ""}${escHtml(L("经典代表作之一"))}</div>`;
  }
}

function stopAudio(keepSeq = false) {
  playToken++;
  clearTimeout(seqSkipTimer);
  if (!keepSeq) seqActive = false;
  au.pause();
  try { au.currentTime = 0; } catch {}
  if (playingEl) {
    playingEl.classList.remove("playing");
    const b = playingEl.querySelector(".play");
    if (b) b.textContent = "▶";
    playingEl = null;
  }
}

async function resolveAudioUrl(el, it, forceRefresh = false) {
  if (it.previewUrl && !forceRefresh) return it.previewUrl;
  const titleQuery = (it.sc || it.tc || "").trim();
  if (!titleQuery) return "";
  const artist = (it.creator || "").split(/[/|、]/)[0].trim();
  const countries = it.region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];
  for (const country of countries) {
    try {
      const q = encodeURIComponent(artist === "群星" || !artist ? titleQuery : `${titleQuery} ${artist}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=${country}&entity=song&limit=5`);
      if (!res.ok) continue;
      const json = await res.json();
      const norm = s => String(s || "").toLowerCase().replace(/[\s·•:：\-—_()（）《》.,!?'\"，！？、。]+/g, "");
      const qNorms = [it.sc, it.tc].map(norm).filter(Boolean);
      const aNorm = norm(artist);
      const hit = json.results?.find(r => {
        if (!r.previewUrl) return false;
        const tn = norm(r.trackName);
        const an = norm(r.artistName);
        const titleOk = qNorms.some(q => tn === q || (q.length >= 2 && (tn.includes(q) || q.includes(tn))));
        const artistOk = !aNorm || aNorm === "群星" || an.includes(aNorm) || aNorm.includes(an);
        return titleOk && artistOk;
      });
      if (hit) {
        it.previewUrl = hit.previewUrl;
        if (!it.poster && hit.artworkUrl100) {
          it.poster = hit.artworkUrl100.replace("100x100", "600x600");
          const img = el.querySelector(".art"), cov = el.querySelector(".cover"), rart = el.querySelector(".rart");
          if (img && cov) { img.onload = () => { img.classList.add("loaded"); cov.classList.add("hasart"); }; img.src = it.poster; }
          if (rart) { rart.src = it.poster; rart.classList.add("loaded"); }
        }
        return hit.previewUrl;
      }
    } catch {}
  }
  return "";
}

async function playSong(el, it, fromSeq = false) {
  stopAudio(fromSeq);
  const token = playToken;
  if (muted) {
    if (fromSeq) {
      seqActive = false;
      updateSeqBanner(`🔇 ${escHtml(L("当前已静音，请开启左侧栏声音后试听，或点击「快进揭晓」显示全部"))}`, true, false);
    } else {
      toast(L("当前已静音，点左侧栏 🔇 开启声音"));
    }
    return false;
  }
  const btn = el.querySelector(".play");
  if (btn) btn.textContent = "…";
  const hadCachedUrl = Boolean(it.previewUrl);
  let url = await resolveAudioUrl(el, it, false);
  if (token !== playToken) { if (btn) btn.textContent = "▶"; return false; }
  if (!url) {
    if (btn) btn.textContent = "▶";
    if (!fromSeq) toast(L("未找到官方试听"));
    return false;
  }
  if (fromSeq && !seqActive) {
    if (btn) btn.textContent = "▶";
    return false;
  }
  au.src = url;
  try {
    await au.play();
    el.classList.add("playing");
    if (btn) btn.textContent = "⏸";
    playingEl = el;
    return true;
  } catch (err) {
    if (token !== playToken) { if (btn) btn.textContent = "▶"; return false; }
    if (hadCachedUrl && err?.name !== "NotAllowedError") {
      url = await resolveAudioUrl(el, it, true);
      if (token !== playToken) return false;
      if (url) {
        au.src = url;
        try {
          await au.play();
          el.classList.add("playing");
          if (btn) btn.textContent = "⏸";
          playingEl = el;
          return true;
        } catch {}
      }
    }
    if (btn) btn.textContent = "▶";
    if (fromSeq) {
      seqActive = false;
      updateSeqBanner(`▶ ${escHtml(L("浏览器拦截了自动播放，请点击卡片左上角 ▶ 试听，或点「快进揭晓」"))}`, true, false);
    } else {
      toast(L("播放失败"));
    }
    return false;
  }
}

function updateSeqBanner(html, show = true, showControls = false) {
  const b = $("seqBanner");
  b.hidden = !show;
  if (!show) return;
  b.innerHTML = `
    <div class="seq-top">
      <div class="seq-left"><span class="seq-dot"></span><span>${html}</span></div>
      ${showControls ? `
        <div class="seq-right">
          <span class="seq-time" id="seqTime">0:00 / 0:30</span>
          <button class="seq-next" id="seqNextBtn">⏭ ${escHtml(L("下一首"))}</button>
        </div>` : ""}
    </div>
    ${showControls ? `<div class="seq-prog"><div class="seq-fill" id="seqFill"></div></div>` : ""}
  `;
  const nb = $("seqNextBtn");
  if (nb) nb.onclick = () => {
    const nextIdx = seqIdx + 1;
    seqActive = true;
    stopAudio(true);
    runMusicSequenceStep(nextIdx);
  };
}

au.ontimeupdate = () => {
  const fill = $("seqFill"), tm = $("seqTime");
  if (!fill || !tm || !au.duration) return;
  const pct = Math.min(100, Math.round((au.currentTime / au.duration) * 100));
  fill.style.width = pct + "%";
  const fmt = s => `0:${String(Math.floor(s)).padStart(2, "0")}`;
  tm.textContent = `${fmt(au.currentTime)} / ${fmt(au.duration)}`;
};

async function runMusicSequenceStep(idx) {
  const r = ROUNDS[S.round];
  if (!seqActive || !r || curCat !== "music" || view !== "play") return;
  if (idx >= r.items.length) {
    seqActive = false;
    updateSeqBanner(`✅ ${escHtml(L("本年全部"))} ${r.items.length} ${escHtml(L("首歌已揭晓完毕，请选中你最想留下的一首！"))}`, true, false);
    upd();
    return;
  }

  seqIdx = idx;
  const g = $("grid");
  const card = g.children[idx];
  const it = r.items[idx];
  if (!card) return;

  card.hidden = false;
  requestAnimationFrame(() => card.classList.add("show"));
  revealed = Math.max(revealed, idx + 1);
  upd();

  const hasMore = idx + 1 < r.items.length;
  updateSeqBanner(`${escHtml(L("盲盒试听揭晓中"))}：${escHtml(L("第"))} ${idx + 1} / ${r.items.length} ${escHtml(L("首"))} · 《${escHtml(itemTitle(it))}》— ${escHtml(itemCreator(it))}`, true, hasMore);
  const ok = await playSong(card, it, true);
  if (!seqActive || seqIdx !== idx) return;

  if (!ok && !muted) {
    updateSeqBanner(`⏭ 《${escHtml(itemTitle(it))}》${escHtml(L("暂缺试听源，即将揭晓下一首..."))}`, true, false);
    seqSkipTimer = setTimeout(() => runMusicSequenceStep(idx + 1), 1400);
  }
}

au.onended = () => {
  const wasSeq = seqActive;
  const nextIdx = seqIdx + 1;
  stopAudio(wasSeq);
  if (wasSeq && curCat === "music" && view === "play") {
    runMusicSequenceStep(nextIdx);
  }
};

function fastRevealAll() {
  timers.forEach(clearTimeout); timers = [];
  clearTimeout(seqSkipTimer);
  seqActive = false;
  stopAudio();
  const cards = [...$("grid").children];
  cards.forEach(c => { c.hidden = false; c.classList.add("show"); });
  revealed = cards.length;
  if (curCat === "music") {
    updateSeqBanner(`⏩ ${escHtml(L("已快进揭晓全部"))} ${cards.length} ${escHtml(L("首歌曲，并已暂停播放（点击任意歌曲左上角 ▶ 可单独试听）"))}`, true, false);
  }
  upd();
}

function openTrailer(it, year) {
  const title = escHtml(itemTitle(it));
  const qTitle = it.sc || it.tc || "";
  const bili = `https://search.bilibili.com/all?keyword=${encodeURIComponent(qTitle + " 预告片")}`;
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(qTitle + " 预告片 trailer")}`;
  const rawKey = it.trailerKey || it.videoId || it.youtubeId || "";
  const safeKey = /^[A-Za-z0-9_-]{6,20}$/.test(rawKey) ? rawKey : "";
  openModal(`
    <h3>🎬 ${title} (${escHtml(year)})</h3>
    ${safeKey
      ? `<iframe class="tframe" src="https://www.youtube.com/embed/${safeKey}?autoplay=1" allowfullscreen></iframe>`
      : `<div class="note">${escHtml(L("暂未匹配到内置 YouTube 预告片，请点击下方直接搜索观看："))}</div>`}
    <div class="controls" style="margin-bottom:0;">
      <a class="btn main" href="${bili}" target="_blank" rel="noopener noreferrer">📺 ${escHtml(L("B站看预告片"))}</a>
      <a class="btn" href="${yt}" target="_blank" rel="noopener noreferrer">▶ ${escHtml(L("YouTube 搜预告"))}</a>
    </div>
  `);
}

const fx = $("fx"), fctx = fx.getContext("2d"); let parts = [], fxRun = false;
function sizeFx() { const d = Math.min(window.devicePixelRatio || 1, 2); fx.width = innerWidth * d; fx.height = innerHeight * d; fctx.setTransform(d, 0, 0, d, 0, 0); }
addEventListener("resize", sizeFx); sizeFx();
function burst(x, y) {
  if (design !== "b") return;
  const cols = ["#25e8ff","#ff2e97","#b7ff2e","#ffb020","#e8f0ff"];
  for (let i = 0; i < 95; i++) {
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6.5;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, l: 1, s: 2 + Math.random() * 3.5, c: cols[i % 5], r: Math.random() * Math.PI });
  }
  if (!fxRun) { fxRun = true; requestAnimationFrame(fxLoop); }
}
function fxLoop() {
  fctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.l > 0);
  parts.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.vy += .18; p.l -= .016; p.r += .1;
    fctx.save(); fctx.globalAlpha = Math.max(p.l, 0); fctx.translate(p.x, p.y); fctx.rotate(p.r);
    fctx.fillStyle = p.c; fctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 1.6); fctx.restore();
  });
  if (parts.length) requestAnimationFrame(fxLoop); else { fxRun = false; fctx.clearRect(0, 0, innerWidth, innerHeight); }
}

function buildCard(it, i, ctx, year, totalVotes, showVotes) {
  const el = document.createElement("div"); el.className = "card";
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const rawName = it.sc || it.tc || "";
  const h = hash(rawName) % 360;
  const emoji = catMeta.emojis[(i * 3 + hash(rawName)) % catMeta.emojis.length];
  const bg = design === "b" ? ` style="background:linear-gradient(135deg,hsl(${h},45%,20%),hsl(${(h+50)%360},45%,12%))"` : "";
  const isTall = curCat !== "music";
  const regLabel = (REGIONS.find(r => r[0] === it.region) || ["", it.region])[1];
  const vCount = votesMap[`${curCat}_${year}_${it.id}`]?.save_count || 0;
  const pct = totalVotes > 0 ? Math.round((vCount / totalVotes) * 1000) / 10 : 0;

  el.innerHTML = `
    <div class="cover ${isTall ? "tall" : ""}"${bg}>
      <img class="art" alt=""/>
      <div class="disc"></div>
      <span class="glyph">${emoji}</span>
      <div class="wave"><i></i><i></i><i></i><i></i><i></i></div>
      <button class="play" aria-label="媒体">${curCat === "music" ? "▶" : "🎬 " + escHtml(L("预告"))}</button>
      <span class="rtag">${ctx === "dm" ? `${escHtml(year)} · ` : ""}${escHtml(L(regLabel))}</span>
      <span class="seal">${escHtml(L("留"))}</span>
      <span class="lock">LOCK</span>
    </div>
    <div class="meta">
      <b>${escHtml(itemTitle(it))}</b>
      <small>${escHtml(itemCreator(it))}</small>
      ${showVotes ? `<div class="vbar"><div class="vtrack"><div class="vfill" style="width:${pct}%"></div></div><div class="vtxt"><span>${pct}%</span><span>${vCount} ${escHtml(L("票"))}</span></div></div>` : ""}
    </div>`;

  const cover = el.querySelector(".cover"), img = el.querySelector(".art");
  if (it.poster) {
    img.onload = () => { img.classList.add("loaded"); cover.classList.add("hasart"); };
    img.src = it.poster;
  }

  el.querySelector(".play").onclick = e => {
    e.stopPropagation();
    if (curCat === "music") {
      seqActive = false;
      if (playingEl === el) stopAudio(); else playSong(el, it, false);
    } else {
      openTrailer(it, year);
    }
  };

  if (ctx === "round") {
    el.onclick = () => {
      if (saving || !el.classList.contains("show")) return;
      playSfx("pick");
      sel = i;
      [...$("grid").children].forEach((c, j) => c.classList.toggle("sel", j === i));
      const r = ROUNDS[S.round];
      if (getPickedIndex(r) != null) showTriviaFor(it, r.y);
      upd();
    };
  }
  return el;
}

function renderNav() {
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const catName = uiLang === "tw" ? catMeta.tc : catMeta.sc;
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];

  document.body.dataset.design = design;

  const rankBtn = $("rankBtn"), dmNavBtn = $("dmNavBtn"), langBtn = $("langBtn"), muteBtn = $("muteBtn");
  if (rankBtn) { rankBtn.textContent = "🏆"; rankBtn.title = L("榜单"); rankBtn.setAttribute("aria-label", L("榜单")); }
  if (dmNavBtn) { dmNavBtn.textContent = "⚔️"; dmNavBtn.title = L("决斗"); dmNavBtn.setAttribute("aria-label", L("决斗")); }
  if (langBtn) { langBtn.textContent = uiLang === "tw" ? "简" : "繁"; langBtn.title = uiLang === "tw" ? "切换简体" : "切換繁體"; }
  if (muteBtn) { muteBtn.textContent = muted ? "🔇" : "🔊"; muteBtn.title = muted ? L("开启声音") : L("静音"); }

  document.title = L("只能留一个") + " · " + catName + ` ${eraMeta[3]}–${eraMeta[4]}`;
  document.documentElement.lang = uiLang === "tw" ? "zh-Hant" : "zh-CN";
}

function upd() {
  const r = ROUNDS[S.round], T = THEMES[design];
  const pickedIdx = getPickedIndex(r);
  if (pausedAfterVote) {
    $("saveBtn").disabled = false;
    $("saveBtn").textContent = (sel != null && sel !== pickedIdx)
      ? ("🔄 " + L("改选这一部"))
      : (S.round + 1 >= ROUNDS.length ? ("🏆 " + L("查看全部结果")) : ("➡️ " + L("继续下一年")));
    return;
  }
  $("saveBtn").textContent = (design === "c" ? "🔏 " : "💾 ") + L(T.confirm);
  $("saveBtn").disabled = !(r && sel != null && !saving);
}

let playRenderToken = 0;
async function renderPlay(instant) {
  const myToken = ++playRenderToken;
  timers.forEach(clearTimeout); timers = [];
  clearTimeout(seqSkipTimer);
  const keepSel = sel; sel = null; revealed = 0;
  const r = ROUNDS[S.round];
  $("triviaBox").hidden = true;
  $("seqBanner").hidden = true;
  if (!r) { $("grid").innerHTML = `<div class="note">${escHtml(L("当前设定下暂无作品，请刷新页面重新选择玩法。"))}</div>`; return; }

  await fetchYearVotes(curCat, r.y);
  if (myToken !== playRenderToken || view !== "play") return;
  const pickedIdx = getPickedIndex(r);
  const showVotes = pickedIdx != null;
  const totalVotes = r.items.reduce((s, it) => s + (votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0), 0);

  $("yvert").textContent = cnYear(r.y);
  $("year").textContent = r.y;

  const g = $("grid"); g.innerHTML = "";
  const wizardOpen = !$("wizardOverlay").hidden;
  const isSeqMusic = curCat === "music" && !showVotes && !instant && !wizardOpen && $("modal").hidden;

  r.items.forEach((it, i) => {
    const el = buildCard(it, i, "round", r.y, totalVotes, showVotes);
    if (isSeqMusic) el.hidden = true;
    g.appendChild(el);
    if (!isSeqMusic) {
      if (instant) { el.classList.add("show"); revealed++; }
      else timers.push(setTimeout(() => { el.classList.add("show"); revealed++; upd(); }, 55 * (i + 1)));
    }
  });

  if (keepSel != null && keepSel < r.items.length) sel = keepSel;
  else if (pickedIdx != null && pickedIdx < r.items.length) sel = pickedIdx;
  if (sel != null && !isSeqMusic) [...g.children].forEach((c, j) => c.classList.toggle("sel", j === sel));
  if (showVotes && sel != null && r.items[sel]) showTriviaFor(r.items[sel], r.y);

  $("fastBtn").textContent = L("⏩ 快进揭晓");
  $("newBtn").textContent = L("🔄 重置");

  upd();

  if (isSeqMusic) {
    seqActive = true;
    runMusicSequenceStep(0);
  }
}

function computeDecadeTitle(list) {
  const regCount = { HK: 0, TW: 0, CN: 0, MO: 0 };
  const genCount = {};
  list.forEach(p => {
    regCount[p.s.region] = (regCount[p.s.region] || 0) + 1;
    genCount[p.s.genre] = (genCount[p.s.genre] || 0) + 1;
  });
  const n = list.length || 1;
  let mainTitle = "中港澳台全能品鉴家";
  if (regCount.HK / n >= 0.55) mainTitle = "港风黄金一代";
  else if (regCount.TW / n >= 0.55) mainTitle = "宝岛文艺浪漫派";
  else if (regCount.CN / n >= 0.55) mainTitle = "内地时代见证者";
  const topG = Object.entries(genCount).sort((a, b) => b[1] - a[1])[0]?.[0];
  const gName = (GENRES_BY_CAT[curCat] || []).find(g => g[0] === topG)?.[1] || "";
  return gName && topG !== "all" ? `${mainTitle} · ${gName}控` : mainTitle;
}

function openHalftimeModal(decadeStart, decadeEnd, decadePicks) {
  const titleTag = computeDecadeTitle(decadePicks);
  const rowsHtml = decadePicks.map(p => `
    <div class="pickrow" data-hy="${escHtml(p.y)}" style="cursor:pointer;">
      <div class="y">${escHtml(p.y)}</div>
      ${p.s.poster ? `<img class="rart loaded" src="${escHtml(p.s.poster)}" alt=""/>` : ""}
      <div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div>
      <span class="play" style="font-size:12px;opacity:.7;">${curCat === "music" ? "▶" : "🎬"}</span>
    </div>
  `).join("");

  openModal(`
    <h3>☕ ${escHtml(L("中场休息"))} · ${decadeStart}–${decadeEnd} ${escHtml(L("十年结算"))}</h3>
    <div style="margin:6px 0 12px;padding:10px 14px;border-radius:10px;border:1px solid var(--acc);background:rgba(245,158,11,.1);">
      <div style="font-size:12px;opacity:.75;">${escHtml(L("本十年你的品味称号"))}</div>
      <div style="font-size:18px;font-weight:900;color:var(--acc);margin-top:2px;">🏅 ${escHtml(L(titleTag))}</div>
    </div>
    <div style="max-height:42vh;overflow:auto;">${rowsHtml}</div>
    <div class="controls" style="justify-content:space-between;margin-bottom:0;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn" id="htDmBtn" ${decadePicks.length < 2 ? "disabled" : ""}>⚔️ ${escHtml(L("先打一局十年小死斗"))}</button>
        <button class="btn" id="htCopyBtn">📋 ${escHtml(L("复制这十年"))}</button>
      </div>
      <button class="btn main" id="htNextBtn">${escHtml(L("继续下一十年"))} ➡️</button>
    </div>
  `);

  for (const row of $("mbody").querySelectorAll("[data-hy]")) {
    const p = decadePicks.find(x => x.y === row.dataset.hy);
    if (!p) continue;
    row.onclick = () => {
      if (curCat === "music") { if (playingEl === row) stopAudio(); else playSong(row, p.s, false); }
      else openTrailer(p.s, p.y);
    };
  }
  $("htNextBtn").onclick = () => { stopAudio(); closeModal(); if (curCat === "music" && view === "play") render(false); };
  $("htCopyBtn").onclick = () => copyText(`【${L("只能留一个")} · ${decadeStart}–${decadeEnd}】\n🏅 ${L(titleTag)}\n` + decadePicks.map(p => `${p.y} 《${itemTitle(p.s)}》`).join("\n"));
  $("htDmBtn").onclick = () => {
    if (decadePicks.length < 2) return;
    stopAudio(); closeModal();
    pool = [...decadePicks]; dmTotal = pool.length;
    view = "dm"; render(false);
  };
}

function advanceRound() {
  const finishedYear = Number(ROUNDS[S.round]?.y);
  pausedAfterVote = false;
  S.round++;
  persist();
  stopAudio(); sel = null;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);

  if (view === "play" && [1989, 1999, 2009, 2019].includes(finishedYear)) {
    const dStart = finishedYear - 9;
    const decadePicks = pickList().filter(p => Number(p.y) >= dStart && Number(p.y) <= finishedYear);
    if (decadePicks.length >= 1) {
      openHalftimeModal(dStart, finishedYear, decadePicks);
    }
  }
}

async function doSave() {
  const r = ROUNDS[S.round];
  if (!r) return;
  const oldIdx = getPickedIndex(r);
  if (pausedAfterVote && sel === oldIdx) {
    advanceRound();
    return;
  }
  if (saving || sel == null) return;
  const chosen = sel, item = r.items[chosen];
  saving = true; stopAudio(); upd();
  const cards = [...$("grid").children];
  cards.forEach(c => { c.hidden = false; c.classList.add("show"); });
  cards[chosen].classList.add("saved");
  playSfx("confirm");
  if (design === "b") { const rc = $("saveBtn").getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top); }

  const voteOk = await sendVote(curCat, r.y, item, false);
  S.picks[r.y] = item.id;
  persist();
  saving = false;
  pausedAfterVote = true;
  if (voteOk) {
    toast(L("已留下") + "《" + itemTitle(item) + "》· " + L("点击「继续下一年」进入下一轮"));
  }
  await renderPlay(true);
}

function pickList() {
  return ROUNDS.map(r => {
    const idx = getPickedIndex(r);
    return idx != null ? { y: r.y, s: r.items[idx] } : null;
  }).filter(Boolean);
}

async function computeTasteStats(list) {
  const reg = { HK: 0, TW: 0, CN: 0, MO: 0 };
  list.forEach(p => { reg[p.s.region] = (reg[p.s.region] || 0) + 1; });
  const n = list.length || 1;
  const regPct = {
    HK: Math.round((reg.HK / n) * 100),
    TW: Math.round((reg.TW / n) * 100),
    CN: Math.round((reg.CN / n) * 100),
    MO: Math.round((reg.MO / n) * 100)
  };
  let syncPct = null;
  const cl = sb();
  if (cl && list.length) {
    try {
      const years = list.map(p => Number(p.y));
      const { data } = await cl.from("work_votes").select("year, item_id, save_count").eq("category", curCat).in("year", years);
      if (data && data.length) {
        const byYear = {};
        data.forEach(d => { (byYear[d.year] = byYear[d.year] || []).push(d); });
        let scoreSum = 0, counted = 0;
        list.forEach(p => {
          const arr = byYear[Number(p.y)] || [];
          const maxV = Math.max(0, ...arr.map(x => x.save_count));
          if (maxV > 0) {
            const mine = arr.find(x => x.item_id === p.s.id)?.save_count || 0;
            scoreSum += mine / maxV;
            counted++;
          }
        });
        if (counted > 0) syncPct = Math.round((scoreSum / counted) * 100);
      }
    } catch {}
  }
  let syncLabel = "暂无足够全网数据";
  if (syncPct != null) {
    if (syncPct >= 80) syncLabel = "全民公约数 · 时代风向标";
    else if (syncPct >= 50) syncLabel = "雅俗共赏 · 有主见的经典派";
    else syncLabel = "遗珠猎人 · 独行侠品味";
  }
  return { regPct, syncPct, syncLabel, title: computeDecadeTitle(list) };
}

async function renderResult() {
  const T = THEMES[design], list = pickList();
  $("rTitle").textContent = L(T.result);
  $("rNote").textContent = L("已留") + " " + list.length + " / " + ROUNDS.length + " " + L("年") + (curCat === "music" ? " · " + L("点行可试听") : " · " + L("点行可看预告"));
  $("picks").innerHTML = "";

  if (list.length) {
    const statBox = document.createElement("div");
    statBox.style.cssText = "margin:10px 0 16px;padding:14px 16px;border-radius:14px;border:1px solid var(--acc);background:rgba(255,255,255,.03);";
    statBox.innerHTML = `<div style="font-size:13px;opacity:.75;">${escHtml(L("正在生成你的品味鉴定报告..."))}</div>`;
    $("picks").appendChild(statBox);

    computeTasteStats(list).then(st => {
      statBox.innerHTML = `
        <div style="font-size:12px;opacity:.72;">${escHtml(L("专属品味鉴定"))}</div>
        <div style="font-size:19px;font-weight:900;color:var(--acc);margin:3px 0 10px;">🏅 ${escHtml(L(st.title))}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;">
          <span>🇭🇰 ${escHtml(L("含港量"))} <b>${st.regPct.HK}%</b></span>
          <span>🇹🇼 ${escHtml(L("含台量"))} <b>${st.regPct.TW}%</b></span>
          <span>🇨🇳 ${escHtml(L("含陆量"))} <b>${st.regPct.CN}%</b></span>
          ${st.regPct.MO ? `<span>🇲🇴 ${escHtml(L("含澳量"))} <b>${st.regPct.MO}%</b></span>` : ""}
        </div>
        <div style="margin-top:8px;font-size:13px;">
          🌍 ${escHtml(L("全网大众同步率"))}：<b>${st.syncPct != null ? st.syncPct + "%" : "--"}</b>
          <span style="opacity:.75;margin-left:6px;">(${escHtml(L(st.syncLabel))})</span>
        </div>
      `;
    });
  }

  list.forEach(p => {
    const row = document.createElement("div"); row.className = "pickrow";
    row.innerHTML = `<div class="y">${escHtml(p.y)}</div><img class="rart" alt=""/><div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div><button class="play">${curCat === "music" ? "▶" : "🎬"}</button><span class="glob"></span>`;
    const img = row.querySelector(".rart");
    if (p.s.poster) { img.src = p.s.poster; img.classList.add("loaded"); }
    row.onclick = () => { if (curCat === "music") { if (playingEl === row) stopAudio(); else playSong(row, p.s, false); } else openTrailer(p.s, p.y); };
    $("picks").appendChild(row);
  });
  if (!list.length) $("picks").innerHTML = `<div class="note">${escHtml(L("还没有留下任何作品。"))}</div>`;
  $("shareBtn").textContent = L("📋 复制分享文本");
  $("posterBtn").textContent = L("📥 生成 9:16 鉴定海报");
  $("dmBtn").textContent = L("⚔️ 决斗模式");
  $("dmBtn").disabled = list.length < 2;
  $("againBtn").textContent = L("🔄 重新挑战");

  let backToPlayBtn = $("backToPlayBtn");
  if (!backToPlayBtn) {
    backToPlayBtn = document.createElement("button");
    backToPlayBtn.id = "backToPlayBtn"; backToPlayBtn.className = "btn";
    $("againBtn").insertAdjacentElement("beforebegin", backToPlayBtn);
  }
  backToPlayBtn.textContent = "↩ " + L("返回年份修改");
  backToPlayBtn.onclick = () => {
    stopAudio();
    S.round = Math.max(0, ROUNDS.length - 1);
    persist();
    view = "play";
    render(false);
  };

  let bBtn = $("battleLinkBtn");
  if (!bBtn) {
    bBtn = document.createElement("button");
    bBtn.id = "battleLinkBtn"; bBtn.className = "btn";
    $("shareBtn").insertAdjacentElement("afterend", bBtn);
  }
  bBtn.textContent = "⚔️ " + L("发起好友 Battle 链接");
  bBtn.onclick = () => {
    if (!list.length) { toast(L("请先至少选 1 年再发起挑战")); return; }
    copyText(`【${L("只能留一个")} · 1980–2026】${L("我刚选完我的华语经典，敢来测测我们的品味默契度吗？")}\n${buildBattleUrl()}`);
  };

  if (FRIEND_BATTLE && FRIEND_BATTLE.cat === curCat && list.length) {
    let matched = 0, compared = 0;
    list.forEach(p => {
      if (FRIEND_BATTLE.picks[p.y]) {
        compared++;
        if (FRIEND_BATTLE.picks[p.y] === p.s.id) matched++;
      }
    });
    if (compared > 0) {
      const rate = Math.round((matched / compared) * 100);
      const verdict = rate >= 70 ? "灵魂知己！品味几乎一模一样" : (rate >= 40 ? "君子和而不同 · 偶尔也会拌嘴" : "平行宇宙损友 · 审美完全相反！");
      const bCard = document.createElement("div");
      bCard.style.cssText = "margin:0 0 16px;padding:14px 16px;border-radius:14px;border:2px solid var(--acc2);background:rgba(244,63,94,.08);";
      bCard.innerHTML = `
        <div style="font-size:12px;opacity:.75;">⚔️ ${escHtml(L("好友隔空 Battle 战果"))}</div>
        <div style="font-size:20px;font-weight:900;color:var(--acc2);margin:4px 0;">${escHtml(L("默契度"))} ${rate}% (${matched}/${compared} ${escHtml(L("年一致"))})</div>
        <div style="font-size:13.5px;margin-bottom:8px;">${escHtml(L(verdict))}</div>
        <button class="btn" id="copyBattleResBtn" style="padding:7px 12px;font-size:12.5px;">📋 ${escHtml(L("复制战果回复好友"))}</button>
      `;
      $("picks").prepend(bCard);
      $("copyBattleResBtn").onclick = () => copyText(`【${L("只能留一个")} Battle 战报】我和你的品味默契度是 ${rate}%（${matched}/${compared} 年一致）——${L(verdict)}！`);
    }
  }
}

function renderDM() {
  dmLock = false;
  if (!dmTotal || pool.length > dmTotal) dmTotal = pool.length;
  const doneMatches = dmTotal - pool.length;
  const totalMatches = Math.max(1, dmTotal - 1);
  let stageText = "⚔️ 淘汰赛";
  if (pool.length === 2) stageText = "👑 终极总决赛";
  else if (pool.length <= 4) stageText = "⚡ 半决赛";
  else if (pool.length <= 8) stageText = "🔥 八强争夺战";

  $("dmTitle").textContent = `${L("决斗模式")} · ${L(stageText)}`;
  $("dmNote").innerHTML = `${escHtml(L("第"))} ${doneMatches + 1} / ${totalMatches} ${escHtml(L("场对决"))} · ${escHtml(L("还剩"))} ${pool.length} ${escHtml(L("个"))}<div class="vbar" style="max-width:340px;margin-top:8px;"><div class="vtrack"><div class="vfill" style="width:${Math.round((doneMatches / totalMatches) * 100)}%"></div></div></div>`;
  $("dmVs").textContent = L(THEMES[design].vs);
  const g = $("dmGrid"); g.innerHTML = "";
  const n = pool.length;
  let i = Math.floor(Math.random() * n), j = Math.floor(Math.random() * (n - 1));
  if (j >= i) j++;
  [i, j].forEach(k => {
    const el = buildCard(pool[k].s, k, "dm", pool[k].y, 0, false);
    el.classList.add("show");
    el.onclick = () => {
      if (dmLock) return; dmLock = true; stopAudio();
      playSfx("confirm");
      const other = k === i ? j : i;
      el.classList.add("win"); g.children[k === i ? 1 : 0].classList.add("lose");
      setTimeout(() => {
        pool.splice(other, 1);
        if (pool.length <= 1) { dmTotal = 0; view = "champ"; render(false); } else renderDM();
      }, 340);
    };
    g.appendChild(el);
  });
}

async function renderChamp() {
  const T = THEMES[design]; $("cup").textContent = T.champ; $("champTitle").textContent = L("唯一的幸存者");
  const p = pool[0]; dmChampion = p;
  if (p) {
    $("champCard").innerHTML = `<div class="pickrow"><div class="y">${escHtml(p.y)}</div><img class="rart" alt=""/><div class="t"><b>${escHtml(itemTitle(p.s))}</b><small>${escHtml(itemCreator(p.s))}</small></div></div>`;
    const img = $("champCard").querySelector(".rart");
    if (p.s.poster) { img.src = p.s.poster; img.classList.add("loaded"); }
    if (p !== dmVoted) {
      dmVoted = p; playSfx("win");
      if (design === "b") burst(innerWidth / 2, innerHeight / 2);
      sendVote(curCat, p.y, p.s, true);
    }
  } else $("champCard").innerHTML = "";
  $("champPosterBtn").textContent = L("📥 导出冠军海报 (PNG)");
  $("backBtn").textContent = S.round < ROUNDS.length ? L("↩ 继续下一十年") : L("↩ 返回名单");
  $("dmAgainBtn").textContent = L("⚔️ 再来一次");
}

function render(instant) {
  renderNav();
  for (const v of ["play", "result", "dm", "champ"]) $(v).hidden = (v !== view);
  if (view === "play") renderPlay(instant);
  else if (view === "result") renderResult();
  else if (view === "dm") renderDM();
  else renderChamp();
}

let _drawWizRef = null;
let showRailHint = null;
function openWizard(battleMode = false) {
  stopAudio();
  const rail = $("sideRail"); if (rail) rail.hidden = true;
  const ov = $("wizardOverlay");
  ov.classList.remove("exiting");
  ov.hidden = false;
  $("stage").classList.add("entering");

  let tmpCat = battleMode && FRIEND_BATTLE ? FRIEND_BATTLE.cat : curCat;
  let tmpEra = battleMode && FRIEND_BATTLE ? FRIEND_BATTLE.era : fEra;
  let tmpGenre = battleMode && FRIEND_BATTLE ? "all" : fGenre;
  if (!(GENRES_BY_CAT[tmpCat] || []).some(g => g[0] === tmpGenre)) tmpGenre = "all";

  function drawWiz() {
    document.body.dataset.design = design;
    const T = THEMES[design];
    const themeBtns = Object.keys(THEMES).map(k =>
      `<button class="tbtn ${k === design ? "on" : ""}" data-wt="${k}"><i style="background:${THEMES[k].dot}"></i>${escHtml(L(THEMES[k].label))}</button>`
    ).join("");

    const catCards = CATS.map(c => `
      <button class="wopt ${c.id === tmpCat ? "on" : ""}" data-wc="${c.id}">
        <b>${c.icon} ${escHtml(uiLang === "tw" ? c.tc : c.sc)}</b>
        <small>${escHtml(L(c.desc))}</small>
      </button>
    `).join("");

    const genreChips = (GENRES_BY_CAT[tmpCat] || []).map(([k, n]) =>
      `<button class="fchip ${k === tmpGenre ? "on" : ""}" data-wg="${k}">${escHtml(L(n))}</button>`
    ).join("");

    const eraCards = ERAS.map(([k, name, desc]) => `
      <button class="wopt ${k === tmpEra ? "on" : ""}" data-we="${k}">
        <b>${escHtml(L(name))}</b>
        <small>${escHtml(L(desc))}</small>
      </button>
    `).join("");

    let battleNote = "";
    if (battleMode && FRIEND_BATTLE) {
      const sample = Object.keys(FRIEND_BATTLE.picks).sort().slice(0, 3).map(y => {
        const it = ITEMS_BY_ID[FRIEND_BATTLE.picks[y]];
        return it ? `${escHtml(y)}《${escHtml(itemTitle(it))}》` : "";
      }).filter(Boolean).join(" · ");
      battleNote = `<div style="margin-bottom:12px;padding:10px 14px;border-radius:12px;border:1px solid var(--acc);background:rgba(244,63,94,.1);font-size:13px;">
        ⚔️ <b>${escHtml(L("好友向你发起了品味 Battle！"))}</b><div style="opacity:.85;margin-top:3px;">${escHtml(L("对方选择抢先看"))}：${sample}</div>
      </div>`;
    }

    $("wizCard").innerHTML = `
      <div class="wiz-deco"></div>
      <div class="wiz-top">
        <div>
          <div class="wiz-title">${escHtml(L("只能留一个"))} · 1980–2026</div>
          <div style="font-size:11px;letter-spacing:3px;opacity:.65;margin-top:4px;">${escHtml(L(T.label))} · ${T.en}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;z-index:2;">
          ${themeBtns}
          <button class="mbtn" id="wizLangBtn">${uiLang === "tw" ? "简" : "繁"}</button>
        </div>
      </div>
      <p class="wiz-sub">${escHtml(L(T.tag))}。${escHtml(L("所有分类、流派与年代均在此处选定，进入主页后即刻专注挑战！"))}</p>
      ${battleNote}
      <div class="wiz-sec">01 · ${escHtml(L("选择挑战分类"))}</div>
      <div class="wiz-cats">${catCards}</div>
      <div class="wiz-sec">02 · ${escHtml(L("筛选流派 / 类型"))}</div>
      <div class="wiz-genres">${genreChips}</div>
      <div class="wiz-sec">03 · ${escHtml(L("选择年代跨度（每年随机最多 10 选 1）"))}</div>
      <div class="wiz-eras">${eraCards}</div>
      <button class="wiz-go" id="wizGoBtn">✨ ${escHtml(battleMode && FRIEND_BATTLE ? L("接招进入战场") : L("开启华语经典之旅"))} ➡️</button>
      <div class="tmdb-mini">
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" class="tmdb-pill">TMDB</a>
        <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
      </div>
    `;

    for (const b of $("wizCard").querySelectorAll("[data-wt]")) b.onclick = () => {
      design = b.dataset.wt; ls("so_design", design); playSfx("pick"); drawWiz(); renderNav();
    };
    $("wizLangBtn").onclick = () => {
      uiLang = uiLang === "cn" ? "tw" : "cn";
      ls("so_lang", uiLang); drawWiz(); renderNav();
    };
    for (const b of $("wizCard").querySelectorAll("[data-wc]")) b.onclick = () => {
      tmpCat = b.dataset.wc; tmpGenre = "all"; playSfx("pick");
      ensureCatalogLoaded(tmpCat);
      drawWiz();
    };
    for (const b of $("wizCard").querySelectorAll("[data-wg]")) b.onclick = () => {
      tmpGenre = b.dataset.wg; playSfx("pick");
      $("wizCard").querySelectorAll("[data-wg]").forEach(x => x.classList.toggle("on", x === b));
    };
    for (const b of $("wizCard").querySelectorAll("[data-we]")) b.onclick = () => {
      tmpEra = b.dataset.we; playSfx("pick");
      $("wizCard").querySelectorAll("[data-we]").forEach(x => x.classList.toggle("on", x === b));
    };
    $("wizGoBtn").onclick = async () => {
      playSfx("confirm");
      initTurnstile();
      const rc = $("wizGoBtn").getBoundingClientRect();
      if (design === "b") burst(rc.left + rc.width / 2, rc.top + rc.height / 2);

      $("wizGoBtn").disabled = true;
      await ensureCatalogLoaded(tmpCat);
      if (!CATALOGS[tmpCat]) { toast(L("数据加载失败，请重试")); $("wizGoBtn").disabled = false; return; }

      curCat = tmpCat; fGenre = tmpGenre; fEra = tmpEra;
      ls("so_cat", curCat); ls("so_genre", fGenre); ls("so_era", fEra);

      S = loadState();
      ROUNDS = buildRounds();
      if (S.round < 0) S.round = 0;
      sel = null;
      view = S.round >= ROUNDS.length ? "result" : "play";

      ov.classList.add("exiting");
      setTimeout(() => {
        const rail = $("sideRail"); if (rail) rail.hidden = false;
        if (showRailHint) showRailHint(3500);
        ov.hidden = true;
        ov.classList.remove("exiting");
        $("stage").classList.remove("entering");
        render(false);
      }, 520);
    };
  }
  _drawWizRef = drawWiz;
  drawWiz();
}

/* 排行榜带 60 秒内存缓存，防止连续点击耗尽数据库流量 */
async function openRankings(tab = curRankTab) {
  curRankTab = tab;
  await ensureCatalogLoaded(curCat);
  const cl = sb();
  const tabsHtml = `
    <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
      <button class="fchip ${tab === "save" ? "on" : ""}" data-rtab="save">📊 ${escHtml(L("年度保留总榜"))}</button>
      <button class="fchip ${tab === "dm" ? "on" : ""}" data-rtab="dm">⚔️ ${escHtml(L("终极死斗冠军榜"))}</button>
    </div>`;

  const bindTabs = () => {
    for (const tb of $("mbody").querySelectorAll("[data-rtab]")) tb.onclick = () => openRankings(tb.dataset.rtab);
  };

  if (!cl) { openModal(`<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">${escHtml(L("请先在 app.js 填入 Supabase 密钥。"))}</div>`); bindTabs(); return; }

  const ck = `${curCat}_${tab}`;
  let data = null;
  if (rankCache[ck] && Date.now() - rankCache[ck].t < 60000) {
    data = rankCache[ck].d;
  } else {
    openModal(`<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">${escHtml(L("正在加载全球真实投票..."))}</div>`);
    bindTabs();

    let q = cl.from("work_votes").select("*").eq("category", curCat);
    if (tab === "dm") q = q.gt("dm_wins", 0).order("dm_wins", { ascending: false }).order("save_count", { ascending: false }).limit(25);
    else q = q.order("save_count", { ascending: false }).limit(25);

    const res = await q;
    if (res.error) { $("mbody").innerHTML = `<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}<div class="note">❌ ${escHtml(res.error.message)}</div>`; bindTabs(); return; }
    data = res.data || [];
    rankCache[ck] = { t: Date.now(), d: data };
  }

  const rows = data.map((it, idx) => {
    const meta = ITEMS_BY_ID[it.item_id];
    const title = meta ? itemTitle(meta) : L(it.title);
    const poster = meta?.poster || "";
    const stat = tab === "dm"
      ? `🏆 ${it.dm_wins} ${L("冠")} · ${it.save_count} ${L("票")}`
      : `🌍 ${it.save_count} ${L("票")}${it.dm_wins ? ` · 🏆 ${it.dm_wins}` : ""}`;
    return `
      <div class="pickrow" data-rid="${escHtml(it.item_id)}" data-ry="${escHtml(it.year)}" style="cursor:pointer">
        <div class="y">#${idx + 1} · ${escHtml(it.year)}</div>
        ${poster ? `<img class="rart loaded" src="${escHtml(poster)}" alt=""/>` : ""}
        <div class="t"><b>${escHtml(title)}</b><small>${escHtml(L((REGIONS.find(r => r[0] === it.region) || ["", it.region])[1]))}</small></div>
        <div class="glob">${escHtml(stat)}</div>
      </div>`;
  }).join("");

  const emptyMsg = tab === "dm" ? L("暂无死斗冠军记录，快去通关一局死斗模式成为首位记录者！") : L("暂无投票，快去投下第一票！");
  $("mbody").innerHTML = `<h3>🏆 ${escHtml(L("全球排行榜"))}</h3>${tabsHtml}${rows || `<div class="note">${escHtml(emptyMsg)}</div>`}`;
  bindTabs();

  for (const row of $("mbody").querySelectorAll("[data-rid]")) {
    const meta = ITEMS_BY_ID[row.dataset.rid];
    if (!meta) continue;
    row.onclick = () => {
      if (curCat === "music") { seqActive = false; if (playingEl === row) stopAudio(); else playSong(row, meta, false); }
      else openTrailer(meta, row.dataset.ry);
    };
  }
}

async function exportSharePoster(champ) {
  const list = pickList();
  if (!list.length && !champ) { toast(L("请先留下至少 1 部作品再生成海报")); return; }
  toast(L("正在绘制 9:16 高清鉴定海报..."));
  const stats = await computeTasteStats(list.length ? list : [champ]);
  const top = champ || list[0];

  const cv = document.createElement("canvas");
  cv.width = 1080; cv.height = 1920;
  const ctx = cv.getContext("2d");

  const pal = design === "c"
    ? { bg1:"#f4efe3", bg2:"#e8dec6", fg:"#26221c", muted:"#7a7060", ac:"#bf2c26", ac2:"#2f6e5d", card:"#fbf7ec", border:"#d8cfbc" }
    : (design === "b"
      ? { bg1:"#05060e", bg2:"#120b24", fg:"#e8f0ff", muted:"#8a96bd", ac:"#25e8ff", ac2:"#ff2e97", card:"#0c0f1e", border:"#243056" }
      : { bg1:"#17110a", bg2:"#271b0f", fg:"#f4e8d2", muted:"#a8977c", ac:"#c9a227", ac2:"#d9482b", card:"#241a10", border:"#453420" });

  const fit = (txt, maxW) => {
    let s = String(txt || "");
    while (s.length > 1 && ctx.measureText(s).width > maxW) s = s.slice(0, -1);
    return s === String(txt || "") ? s : s.slice(0, -1) + "…";
  };

  const g = ctx.createLinearGradient(0, 0, 1080, 1920);
  g.addColorStop(0, pal.bg1); g.addColorStop(1, pal.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  ctx.strokeStyle = pal.border; ctx.lineWidth = 4; ctx.strokeRect(36, 36, 1008, 1848);

  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const catName = uiLang === "tw" ? catMeta.tc : catMeta.sc;
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];

  ctx.fillStyle = pal.ac; ctx.font = "bold 34px sans-serif";
  ctx.fillText(`${L("只能留一个")} · ${catName}`, 76, 114);
  ctx.fillStyle = pal.muted; ctx.font = "26px sans-serif";
  ctx.fillText(`${L(THEMES[design].label)} · ${eraMeta[3]}–${eraMeta[4]} · 10选1`, 76, 158);

  ctx.fillStyle = pal.card; ctx.strokeStyle = pal.ac; ctx.lineWidth = 3;
  ctx.fillRect(72, 198, 936, 360); ctx.strokeRect(72, 198, 936, 360);
  ctx.fillStyle = pal.ac2; ctx.font = "bold 28px sans-serif";
  ctx.fillText(champ ? `🏆 ${L("终极死斗唯一冠军")}` : `✨ ${L("我的年度代表作")}`, 108, 256);

  if (top) {
    ctx.fillStyle = pal.fg; ctx.font = "bold 56px sans-serif";
    ctx.fillText(fit(`《${itemTitle(top.s)}》`, 860), 108, 336);
    ctx.fillStyle = pal.muted; ctx.font = "28px sans-serif";
    ctx.fillText(fit(`${top.y} · ${itemCreator(top.s)}`, 860), 108, 392);
  }
  ctx.fillStyle = pal.ac; ctx.font = "bold 32px sans-serif";
  ctx.fillText(fit(`🏅 ${L("品味称号")}：${L(stats.title)}`, 860), 108, 496);

  ctx.fillStyle = pal.card; ctx.strokeStyle = pal.border; ctx.lineWidth = 2;
  ctx.fillRect(72, 588, 936, 250); ctx.strokeRect(72, 588, 936, 250);
  ctx.fillStyle = pal.fg; ctx.font = "bold 30px sans-serif";
  ctx.fillText(`📊 ${L("文化基因成分")}`, 108, 646);

  const bars = [[L("含港量"), stats.regPct.HK, pal.ac], [L("含台量"), stats.regPct.TW, pal.ac2], [L("含陆量"), stats.regPct.CN, "#10b981"]];
  bars.forEach(([label, pct, col], idx) => {
    const x = 108 + idx * 296;
    ctx.fillStyle = pal.muted; ctx.font = "24px sans-serif";
    ctx.fillText(`${label} ${pct}%`, x, 702);
    ctx.fillStyle = pal.border; ctx.fillRect(x, 718, 250, 14);
    ctx.fillStyle = col; ctx.fillRect(x, 718, Math.round(250 * pct / 100), 14);
  });

  ctx.fillStyle = pal.fg; ctx.font = "bold 28px sans-serif";
  const syncTxt = stats.syncPct != null ? `${stats.syncPct}%  (${L(stats.syncLabel)})` : L("待更多全网投票解锁");
  ctx.fillText(`🌍 ${L("大众同步率")}：${fit(syncTxt, 680)}`, 108, 796);

  ctx.fillStyle = pal.ac; ctx.font = "bold 30px sans-serif";
  ctx.fillText(`📜 ${L("我的保留清单")} (${list.length} ${L("年")})`, 76, 906);

  const picksShow = list.length <= 16 ? list : Array.from({ length: 16 }, (_, i) => list[Math.round(i * (list.length - 1) / 15)]);
  picksShow.forEach((p, idx) => {
    const col = idx % 2, row = Math.floor(idx / 2);
    const x = 76 + col * 476, y = 970 + row * 100;
    ctx.fillStyle = pal.card; ctx.fillRect(x, y - 42, 452, 82);
    ctx.strokeStyle = pal.border; ctx.strokeRect(x, y - 42, 452, 82);
    ctx.fillStyle = pal.ac; ctx.font = "bold 24px sans-serif";
    ctx.fillText(p.y, x + 18, y + 6);
    ctx.fillStyle = pal.fg; ctx.font = "bold 24px sans-serif";
    ctx.fillText(fit(`《${itemTitle(p.s)}》`, 330), x + 98, y + 6);
  });

  ctx.fillStyle = pal.muted; ctx.font = "24px sans-serif";
  ctx.fillText(`${L("只能留一个 · 华语经典编年史")}  |  ${location.host}`, 76, 1842);

  const dataUrl = cv.toDataURL("image/png");
  openModal(`
    <h3>📥 ${escHtml(L("9:16 竖版鉴定海报已生成"))}</h3>
    <div class="note">${escHtml(L("手机端请长按下方图片保存到相册，电脑端可点击下方按钮下载："))}</div>
    <div style="text-align:center;margin:10px 0;">
      <img src="${dataUrl}" alt="poster" style="max-height:54vh;max-width:100%;border-radius:12px;border:1px solid var(--acc);"/>
    </div>
    <div class="controls center" style="margin-bottom:0;">
      <a class="btn main" href="${dataUrl}" download="saveone-${curCat}-9x16.png">📥 ${escHtml(L("下载高清长图 (PNG)"))}</a>
    </div>
  `);
}

function fallbackCopy(t) { const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); toast(L("已复制")); }
function copyText(t) { navigator.clipboard?.writeText(t).then(() => toast(L("已复制"))).catch(() => fallbackCopy(t)) || fallbackCopy(t); }

$("saveBtn").onclick = doSave;
$("fastBtn").onclick = fastRevealAll;
$("newBtn").onclick = () => {
  if (confirm(L("清空本频道进度，重新开始（多于10首的年份会重新随机抽取）？"))) {
    pausedAfterVote = false; stopAudio();
    yearRandomCache.clear();
    S = { round: 0, picks: {} }; persist();
    ROUNDS = buildRounds(); sel = null; view = "play"; render(false);
  }
};
$("shareBtn").onclick = () => copyText("【" + L("只能留一个") + "】" + L("我的选择：") + "\n" + pickList().map(p => p.y + " 《" + itemTitle(p.s) + "》").join("\n"));
$("posterBtn").onclick = () => exportSharePoster(null);
$("champPosterBtn").onclick = () => exportSharePoster(dmChampion);
$("againBtn").onclick = () => {
  pausedAfterVote = false; stopAudio();
  yearRandomCache.clear();
  S = { round: 0, picks: {} }; persist();
  ROUNDS = buildRounds(); sel = null; view = "play"; render(false);
};
$("dmBtn").onclick = () => { pausedAfterVote = false; stopAudio(); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("dmNavBtn").onclick = () => {
  const list = pickList();
  if (list.length < 2) { toast(L("请至少先在 2 个年份留下作品，再开启决斗模式！")); return; }
  pausedAfterVote = false; stopAudio(); pool = list; dmTotal = pool.length; view = "dm"; render(false);
};
$("dmAgainBtn").onclick = () => { stopAudio(); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("backBtn").onclick = () => { stopAudio(); view = S.round < ROUNDS.length ? "play" : "result"; render(false); };
$("rankBtn").onclick = () => openRankings("save");
$("langBtn").onclick = () => {
  uiLang = uiLang === "cn" ? "tw" : "cn";
  ls("so_lang", uiLang);
  render(true);
  if (!$("wizardOverlay").hidden && _drawWizRef) _drawWizRef();
};
$("muteBtn").onclick = () => {
  muted = !muted; au.muted = muted; ls("so_mute", muted ? "1" : "0");
  if (muted) stopAudio();
  renderNav();
};
$("mclose").onclick = closeModal; $("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };

const sideRail = $("sideRail"), railToggle = $("railToggle");
if (sideRail && railToggle) {
  let railTimer = null;
  const clearRailTimer = () => {
    if (railTimer) {
      clearTimeout(railTimer);
      railTimer = null;
    }
  };
  const closeRail = () => {
    clearRailTimer();
    sideRail.classList.remove("open");
    railToggle.textContent = "›";
    railToggle.setAttribute("aria-expanded", "false");
  };
  const openRail = (autoHideMs = 0) => {
    clearRailTimer();
    sideRail.classList.add("open");
    railToggle.textContent = "‹";
    railToggle.setAttribute("aria-expanded", "true");
    if (autoHideMs > 0) {
      railTimer = setTimeout(closeRail, autoHideMs);
    }
  };
  showRailHint = (ms = 3500) => {
    if (!sideRail.hidden) openRail(ms);
  };

  railToggle.onclick = (e) => {
    e.stopPropagation();
    if (sideRail.classList.contains("open")) closeRail();
    else openRail(0);
  };
  sideRail.addEventListener("mouseenter", () => {
    clearRailTimer();
    railToggle.textContent = "‹";
  });
  sideRail.addEventListener("mouseleave", () => {
    if (sideRail.classList.contains("open")) {
      clearRailTimer();
      railTimer = setTimeout(closeRail, 2000);
    } else {
      railToggle.textContent = "›";
    }
  });
  sideRail.addEventListener("focusin", clearRailTimer);
  document.addEventListener("click", (e) => {
    if (sideRail.classList.contains("open") && !sideRail.contains(e.target)) closeRail();
  });
  ["rankBtn", "dmNavBtn"].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener("click", closeRail);
  });
  ["langBtn", "muteBtn"].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener("click", () => {
      if (sideRail.classList.contains("open")) openRail(3000);
    });
  });
}

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeModal(); return; }
  if (!$("wizardOverlay").hidden || !$("modal").hidden || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

  if (view === "play") {
    const cards = [...$("grid").children].filter(c => !c.hidden);
    if (e.key >= "1" && e.key <= "9") {
      const idx = Number(e.key) - 1;
      if (cards[idx]) cards[idx].click();
    } else if (e.key === "0") {
      if (cards[9]) cards[9].click();
    } else if (e.key === "Enter") {
      if (!$("saveBtn").disabled) $("saveBtn").click();
    } else if (e.key === " " && curCat === "music") {
      e.preventDefault();
      if (sel != null && $("grid").children[sel] && !$("grid").children[sel].hidden) {
        const it = ROUNDS[S.round]?.items[sel];
        if (it) { seqActive = false; if (playingEl === $("grid").children[sel]) stopAudio(); else playSong($("grid").children[sel], it, false); }
      }
    } else if (e.key === "ArrowLeft") {
      if (S.round > 0) { pausedAfterVote = false; stopAudio(); S.round--; persist(); sel = null; render(false); }
    } else if (e.key === "ArrowRight") {
      if (S.round + 1 < ROUNDS.length) { pausedAfterVote = false; stopAudio(); S.round++; persist(); sel = null; render(false); }
    }
  } else if (view === "dm") {
    const cards = [...$("dmGrid").children];
    if (e.key === "1" || e.key === "ArrowLeft") { if (cards[0]) cards[0].click(); }
    else if (e.key === "2" || e.key === "ArrowRight") { if (cards[1]) cards[1].click(); }
  }
});

(() => {
  const initialCat = FRIEND_BATTLE ? FRIEND_BATTLE.cat : curCat;
  if (FRIEND_BATTLE) {
    curCat = FRIEND_BATTLE.cat;
    fEra = FRIEND_BATTLE.era;
    fGenre = "all";
  }

  S = loadState();
  renderNav();
  openWizard(!!FRIEND_BATTLE);
  initTurnstile();

  ensureCatalogLoaded(initialCat).then(() => {
    if (FRIEND_BATTLE && !$("wizardOverlay").hidden && _drawWizRef) {
      _drawWizRef();
    }
  });

  (async () => {
    try {
      const tr = await fetch("./data/trivia.json?v=25");
      if (tr.ok) TRIVIA = await tr.json();
    } catch {}
  })();
})();
