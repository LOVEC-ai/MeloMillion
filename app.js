/* =========================================================
   请把你的 Supabase 信息填回下面两行引号中：
========================================================= */
const SUPABASE_URL = "https://jkxfhyirscneiddbbkvc.supabase.co".trim();
const SUPABASE_ANON_KEY = "sb_publishable_h0cFGsEE1YdYMdKwTx4U6g_qXHPF2Zg".trim();

const CATS = [
  { id: "music", sc: "中文歌", tc: "中文歌", mark: "音", emojis: ["🎤","🎧","🎸","🎹","🎷","🥁","🎻","📻","💿","🎶"] },
  { id: "movie", sc: "华语电影", tc: "華語電影", mark: "影", emojis: ["🎬","🎞️","📽️","🍿","🎭","🏮","🗡️","🌃","🎥","🌟"] },
  { id: "tv", sc: "华语影视", tc: "華語影視", mark: "剧", emojis: ["📺","🎭","🏯","🔍","💞","📜","✨","🎙️","🏙️","🎬"] },
  { id: "animation", sc: "华语动画", tc: "華語動畫", mark: "漫", emojis: ["🎨","🐉","🦊","✨","🚀","🐼","🏮","⚡","🖌️","🌟"] }
];

const THEMES = {
  a: { label:"留声档案", short:"留声", en:"ARCHIVE", dot:"#d9482b", tag:"万千经典 · 只留一部", hint:"选一入档案柜。点左上角试听或看预告，点封面选中后再点下方确认。", confirm:"留下这一年", result:"你的年度档案", champ:"🏆", vs:"针锋相对 · 点谁谁留" },
  b: { label:"霓虹夜赛", short:"霓虹", en:"NEON ARENA", dot:"#25e8ff", tag:"群星争鸣 · 强者留名", hint:"年度淘汰赛。试听、看预告、锁定、晋级——手别抖。", confirm:"锁定独苗", result:"幸存者名单", champ:"👑", vs:"VS · 点击你想留下的那一个" },
  c: { label:"水墨年鉴", short:"水墨", en:"INK ALMANAC", dot:"#bf2c26", tag:"岁序更替 · 一印落定", hint:"一年数选，择一而留。点选册页，钤印为定。", confirm:"钤印 · 留", result:"你的岁选长卷", champ:"🏮", vs:"对 · 二者择一，落子无悔" }
};

const REGIONS = [["all","全部"],["CN","大陆"],["HK","香港"],["TW","台湾"],["MO","澳门"]];
const GENRES_BY_CAT = {
  music: [["all","全部"],["mandopop","国语"],["cantopop","粤语"],["hokkien","闽南/方言"],["rock_folk","摇滚/民谣"]],
  movie: [["all","全部"],["drama","剧情"],["comedy","喜剧"],["action","动作/武侠"],["romance","爱情"],["scifi","科幻/奇幻"]],
  tv: [["all","全部"],["costume","古装/武侠"],["modern","都市/偶像"],["crime","悬疑/罪案"],["family","家庭/喜剧"]],
  animation: [["all","全部"],["ani_movie","动画电影"],["ani_series","动画剧集"]]
};
const ERAS = [
  ["all", "全47年 (80–26)", 1980, 2026],
  ["8090", "80/90怀旧 (80–99)", 1980, 1999],
  ["0015", "千禧黄金 (00–15)", 2000, 2015],
  ["1626", "近十年热榜 (16–26)", 2016, 2026]
];
const COUNTS = [["10", "10选1"], ["5", "5选1"]];
const BRAND = ["只","能","留","一"];

(function injectUpgradeStyles() {
  const st = document.createElement("style");
  st.textContent = `
    .rank-tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
    .rtab{padding:7px 14px;border-radius:999px;font-size:13px;font-weight:700;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit;opacity:.75}
    .rtab.on{background:var(--acc);border-color:var(--acc);color:#fff;opacity:1}
    body[data-design="b"] .rtab.on{color:#05060e}
    #triviaBox{margin-top:16px;padding:14px 16px;border-radius:14px;border:1px solid var(--acc);background:rgba(255,255,255,.04);line-height:1.75;font-size:13.5px}
    body[data-design="c"] #triviaBox{background:#fbf7ec}
    #triviaBox .tb-head{font-weight:800;color:var(--acc);margin-bottom:5px;font-size:14.5px}
    .fsep{opacity:.35;margin:0 4px}
    .welcome-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
    @media(max-width:540px){.welcome-grid{grid-template-columns:1fr}}
    .wcard{padding:12px 14px;border-radius:12px;border:1px solid rgba(128,128,128,.3);text-align:left;background:transparent;color:inherit;transition:.2s}
    .wcard:hover,.wcard.on{border-color:var(--acc);background:rgba(245,158,11,.12)}
    .wcard b{display:block;font-size:14px;margin-bottom:3px}
    .wcard small{opacity:.72;font-size:12px}
  `;
  document.head.appendChild(st);
})();

const $ = id => document.getElementById(id);
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } }

let design = ls("so_design") || "a"; if (!THEMES[design]) design = "a";
let uiLang = ls("so_lang") || "cn", conv = null;
let muted = ls("so_mute") === "1";
let curCat = ls("so_cat") || "music"; if (!CATS.some(c => c.id === curCat)) curCat = "music";
let fRegion = "all", fGenre = "all";
let fEra = ls("so_era") || "all"; if (!ERAS.some(e => e[0] === fEra)) fEra = "all";
let fCount = ls("so_cnt") || "10";
let CATALOGS = {}, ITEMS_BY_ID = {}, TRIVIA = {};
let ROUNDS = [], S = null, sel = null, revealed = 0, timers = [], pausedAfterVote = false, view = "play", pool = [], saving = false, dmLock = false;
let votesMap = {}, dmChampion = null, curRankTab = "save", dmTotal = 0;
let au = new Audio(), playingEl = null, juke = false, jukeTimer = null, _sb = null;
au.muted = muted; au.onended = () => stopAudio();

