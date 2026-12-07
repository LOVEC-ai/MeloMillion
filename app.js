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
let curCat = ls("so_cat") || "music";
let fRegion = "all", fGenre = "all";
let fEra = ls("so_era") || "all";
let fCount = ls("so_cnt") || "10";
let CATALOGS = {}, ITEMS_BY_ID = {}, TRIVIA = {};
let ROUNDS = [], S = null, sel = null, revealed = 0, timers = [], pausedAfterVote = false, view = "play", pool = [], saving = false, dmLock = false;
let votesMap = {}, dmChampion = null, curRankTab = "save";
let au = new Audio(), playingEl = null, juke = false, jukeTimer = null, _sb = null;
au.muted = muted; au.onended = () => stopAudio();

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

  if (TRIVIA[it.id]) {
    box.innerHTML = `<div class="tb-head">💡 ${L("作品冷知识")} · 《${itemTitle(it)}》</div><div>${L(TRIVIA[it.id])}</div>`;
  } else {
    box.innerHTML = `<div class="tb-head">💡 《${itemTitle(it)}》(${year})</div><div style="opacity:.8">${itemCreator(it) ? `${L("主创/演唱")}：${itemCreator(it)} · ` : ""}${L("经典代表作之一")}</div>`;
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
  try {
    const q = encodeURIComponent(`${it.sc} ${(it.creator || "").split("/")[0].trim()}`);
    const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=TW&entity=song&limit=3`);
    const json = await res.json();
    const hit = json.results?.find(r => r.previewUrl);
    if (hit) { it.previewUrl = hit.previewUrl; return start(hit.previewUrl); }
  } catch {}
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
  const catMeta = CATS.find(c => c.id === curCat);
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
      <span class="rtag">${L(regLabel)}</span>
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
  const catMeta = CATS.find(c => c.id === curCat);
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
  const T = THEMES[design], catMeta = CATS.find(c => c.id === curCat);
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
    row.innerHTML = `<span class="flabel" id="modeLabel">模式</span><div class="fchips" id="modeChips"></div>`;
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
  $("modeChips").innerHTML = eraBtns + `<span class="fsep">|</span>` + cntBtns;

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

function advanceRound() {
  pausedAfterVote = false;
  S.round++;
  persist();
  stop