function parseBattleParam() {
  try {
    const raw = new URLSearchParams(location.search).get("b");
    if (!raw) return null;
    const parts = raw.split(".");
    const cat = parts[0], era = parts[1] || "all", cnt = parts[2] || "10";
    const hasSeed = parts.length >= 5;
    const seed = hasSeed ? Number(parts[3]) : null;
    const pairsStr = hasSeed ? parts[4] : parts[3];
    if (!cat || !pairsStr) return null;
    const picks = {};
    pairsStr.split(",").forEach(seg => {
      const [y, id] = seg.split(":");
      if (y && id) picks[y] = id;
    });
    return Object.keys(picks).length ? { cat, era, cnt, seed, picks } : null;
  } catch { return null; }
}
let FRIEND_BATTLE = parseBattleParam();

function buildBattleUrl() {
  const list = pickList();
  const pairs = list.map(p => `${p.y}:${p.s.id}`).join(",");
  const base = location.origin + location.pathname;
  return `${base}?b=${encodeURIComponent(`${curCat}.${fEra}.${fCount}.${S.seed || 0}.${pairs}`)}`;
}

function L(s) {
  if (!s) return "";
  if (uiLang !== "tw" || !window.OpenCC) return s;
  try { conv = conv || OpenCC.Converter({ from:"cn", to:"tw" }); return conv(s); } catch { return s; }
}
function itemTitle(it) { return uiLang === "tw" ? (it.tc || L(it.sc)) : it.sc; }
function itemCreator(it) { return L(it.creator || ""); }
function brandHTML() { return BRAND.map((c, i) => `<span class="${i === 1 || i === 3 ? "hl" : ""}">${L(c)}</span>`).join("") + `<span class="hl">${L("个")}</span>`; }
function cnYear(y) { return /^\d{4}$/.test(y) ? y.replace(/\d/g, d => "〇一二三四五六七八九"[d]) : "经典"; }
function hash(s) { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); }
function openModal(h) { $("mbody").innerHTML = h; $("modal").hidden = false; }
function closeModal() { $("modal").hidden = true; $("mbody").innerHTML = ""; }

let _actx = null;
function playSfx(kind) {
  if (muted) return;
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

async function sendVote(cat, year, item, oldItemId, isDm = false) {
  const cl = sb(); if (!cl) return;
  const { error } = await cl.rpc("record_saveone_vote", {
    p_item_id: item.id, p_category: cat, p_year: Number(year),
    p_title: item.sc, p_region: item.region, p_genre: item.genre,
    p_is_dm: isDm, p_old_item_id: oldItemId || null
  });
  if (error) toast("❌ " + error.message);
  else await fetchYearVotes(cat, year);
}

function stateKey() { return `so_v4_${curCat}_${fRegion}_${fGenre}_${fEra}_${fCount}`; }
function loadState() {
  try {
    const s = JSON.parse(ls(stateKey()));
    if (s && typeof s.round === "number" && s.picks) return s;
  } catch {}
  return { round: 0, picks: {}, seed: Math.floor(Math.random() * 100000) };
}
function persist() { ls(stateKey(), JSON.stringify(S)); }

function buildRounds(seed, picksObj) {
  const catData = CATALOGS[curCat] || {};
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];
  const minY = eraMeta[2], maxY = eraMeta[3];
  const limit = Number(fCount) || 10;

  return Object.keys(catData).sort().filter(y => Number(y) >= minY && Number(y) <= maxY).map(y => {
    let items = (catData[y] || []).filter(it => (fRegion === "all" || it.region === fRegion) && (fGenre === "all" || it.genre === fGenre));
    if (limit === 5 && items.length > 5) {
      const pickedVal = picksObj ? picksObj[y] : null;
      items = [...items].sort((a, b) => {
        if (pickedVal && a.id === pickedVal) return -1;
        if (pickedVal && b.id === pickedVal) return 1;
        return hash(`${seed}_${y}_${a.id}`) - hash(`${seed}_${y}_${b.id}`);
      }).slice(0, 5);
    }
    return { y, items };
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

function ensureTriviaBox() {
  let box = $("triviaBox");
  if (!box) {
    box = document.createElement("div");
    box.id = "triviaBox";
    box.hidden = true;
    $("grid").insertAdjacentElement("afterend", box);
  }
  return box;
}

function showTriviaFor(it, year, scrollIntoView = false) {
  const box = ensureTriviaBox();
  if (!it) { box.hidden = true; return; }
  box.hidden = false;

  let battleHtml = "";
  if (FRIEND_BATTLE && FRIEND_BATTLE.cat === curCat && FRIEND_BATTLE.picks[year]) {
    const fid = FRIEND_BATTLE.picks[year];
    const fItem = ITEMS_BY_ID[fid];
    if (fItem) {
      const same = fid === it.id;
      battleHtml = `<div style="margin-bottom:8px;padding:8px 10px;border-radius:8px;background:${same ? "rgba(16,185,129,.16)" : "rgba(244,63,94,.16)"};font-weight:700;font-size:13px;">
        ${same ? `🤝 ${L("默契！好友在这一年也救下了")}《${itemTitle(fItem)}》` : `💥 ${L("分歧！好友在这一年选的是")}《${itemTitle(fItem)}》`}
      </div>`;
    }
  }

  if (TRIVIA[it.id]) {
    box.innerHTML = `${battleHtml}<div class="tb-head">💡 ${L("作品冷知识")} · 《${itemTitle(it)}》</div><div>${L(TRIVIA[it.id])}</div>`;
  } else {
    box.innerHTML = `${battleHtml}<div class="tb-head">💡 《${itemTitle(it)}》(${year})</div><div style="opacity:.8">${itemCreator(it) ? `${L("主创/演唱")}：${itemCreator(it)} · ` : ""}${L("经典代表作之一")}</div>`;
  }
  if (scrollIntoView) {
    setTimeout(() => box.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);
  }
}

function stopAudio() {
  au.pause(); clearTimeout(jukeTimer);
  if (playingEl) {
    playingEl.classList.remove("playing");
    const b = playingEl.querySelector(".play");
    if (b) b.textContent = "▶";
    playingEl = null;
  }
}

async function playSong(el, it) {
  stopAudio();
  if (muted) { toast(L("当前已静音，点右上角 🔇 开启声音")); return; }
  const btn = el.querySelector(".play");
  const start = u => {
    au.src = u;
    au.play().then(() => { el.classList.add("playing"); if (btn) btn.textContent = "⏸"; playingEl = el; })
      .catch(() => { if (btn) btn.textContent = "▶"; toast(L("播放失败")); });
  };
  if (it.previewUrl) return start(it.previewUrl);
  if (btn) btn.textContent = "…";

  const artist = (it.creator || "").split("/")[0].trim();
  const countries = it.region === "HK" ? ["HK", "TW", "US"] : ["TW", "HK", "US"];
  for (const country of countries) {
    try {
      const q = encodeURIComponent(artist === "群星" ? it.sc : `${it.sc} ${artist}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=${country}&entity=song&limit=5`);
      if (!res.ok) continue;
      const json = await res.json();
      const hit = json.results?.find(r => r.previewUrl);
      if (hit) {
        it.previewUrl = hit.previewUrl;
        if (!it.poster && hit.artworkUrl100) {
          it.poster = hit.artworkUrl100.replace("100x100", "600x600");
          const img = el.querySelector(".art"), cov = el.querySelector(".cover"), rart = el.querySelector(".rart");
          if (img && cov) { img.onload = () => { img.classList.add("loaded"); cov.classList.add("hasart"); }; img.src = it.poster; }
          if (rart) { rart.src = it.poster; rart.classList.add("loaded"); }
        }
        return start(hit.previewUrl);
      }
    } catch {}
  }
  if (btn) btn.textContent = "▶";
  toast(L("未找到官方试听"));
}

function jukePlay(i) {
  const cards = [...$("grid").children];
  if (!juke || i >= cards.length) { juke = false; stopAudio(); $("jukeBtn").textContent = L("▶ 连续试听"); return; }
  const el = cards[i], it = ROUNDS[S.round].items[i];
  el.scrollIntoView({ block:"nearest", behavior:"smooth" });
  playSong(el, it);
  jukeTimer = setTimeout(() => jukePlay(i + 1), 10000);
}

function openTrailer(it, year) {
  const title = itemTitle(it);
  const bili = `https://search.bilibili.com/all?keyword=${encodeURIComponent(it.sc + " 预告片")}`;
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(it.sc + " 预告片 trailer")}`;
  openModal(`
    <h3>🎬 ${title} (${year})</h3>
    ${it.trailerKey
      ? `<iframe class="tframe" src="https://www.youtube.com/embed/${it.trailerKey}?autoplay=1" allowfullscreen></iframe>`
      : `<div class="note">${L("暂未匹配到内置 YouTube 预告片，请点击下方直接搜索观看：")}</div>`}
    <div class="controls" style="margin-bottom:0;">
      <a class="btn main" href="${bili}" target="_blank" rel="noopener">📺 ${L("B站看预告片")}</a>
      <a class="btn" href="${yt}" target="_blank" rel="noopener">▶ ${L("YouTube 搜预告")}</a>
    </div>
  `);
}

const fx = $("fx"), fctx = fx.getContext("2d"); let parts = [], fxRun = false;
function sizeFx() { const d = Math.min(window.devicePixelRatio || 1, 2); fx.width = innerWidth * d; fx.height = innerHeight * d; fctx.setTransform(d, 0, 0, d, 0, 0); }
addEventListener("resize", sizeFx); sizeFx();
function burst(x, y) {
  if (design !== "b") return;
  const cols = ["#25e8ff","#ff2e97","#b7ff2e","#ffb020","#e8f0ff"];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, l: 1, s: 2 + Math.random() * 3, c: cols[i % 5], r: Math.random() * Math.PI });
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
  const h = hash(it.sc) % 360;
  const emoji = catMeta.emojis[(i * 3 + hash(it.sc)) % catMeta.emojis.length];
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
      <button class="play" aria-label="媒体">${curCat === "music" ? "▶" : "🎬 " + L("预告")}</button>
      <span class="rtag">${ctx === "dm" ? `${year} · ` : ""}${L(regLabel)}</span>
      <span class="seal">${L("留")}</span>
      <span class="lock">LOCK</span>
    </div>
    <div class="meta">
      <b>${itemTitle(it)}</b>
      <small>${itemCreator(it)}</small>
      ${showVotes ? `<div class="vbar"><div class="vtrack"><div class="vfill" style="width:${pct}%"></div></div><div class="vtxt"><span>${pct}%</span><span>${vCount} ${L("票")}</span></div></div>` : ""}
    </div>`;

  const cover = el.querySelector(".cover"), img = el.querySelector(".art");
  if (it.poster) {
    img.onload = () => { img.classList.add("loaded"); cover.classList.add("hasart"); };
    img.src = it.poster;
  }

  el.querySelector(".play").onclick = e => {
    e.stopPropagation();
    if (curCat === "music") {
      if (playingEl === el) stopAudio(); else playSong(el, it);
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
  document.body.dataset.design = design;
  $("brandMark").textContent = L(catMeta.mark);
  $("brandtxt").innerHTML = brandHTML();

  $("catTabs").innerHTML = CATS.map(c =>
    `<button class="cbtn ${c.id === curCat ? "on" : ""}" data-cat="${c.id}">${uiLang === "tw" ? c.tc : c.sc}</button>`
  ).join("");
  for (const b of $("catTabs").children) b.onclick = () => {
    if (curCat === b.dataset.cat) return;
    curCat = b.dataset.cat; ls("so_cat", curCat);
    fRegion = "all"; fGenre = "all"; switchChannel();
  };

  $("themes").innerHTML = `<span class="tlabel">${L("风格")}</span>` + Object.keys(THEMES).map(k =>
    `<button class="tbtn ${k === design ? "on" : ""}" data-k="${k}"><i style="background:${THEMES[k].dot}"></i>${L(THEMES[k].short)}</button>`
  ).join("");
  for (const b of $("themes").querySelectorAll(".tbtn")) b.onclick = () => {
    if (design === b.dataset.k) return;
    design = b.dataset.k; ls("so_design", design); stopAudio(); juke = false; render(true);
    toast(L("已切换风格") + "：" + L(THEMES[design].label));
  };

  $("rankBtn").textContent = "🏆 " + L("排行榜");
  $("dmNavBtn").textContent = "⚔️ " + L("死斗");
  $("langBtn").textContent = uiLang === "tw" ? "简" : "繁";
  $("muteBtn").textContent = muted ? "🔇" : "🔊";
  const eraLabel = (ERAS.find(e => e[0] === fEra) || ERAS[0])[1];
  $("footLine").textContent = L("只能留一个") + " · " + L(eraLabel) + " · " + (sb() ? L("已连接全球实时投票") : L("本地模式"));
}

function renderMast() {
  const T = THEMES[design], catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const catName = uiLang === "tw" ? catMeta.tc : catMeta.sc;
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];
  $("mast").innerHTML = `<div class="mname">${brandHTML()}</div><div class="mtag">${L(T.tag)} · ${catName}</div><div class="mbadge">${L(T.label)} · ${eraMeta[2]}–${eraMeta[3]} · ${L(fCount + "选1")}</div>`;
  document.title = L("只能留一个") + " · " + catName + ` ${eraMeta[2]}–${eraMeta[3]}`;
  document.documentElement.lang = uiLang === "tw" ? "zh-Hant" : "zh-CN";
}

function ensureModeRow() {
  let row = $("modeFilterRow");
  if (!row) {
    row = document.createElement("div");
    row.id = "modeFilterRow";
    row.className = "frow";
    row.innerHTML = `<span class="flabel" id="modeLabel">赛制</span><div class="fchips" id="modeChips"></div>`;
    $("filters").appendChild(row);
  }
  return row;
}

function renderFilters() {
  $("regionLabel").textContent = L("地区");
  $("genreLabel").textContent = L("类型");
  $("regionChips").innerHTML = REGIONS.map(([k, n]) => `<button class="fchip ${k === fRegion ? "on" : ""}" data-k="${k}">${L(n)}</button>`).join("");
  $("genreChips").innerHTML = (GENRES_BY_CAT[curCat] || []).map(([k, n]) => `<button class="fchip ${k === fGenre ? "on" : ""}" data-k="${k}">${L(n)}</button>`).join("");
  for (const b of $("regionChips").children) b.onclick = () => { if (fRegion === b.dataset.k) return; fRegion = b.dataset.k; switchChannel(); };
  for (const b of $("genreChips").children) b.onclick = () => { if (fGenre === b.dataset.k) return; fGenre = b.dataset.k; switchChannel(); };

  ensureModeRow();
  $("modeLabel").textContent = L("赛制");
  const eraBtns = ERAS.map(([k, n]) => `<button class="fchip ${k === fEra ? "on" : ""}" data-era="${k}">${L(n)}</button>`).join("");
  const cntBtns = COUNTS.map(([k, n]) => `<button class="fchip ${k === fCount ? "on" : ""}" data-cnt="${k}">${L(n)}</button>`).join("");
  $("modeChips").innerHTML = eraBtns + `<span class="fsep">|</span>` + cntBtns + `<span class="fsep">|</span><button class="fchip" id="openGuideBtn">🚀 ${L("开局向导")}</button>`;
  $("openGuideBtn").onclick = openWelcomeModal;

  for (const b of $("modeChips").querySelectorAll("[data-era]")) b.onclick = () => {
    if (fEra === b.dataset.era) return;
    fEra = b.dataset.era; ls("so_era", fEra); switchChannel();
    toast(L("已切换时代") + "：" + L(ERAS.find(e => e[0] === fEra)[1]));
  };
  for (const b of $("modeChips").querySelectorAll("[data-cnt]")) b.onclick = () => {
    if (fCount === b.dataset.cnt) return;
    fCount = b.dataset.cnt; ls("so_cnt", fCount); switchChannel();
    toast(L("已切换为每年") + " " + L(fCount + "选1"));
  };
}

function switchChannel() {
  pausedAfterVote = false;
  S = loadState();
  ROUNDS = buildRounds(S.seed, S.picks);
  if (S.round < 0) S.round = 0;
  sel = null; stopAudio(); juke = false;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);
}

function upd() {
  const r = ROUNDS[S.round], T = THEMES[design];
  const pickedIdx = getPickedIndex(r);
  if (pausedAfterVote) {
    $("saveBtn").disabled = false;
    if (sel != null && sel !== pickedIdx) {
      $("saveBtn").textContent = "🔄 " + L("改选这一部");
    } else {
      $("saveBtn").textContent = S.round + 1 >= ROUNDS.length ? ("🏆 " + L("查看全部结果")) : ("➡️ " + L("继续下一年"));
    }
    return;
  }
  $("saveBtn").textContent = (design === "c" ? "🔏 " : "💾 ") + L(T.confirm);
  $("saveBtn").disabled = !(r && revealed >= r.items.length && sel != null && !saving);
}

async function renderPlay(instant, scrollTrivia = false) {
  timers.forEach(clearTimeout); timers = []; revealed = 0;
  const keepSel = sel; sel = null;
  const T = THEMES[design], r = ROUNDS[S.round];
  ensureTriviaBox().hidden = true;
  if (!r) { $("grid").innerHTML = `<div class="note">${L("当前筛选下暂无作品，请换个地区、类型或时代试试。")}</div>`; return; }

  await fetchYearVotes(curCat, r.y);
  const pickedIdx = getPickedIndex(r);
  const showVotes = pickedIdx != null;
  const totalVotes = r.items.reduce((s, it) => s + (votesMap[`${curCat}_${r.y}_${it.id}`]?.save_count || 0), 0);

  $("yvert").textContent = cnYear(r.y);
  $("year").textContent = r.y;
  $("prog").textContent = (S.round + 1) + " / " + ROUNDS.length;
  $("hint").textContent = L(T.hint);

  const g = $("grid"); g.innerHTML = "";
  r.items.forEach((it, i) => {
    const el = buildCard(it, i, "round", r.y, totalVotes, showVotes);
    g.appendChild(el);
    if (instant) { el.classList.add("show"); revealed++; }
    else timers.push(setTimeout(() => { el.classList.add("show"); revealed++; upd(); }, 130 * (i + 1)));
  });

  if (keepSel != null && keepSel < r.items.length) sel = keepSel;
  else if (pickedIdx != null && pickedIdx < r.items.length) sel = pickedIdx;
  if (sel != null) [...g.children].forEach((c, j) => c.classList.toggle("sel", j === sel));
  if (showVotes && sel != null && r.items[sel]) showTriviaFor(r.items[sel], r.y, scrollTrivia);

  $("jukeBtn").hidden = curCat !== "music";
  $("jukeBtn").textContent = juke ? L("⏹ 停止试听") : L("▶ 连续试听");
  $("fastBtn").textContent = L("⏩ 快进揭晓");
  $("jumpBtn").textContent = L("📅 跳转年份");
  $("newBtn").textContent = L("🔄 重置");

  $("strip").innerHTML = ROUNDS.map((rr, i) =>
    `<button class="sbtn ${i === S.round ? "cur" : ""} ${getPickedIndex(rr) != null ? "done" : ""}" data-i="${i}">${rr.y}${getPickedIndex(rr) != null ? " ✓" : ""}</button>`
  ).join("");
  for (const b of $("strip").children) b.onclick = () => {
    pausedAfterVote = false; S.round = +b.dataset.i; persist(); sel = null; stopAudio(); juke = false; render(false);
  };
  $("covnote").textContent = L("本频道") + " " + ROUNDS.length + " " + L("个年份 · 本年") + " " + r.items.length + " " + L("部候选");
  upd();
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
    <div class="pickrow" data-hy="${p.y}" style="cursor:pointer;">
      <div class="y">${p.y}</div>
      ${p.s.poster ? `<img class="rart loaded" src="${p.s.poster}" alt=""/>` : ""}
      <div class="t"><b>${itemTitle(p.s)}</b><small>${itemCreator(p.s)}</small></div>
      <span style="font-size:12px;opacity:.7;">${curCat === "music" ? "▶" : "🎬"}</span>
    </div>
  `).join("");

  openModal(`
    <h3>☕ ${L("中场休息")} · ${decadeStart}–${decadeEnd} ${L("十年结算")}</h3>
    <div style="margin:6px 0 12px;padding:10px 14px;border-radius:10px;border:1px solid var(--acc);background:rgba(245,158,11,.1);">
      <div style="font-size:12px;opacity:.75;">${L("本十年你的品味称号")}</div>
      <div style="font-size:18px;font-weight:900;color:var(--acc);margin-top:2px;">🏅 ${L(titleTag)}</div>
    </div>
    <div style="max-height:42vh;overflow:auto;">${rowsHtml}</div>
    <div class="controls" style="justify-content:space-between;margin-bottom:0;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn" id="htDmBtn" ${decadePicks.length < 2 ? "disabled" : ""}>⚔️ ${L("先打一局十年小死斗")}</button>
        <button class="btn" id="htCopyBtn">📋 ${L("复制这十年")}</button>
      </div>
      <button class="btn main" id="htNextBtn">${L("继续下一十年")} ➡️</button>
    </div>
  `);

  for (const row of $("mbody").querySelectorAll("[data-hy]")) {
    const p = decadePicks.find(x => x.y === row.dataset.hy);
    if (!p) continue;
    row.onclick = () => {
      if (curCat === "music") { if (playingEl === row) stopAudio(); else playSong(row, p.s); }
      else openTrailer(p.s, p.y);
    };
  }
  $("htNextBtn").onclick = () => { stopAudio(); closeModal(); };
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
  stopAudio(); juke = false; sel = null;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);

  if (view === "play" && [1989, 1999, 2009, 2019].includes(finishedYear)) {
    const dStart = finishedYear - 9;
    const decadePicks = pickList().filter(p => Number(p.y) >= dStart && Number(p.y) <= finishedYear);
    if (decadePicks.length >= 1) {
      setTimeout(() => openHalftimeModal(dStart, finishedYear, decadePicks), 260);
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
  const oldItemId = oldIdx != null ? r.items[oldIdx]?.id : null;
  saving = true; upd();
  $("grid").children[chosen].classList.add("saved");
  playSfx("confirm");
  if (design === "b") { const rc = $("saveBtn").getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top); }

  await sendVote(curCat, r.y, item, oldItemId, false);
  S.picks[r.y] = item.id;
  persist();
  saving = false;
  pausedAfterVote = true;
  toast(L("已留下") + "《" + itemTitle(item) + "》· " + L("点击「继续下一年」进入下一轮"));
  await renderPlay(true, true);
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
    statBox.innerHTML = `<div style="font-size:13px;opacity:.75;">${L("正在生成你的品味鉴定报告...")}</div>`;
    $("picks").appendChild(statBox);

    computeTasteStats(list).then(st => {
      statBox.innerHTML = `
        <div style="font-size:12px;opacity:.72;">${L("专属品味鉴定")}</div>
        <div style="font-size:19px;font-weight:900;color:var(--acc);margin:3px 0 10px;">🏅 ${L(st.title)}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;">
          <span>🇭🇰 ${L("含港量")} <b>${st.regPct.HK}%</b></span>
          <span>🇹🇼 ${L("含台量")} <b>${st.regPct.TW}%</b></span>
          <span>🇨🇳 ${L("含陆量")} <b>${st.regPct.CN}%</b></span>
          ${st.regPct.MO ? `<span>🇲🇴 ${L("含澳量")} <b>${st.regPct.MO}%</b></span>` : ""}
        </div>
        <div style="margin-top:8px;font-size:13px;">
          🌍 ${L("全网大众同步率")}：<b>${st.syncPct != null ? st.syncPct + "%" : "--"}</b>
          <span style="opacity:.75;margin-left:6px;">(${L(st.syncLabel)})</span>
        </div>
      `;
    });
  }

  list.forEach(p => {
    const row = document.createElement("div"); row.className = "pickrow";
    row.innerHTML = `<div class="y">${p.y}</div><img class="rart" alt=""/><div class="t"><b>${itemTitle(p.s)}</b><small>${itemCreator(p.s)}</small></div><button class="play">${curCat === "music" ? "▶" : "🎬"}</button><span class="glob"></span>`;
    const img = row.querySelector(".rart");
    if (p.s.poster) { img.src = p.s.poster; img.classList.add("loaded"); }
    row.onclick = () => { if (curCat === "music") { if (playingEl === row) stopAudio(); else playSong(row, p.s); } else openTrailer(p.s, p.y); };
    $("picks").appendChild(row);
  });
  if (!list.length) $("picks").innerHTML = `<div class="note">${L("还没有留下任何作品。")}</div>`;
  $("shareBtn").textContent = L("📋 复制分享文本");
  $("posterBtn").textContent = L("📥 生成 9:16 鉴定海报");
  $("dmBtn").textContent = L("⚔️ 死斗模式");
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
        <div style="font-size:12px;opacity:.75;">⚔️ ${L("好友隔空 Battle 战果")}</div>
        <div style="font-size:20px;font-weight:900;color:var(--acc2);margin:4px 0;">${L("默契度")} ${rate}% (${matched}/${compared} ${L("年一致")})</div>
        <div style="font-size:13.5px;margin-bottom:8px;">${L(verdict)}</div>
        <button class="btn" id="copyBattleResBtn" style="padding:7px 12px;font-size:12.5px;">📋 ${L("复制战果回复好友")}</button>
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

  $("dmTitle").textContent = `${L("死斗模式")} · ${L(stageText)}`;
  $("dmNote").innerHTML = `${L("第")} ${doneMatches + 1} / ${totalMatches} ${L("场对决")} · ${L("还剩")} ${pool.length} ${L("个")}<div class="vbar" style="max-width:340px;margin-top:8px;"><div class="vtrack"><div class="vfill" style="width:${Math.round((doneMatches / totalMatches) * 100)}%"></div></div></div>`;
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
    playSfx("win");
    await sendVote(curCat, p.y, p.s, null, true);
    $("champCard").innerHTML = `<div class="pickrow"><div class="y">${p.y}</div><img class="rart" alt=""/><div class="t"><b>${itemTitle(p.s)}</b><small>${itemCreator(p.s)}</small></div></div>`;
    const img = $("champCard").querySelector(".rart");
    if (p.s.poster) { img.src = p.s.poster; img.classList.add("loaded"); }
    if (design === "b") burst(innerWidth / 2, innerHeight / 2);
  } else $("champCard").innerHTML = "";
  $("champPosterBtn").textContent = L("📥 导出冠军海报 (PNG)");
  $("backBtn").textContent = S.round < ROUNDS.length ? L("↩ 继续下一十年") : L("↩ 返回名单");
  $("dmAgainBtn").textContent = L("⚔️ 再来一次");
}

function render(instant) {
  renderNav(); renderMast(); renderFilters();
  for (const v of ["play", "result", "dm", "champ"]) $(v).hidden = (v !== view);
  if (view === "play") renderPlay(instant);
  else if (view === "result") renderResult();
  else if (view === "dm") renderDM();
  else renderChamp();
}

function openWelcomeModal() {
  let tmpCat = curCat, tmpEra = fEra, tmpCnt = fCount;
  const catIcons = { music:"🎵", movie:"🎬", tv:"📺", animation:"🎨" };
  const catCards = CATS.map(c => `
    <button class="wcard ${c.id === tmpCat ? "on" : ""}" data-wcat="${c.id}" style="text-align:center;padding:10px 6px;">
      <div style="font-size:20px;margin-bottom:2px;">${catIcons[c.id]}</div>
      <b>${uiLang === "tw" ? c.tc : c.sc}</b>
    </button>
  `).join("");
  const eraCards = ERAS.map(([k, n]) => `
    <button class="wcard ${k === tmpEra ? "on" : ""}" data-wera="${k}">
      <b>${L(n)}</b>
      <small>${k === "all" ? L("从1980走到2026完整朝圣") : (k === "8090" ? L("港台黄金年代与大陆摇滚初啼") : (k === "0015" ? L("华语乐坛神仙打架与经典剧集") : L("近期爆款热歌、院线大片与国漫")))}</small>
    </button>
  `).join("");
  openModal(`
    <h3>🚀 ${L("欢迎来到「只能留一个」")}</h3>
    <div class="note">${L("先选你想挑战的类型、时代与赛制，全网实时统计票数，选完还能开启 1v1 死斗！")}</div>
    <div style="font-size:12px;opacity:.7;margin-top:8px;">1. ${L("选择分类")}</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0 12px;">${catCards}</div>
    <div style="font-size:12px;opacity:.7;">2. ${L("选择时代")}</div>
    <div class="welcome-grid" style="margin:8px 0 14px;">${eraCards}</div>
    <div class="controls" style="justify-content:space-between;margin-bottom:0;">
      <div style="display:flex;gap:8px;">
        <button class="fchip ${tmpCnt === "10" ? "on" : ""}" id="wCnt10">${L("10选1 (完整)")}</button>
        <button class="fchip ${tmpCnt === "5" ? "on" : ""}" id="wCnt5">${L("5选1 (极速盲盒)")}</button>
      </div>
      <button class="btn main" id="wStartBtn">${L("开始挑战 ➡️")}</button>
    </div>
  `);
  for (const b of $("mbody").querySelectorAll("[data-wcat]")) b.onclick = () => {
    tmpCat = b.dataset.wcat;
    $("mbody").querySelectorAll("[data-wcat]").forEach(x => x.classList.toggle("on", x === b));
  };
  for (const b of $("mbody").querySelectorAll("[data-wera]")) b.onclick = () => {
    tmpEra = b.dataset.wera;
    $("mbody").querySelectorAll("[data-wera]").forEach(x => x.classList.toggle("on", x === b));
  };
  $("wCnt10").onclick = () => { tmpCnt = "10"; $("wCnt10").classList.add("on"); $("wCnt5").classList.remove("on"); };
  $("wCnt5").onclick = () => { tmpCnt = "5"; $("wCnt5").classList.add("on"); $("wCnt10").classList.remove("on"); };
  $("wStartBtn").onclick = () => {
    curCat = tmpCat; fEra = tmpEra; fCount = tmpCnt;
    fRegion = "all"; fGenre = "all";
    ls("so_cat", curCat); ls("so_era", fEra); ls("so_cnt", fCount);
    closeModal(); switchChannel();
  };
}

async function openRankings(tab = curRankTab) {
  curRankTab = tab;
  const cl = sb();
  const tabsHtml = `
    <div class="rank-tabs">
      <button class="rtab ${tab === "save" ? "on" : ""}" onclick="openRankings('save')">📊 ${L("年度保留总榜")}</button>
      <button class="rtab ${tab === "dm" ? "on" : ""}" onclick="openRankings('dm')">⚔️ ${L("终极死斗冠军榜")}</button>
    </div>`;

  if (!cl) { openModal(`<h3>🏆 ${L("全球排行榜")}</h3>${tabsHtml}<div class="note">${L("请先在 app.js 填入 Supabase 密钥。")}</div>`); return; }
  openModal(`<h3>🏆 ${L("全球排行榜")}</h3>${tabsHtml}<div class="note">${L("正在加载全球真实投票...")}</div>`);

  let q = cl.from("work_votes").select("*").eq("category", curCat);
  if (fRegion !== "all") q = q.eq("region", fRegion);
  if (tab === "dm") q = q.gt("dm_wins", 0).order("dm_wins", { ascending: false }).order("save_count", { ascending: false }).limit(25);
  else q = q.order("save_count", { ascending: false }).limit(25);

  const { data, error } = await q;
  if (error) { $("mbody").innerHTML = `<h3>🏆 ${L("全球排行榜")}</h3>${tabsHtml}<div class="note">❌ ${error.message}</div>`; return; }

  const rows = (data || []).map((it, idx) => {
    const meta = ITEMS_BY_ID[it.item_id];
    const title = meta ? itemTitle(meta) : L(it.title);
    const poster = meta?.poster || "";
    const stat = tab === "dm"
      ? `🏆 ${it.dm_wins} ${L("冠")} · ${it.save_count} ${L("票")}`
      : `🌍 ${it.save_count} ${L("票")}${it.dm_wins ? ` · 🏆 ${it.dm_wins}` : ""}`;
    return `
      <div class="pickrow" data-rid="${it.item_id}" data-ry="${it.year}" style="cursor:pointer">
        <div class="y">#${idx + 1} · ${it.year}</div>
        ${poster ? `<img class="rart loaded" src="${poster}" alt=""/>` : ""}
        <div class="t"><b>${title}</b><small>${L((REGIONS.find(r => r[0] === it.region) || ["", it.region])[1])}</small></div>
        <div class="glob">${stat}</div>
      </div>`;
  }).join("");

  const emptyMsg = tab === "dm" ? L("暂无死斗冠军记录，快去通关一局死斗模式成为首位记录者！") : L("暂无投票，快去投下第一票！");
  $("mbody").innerHTML = `<h3>🏆 ${L("全球排行榜")}</h3>${tabsHtml}${rows || `<div class="note">${emptyMsg}</div>`}`;

  for (const row of $("mbody").querySelectorAll("[data-rid]")) {
    const meta = ITEMS_BY_ID[row.dataset.rid];
    if (!meta) continue;
    row.onclick = () => {
      if (curCat === "music") { if (playingEl === row) stopAudio(); else playSong(row, meta); }
      else openTrailer(meta, row.dataset.ry);
    };
  }
}
window.openRankings = openRankings;

function openJump() {
  const btns = ROUNDS.map((rr, i) => `<button class="ybtn ${i === S.round ? "cur" : ""} ${getPickedIndex(rr) != null ? "done" : ""}" data-i="${i}">${rr.y}</button>`).join("");
  openModal(`<h3>📅 ${L("选择年份")}</h3><div class="ygrid">${btns}</div>`);
  for (const b of $("mbody").querySelectorAll(".ybtn")) b.onclick = () => {
    pausedAfterVote = false; S.round = +b.dataset.i; persist(); sel = null; stopAudio(); closeModal(); render(false);
  };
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

  ctx.strokeStyle = pal.border; ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1008, 1848);

  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const catName = uiLang === "tw" ? catMeta.tc : catMeta.sc;
  const eraMeta = ERAS.find(e => e[0] === fEra) || ERAS[0];

  ctx.fillStyle = pal.ac; ctx.font = "bold 34px sans-serif";
  ctx.fillText(`${L("只能留一个")} · ${catName}`, 76, 114);
  ctx.fillStyle = pal.muted; ctx.font = "26px sans-serif";
  ctx.fillText(`${L(THEMES[design].label)} · ${eraMeta[2]}–${eraMeta[3]} · ${L(fCount + "选1")}`, 76, 158);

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

  const bars = [
    [L("含港量"), stats.regPct.HK, pal.ac],
    [L("含台量"), stats.regPct.TW, pal.ac2],
    [L("含陆量"), stats.regPct.CN, "#10b981"]
  ];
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

  const step = Math.max(1, Math.floor(list.length / 16));
  const picksShow = list.filter((_, i) => i % step === 0).slice(0, 16);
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
    <h3>📥 ${L("9:16 竖版鉴定海报已生成")}</h3>
    <div class="note">${L("手机端请长按下方图片保存到相册，电脑端可点击下方按钮下载：")}</div>
    <div style="text-align:center;margin:10px 0;">
      <img src="${dataUrl}" alt="poster" style="max-height:54vh;max-width:100%;border-radius:12px;border:1px solid var(--acc);"/>
    </div>
    <div class="controls center" style="margin-bottom:0;">
      <a class="btn main" href="${dataUrl}" download="saveone-${curCat}-9x16.png">📥 ${L("下载高清长图 (PNG)")}</a>
    </div>
  `);
}

function fallbackCopy(t) { const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); toast(L("已复制")); }
function copyText(t) { navigator.clipboard?.writeText(t).then(() => toast(L("已复制"))).catch(() => fallbackCopy(t)) || fallbackCopy(t); }

$("saveBtn").onclick = doSave;
$("fastBtn").onclick = () => { timers.forEach(clearTimeout); timers = []; [...$("grid").children].forEach(c => c.classList.add("show")); revealed = $("grid").children.length; upd(); };
$("jumpBtn").onclick = openJump;
$("jukeBtn").onclick = () => {
  if (muted) { toast(L("当前已静音，点右上角 🔇 开启声音")); return; }
  if (juke) { juke = false; stopAudio(); $("jukeBtn").textContent = L("▶ 连续试听"); }
  else { juke = true; $("jukeBtn").textContent = L("⏹ 停止试听"); jukePlay(0); }
};
$("newBtn").onclick = () => { if (confirm(L("清空本频道进度，重新开始？"))) { pausedAfterVote = false; S = { round: 0, picks: {}, seed: Math.floor(Math.random() * 100000) }; persist(); ROUNDS = buildRounds(S.seed, S.picks); sel = null; juke = false; stopAudio(); view = "play"; render(false); } };
$("shareBtn").onclick = () => copyText("【" + L("只能留一个") + "】" + L("我的选择：") + "\n" + pickList().map(p => p.y + " 《" + itemTitle(p.s) + "》").join("\n"));
$("posterBtn").onclick = () => exportSharePoster(null);
$("champPosterBtn").onclick = () => exportSharePoster(dmChampion);
$("againBtn").onclick = () => { pausedAfterVote = false; S = { round: 0, picks: {}, seed: Math.floor(Math.random() * 100000) }; persist(); ROUNDS = buildRounds(S.seed, S.picks); sel = null; view = "play"; render(false); };
$("dmBtn").onclick = () => { pausedAfterVote = false; stopAudio(); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("dmNavBtn").onclick = () => {
  const list = pickList();
  if (list.length < 2) { toast(L("请至少先在 2 个年份留下作品，再开启死斗模式！")); return; }
  pausedAfterVote = false; stopAudio(); pool = list; dmTotal = pool.length; view = "dm"; render(false);
};
$("dmAgainBtn").onclick = () => { stopAudio(); pool = pickList(); dmTotal = pool.length; view = "dm"; render(false); };
$("backBtn").onclick = () => { stopAudio(); view = S.round < ROUNDS.length ? "play" : "result"; render(false); };
$("rankBtn").onclick = () => openRankings("save");
$("langBtn").onclick = () => {
  if (uiLang === "cn") { if (!window.OpenCC) { toast("繁体组件加载中，请稍后再试"); return; } uiLang = "tw"; }
  else uiLang = "cn";
  ls("so_lang", uiLang); render(true);
};
$("muteBtn").onclick = () => {
  muted = !muted; au.muted = muted; ls("so_mute", muted ? "1" : "0");
  if (muted) { juke = false; stopAudio(); if (view === "play") $("jukeBtn").textContent = L("▶ 连续试听"); }
  renderNav();
};
$("mclose").onclick = closeModal; $("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeModal(); return; }
  if (!$("modal").hidden || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

  if (view === "play") {
    const cards = [...$("grid").children];
    if (e.key >= "1" && e.key <= "9") {
      const idx = Number(e.key) - 1;
      if (cards[idx]) cards[idx].click();
    } else if (e.key === "0") {
      if (cards[9]) cards[9].click();
    } else if (e.key === "Enter") {
      if (!$("saveBtn").disabled) $("saveBtn").click();
    } else if (e.key === " " && curCat === "music") {
      e.preventDefault();
      if (sel != null && cards[sel]) {
        const it = ROUNDS[S.round]?.items[sel];
        if (it) { if (playingEl === cards[sel]) stopAudio(); else playSong(cards[sel], it); }
      }
    } else if (e.key === "ArrowLeft") {
      if (S.round > 0) { pausedAfterVote = false; S.round--; persist(); sel = null; stopAudio(); render(false); }
    } else if (e.key === "ArrowRight") {
      if (S.round + 1 < ROUNDS.length) { pausedAfterVote = false; S.round++; persist(); sel = null; stopAudio(); render(false); }
    }
  } else if (view === "dm") {
    const cards = [...$("dmGrid").children];
    if (e.key === "1" || e.key === "ArrowLeft") { if (cards[0]) cards[0].click(); }
    else if (e.key === "2" || e.key === "ArrowRight") { if (cards[1]) cards[1].click(); }
  }
});

function openBattleIntroModal() {
  const catMeta = CATS.find(c => c.id === curCat) || CATS[0];
  const sampleYears = Object.keys(FRIEND_BATTLE.picks).sort().slice(0, 3);
  const teaser = sampleYears.map(y => {
    const it = ITEMS_BY_ID[FRIEND_BATTLE.picks[y]];
    return it ? `<li>${y}：《${itemTitle(it)}》</li>` : "";
  }).join("");

  openModal(`
    <h3>⚔️ ${L("好友向你发起了品味 Battle！")}</h3>
    <div class="note">${L("挑战赛道")}：<b>${uiLang === "tw" ? catMeta.tc : catMeta.sc}</b> · ${Object.keys(FRIEND_BATTLE.picks).length} ${L("个年份已就位")}</div>
    <ul style="margin:10px 0 14px 18px;font-size:13.5px;line-height:1.8;">${teaser}</ul>
    <div class="controls" style="justify-content:flex-end;margin-bottom:0;">
      <button class="btn" id="btKeepBtn">${L("保留我现有进度对比")}</button>
      <button class="btn main" id="btFreshBtn">${L("全新开局接招")} ➡️</button>
    </div>
  `);
  $("btKeepBtn").onclick = () => closeModal();
  $("btFreshBtn").onclick = () => {
    pausedAfterVote = false;
    S = { round: 0, picks: {}, seed: FRIEND_BATTLE.seed || Math.floor(Math.random() * 100000) };
    persist(); ROUNDS = buildRounds(S.seed, S.picks); sel = null;
    closeModal(); view = "play"; render(false);
  };
}

(async () => {
  try {
    const tr = await fetch("./data/trivia.json?v=15", { cache: "no-store" });
    if (tr.ok) TRIVIA = await tr.json();
  } catch {}
  for (const c of CATS) {
    try {
      const r = await fetch(`./data/${c.id}.json?v=15`, { cache: "no-store" });
      if (r.ok) {
        CATALOGS[c.id] = await r.json();
        Object.values(CATALOGS[c.id]).flat().forEach(it => { ITEMS_BY_ID[it.id] = it; });
      }
    } catch {}
  }

  if (FRIEND_BATTLE) {
    curCat = FRIEND_BATTLE.cat; fEra = FRIEND_BATTLE.era; fCount = FRIEND_BATTLE.cnt;
    fRegion = "all"; fGenre = "all";
  }

  S = loadState();
  if (FRIEND_BATTLE?.seed) S.seed = FRIEND_BATTLE.seed;
  ROUNDS = buildRounds(S.seed, S.picks);
  if (S.round < 0) S.round = 0;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);

  if (FRIEND_BATTLE) {
    openBattleIntroModal();
  } else if (!ls("so_welcomed_v2")) {
    ls("so_welcomed_v2", "1");
    openWelcomeModal();
  }
})();
