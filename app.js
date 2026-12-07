const SUPABASE_URL = "https://jkxfhyirscneiddbbkvc.supabase.co".trim();
const SUPABASE_ANON_KEY = "sb_publishable_h0cFGsEE1YdYMdKwTx4U6g_qXHPF2Zg".trim();

const CATS = [
  { id: "music", sc: "中文歌", tc: "中文歌", mark: "音", emojis: ["🎤","🎧","🎸","🎹","🎷","🥁","🎻","📻","💿","🎶"] },
  { id: "movie", sc: "华语电影", tc: "華語電影", mark: "影", emojis: ["🎬","🎞️","📽️","🍿","🎭","🏮","🗡️","🌃","🎥","🌟"] },
  { id: "tv", sc: "华语影视", tc: "華語影視", mark: "剧", emojis: ["📺","🎭","🏯","🔍","💞","📜","✨","🎙️","🏙️","🎬"] },
  { id: "animation", sc: "华语动画", tc: "華語動畫", mark: "漫", emojis: ["🎨","🐉","🦊","✨","🚀","🐼","🏮","⚡","🖌️","🌟"] }
];

const THEMES = {
  a: { label:"留声档案", short:"留声", en:"ARCHIVE", dot:"#d9482b", tag:"万千经典 · 只留一部", hint:"十选一入档案柜。点左上角试听或看预告，点封面选中后再点下方确认。", confirm:"留下这一年", result:"你的年度档案", champ:"🏆", vs:"针锋相对 · 点谁谁留" },
  b: { label:"霓虹夜赛", short:"霓虹", en:"NEON ARENA", dot:"#25e8ff", tag:"群星争鸣 · 强者留名", hint:"10 进 1 淘汰赛。试听、看预告、锁定、晋级——手别抖。", confirm:"锁定独苗", result:"幸存者名单", champ:"👑", vs:"VS · 点击你想留下的那一个" },
  c: { label:"水墨年鉴", short:"水墨", en:"INK ALMANAC", dot:"#bf2c26", tag:"岁序更替 · 一印落定", hint:"一年十选，择一而留。点选册页，钤印为定。", confirm:"钤印 · 留", result:"你的岁选长卷", champ:"🏮", vs:"对 · 二者择一，落子无悔" }
};

const REGIONS = [["all","全部"],["CN","大陆"],["HK","香港"],["TW","台湾"],["MO","澳门"]];
const GENRES_BY_CAT = {
  music: [["all","全部"],["mandopop","国语"],["cantopop","粤语"],["hokkien","闽南/方言"],["rock_folk","摇滚/民谣"]],
  movie: [["all","全部"],["drama","剧情"],["comedy","喜剧"],["action","动作/武侠"],["romance","爱情"],["scifi","科幻/奇幻"]],
  tv: [["all","全部"],["costume","古装/武侠"],["modern","都市/偶像"],["crime","悬疑/罪案"],["family","家庭/喜剧"]],
  animation: [["all","全部"],["ani_movie","动画电影"],["ani_series","动画剧集"]]
};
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

function stateKey() { return `so_v3_${curCat}_${fRegion}_${fGenre}`; }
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
  return Object.keys(catData).sort().map(y => ({
    y,
    items: (catData[y] || []).filter(it => (fRegion === "all" || it.region === fRegion) && (fGenre === "all" || it.genre === fGenre))
  })).filter(r => r.items.length > 0);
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
      if (S.picks[r.y] != null) showTriviaFor(it, r.y);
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
  $("footLine").textContent = L("只能留一个") + " · 1980–2026 · " + (sb() ? L("已连接全球实时投票") : L("本地模式"));
}

function renderMast() {
  const T = THEMES[design], catMeta = CATS.find(c => c.id === curCat);
  const catName = uiLang === "tw" ? catMeta.tc : catMeta.sc;
  $("mast").innerHTML = `<div class="mname">${brandHTML()}</div><div class="mtag">${L(T.tag)} · ${catName}</div><div class="mbadge">${L(T.label)} · ${T.en} · 1980–2026</div>`;
  document.title = L("只能留一个") + " · " + catName + " 1980–2026";
  document.documentElement.lang = uiLang === "tw" ? "zh-Hant" : "zh-CN";
}

function renderFilters() {
  $("regionLabel").textContent = L("地区");
  $("genreLabel").textContent = L("类型");
  $("regionChips").innerHTML = REGIONS.map(([k, n]) => `<button class="fchip ${k === fRegion ? "on" : ""}" data-k="${k}">${L(n)}</button>`).join("");
  $("genreChips").innerHTML = (GENRES_BY_CAT[curCat] || []).map(([k, n]) => `<button class="fchip ${k === fGenre ? "on" : ""}" data-k="${k}">${L(n)}</button>`).join("");
  for (const b of $("regionChips").children) b.onclick = () => { if (fRegion === b.dataset.k) return; fRegion = b.dataset.k; switchChannel(); };
  for (const b of $("genreChips").children) b.onclick = () => { if (fGenre === b.dataset.k) return; fGenre = b.dataset.k; switchChannel(); };
}

function switchChannel() {
  pausedAfterVote = false;
  ROUNDS = buildRounds(); S = loadState(); sel = null; stopAudio(); juke = false;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);
}

function upd() {
  const r = ROUNDS[S.round], T = THEMES[design];
  const pickedIdx = r ? S.picks[r.y] : null;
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
  if (!r) { $("grid").innerHTML = `<div class="note">${L("当前筛选下暂无作品，请换个地区或类型试试。")}</div>`; return; }

  await fetchYearVotes(curCat, r.y);
  const pickedIdx = S.picks[r.y];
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
    `<button class="sbtn ${i === S.round ? "cur" : ""} ${S.picks[rr.y] != null ? "done" : ""}" data-i="${i}">${rr.y}${S.picks[rr.y] != null ? " ✓" : ""}</button>`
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
  stopAudio(); juke = false; sel = null;
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);
}

async function doSave() {
  const r = ROUNDS[S.round];
  if (pausedAfterVote && sel === S.picks[r.y]) {
    advanceRound();
    return;
  }
  if (saving) return;
  const chosen = sel, item = r.items[chosen], oldIdx = S.picks[r.y];
  const oldItemId = oldIdx != null ? r.items[oldIdx]?.id : null;
  saving = true; upd();
  $("grid").children[chosen].classList.add("saved");
  if (design === "b") { const rc = $("saveBtn").getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top); }

  await sendVote(curCat, r.y, item, oldItemId, false);
  S.picks[r.y] = chosen;
  persist();
  saving = false;
  pausedAfterVote = true;
  toast(L("已留下") + "《" + itemTitle(item) + "》· " + L("点击「继续下一年」进入下一轮"));
  await renderPlay(true, true);
}

function pickList() {
  return ROUNDS.filter(r => S.picks[r.y] != null && r.items[S.picks[r.y]]).map(r => ({ y: r.y, s: r.items[S.picks[r.y]] }));
}

function renderResult() {
  const T = THEMES[design], list = pickList();
  $("rTitle").textContent = L(T.result);
  $("rNote").textContent = L("已留") + " " + list.length + " / " + ROUNDS.length + " " + L("年") + (curCat === "music" ? " · " + L("点行可试听") : " · " + L("点行可看预告"));
  $("picks").innerHTML = "";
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
  $("posterBtn").textContent = L("📥 导出分享海报");
  $("dmBtn").textContent = L("⚔️ 死斗模式");
  $("dmBtn").disabled = list.length < 2;
  $("againBtn").textContent = L("🔄 重新挑战");
}

function renderDM() {
  dmLock = false;
  $("dmTitle").textContent = L("死斗模式 · 只能活一个");
  $("dmNote").textContent = L("还剩") + " " + pool.length + " " + L("个");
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
      const other = k === i ? j : i;
      el.classList.add("win"); g.children[k === i ? 1 : 0].classList.add("lose");
      setTimeout(() => {
        pool.splice(other, 1);
        if (pool.length <= 1) { view = "champ"; render(false); } else renderDM();
      }, 340);
    };
    g.appendChild(el);
  });
}

async function renderChamp() {
  const T = THEMES[design]; $("cup").textContent = T.champ; $("champTitle").textContent = L("唯一的幸存者");
  const p = pool[0]; dmChampion = p;
  if (p) {
    await sendVote(curCat, p.y, p.s, null, true);
    $("champCard").innerHTML = `<div class="pickrow"><div class="y">${p.y}</div><img class="rart" alt=""/><div class="t"><b>${itemTitle(p.s)}</b><small>${itemCreator(p.s)}</small></div></div>`;
    const img = $("champCard").querySelector(".rart");
    if (p.s.poster) { img.src = p.s.poster; img.classList.add("loaded"); }
    if (design === "b") burst(innerWidth / 2, innerHeight / 2);
  } else $("champCard").innerHTML = "";
  $("champPosterBtn").textContent = L("📥 导出冠军海报 (PNG)");
  $("backBtn").textContent = L("↩ 返回名单");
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
      <div class="pickrow" style="cursor:default">
        <div class="y">#${idx + 1} · ${it.year}</div>
        ${poster ? `<img class="rart loaded" src="${poster}" alt=""/>` : ""}
        <div class="t"><b>${title}</b><small>${L((REGIONS.find(r => r[0] === it.region) || ["", it.region])[1])}</small></div>
        <div class="glob">${stat}</div>
      </div>`;
  }).join("");

  const emptyMsg = tab === "dm" ? L("暂无死斗冠军记录，快去通关一局死斗模式成为首位记录者！") : L("暂无投票，快去投下第一票！");
  $("mbody").innerHTML = `<h3>🏆 ${L("全球排行榜")}</h3>${tabsHtml}${rows || `<div class="note">${emptyMsg}</div>`}`;
}
window.openRankings = openRankings;

function openJump() {
  const btns = ROUNDS.map((rr, i) => `<button class="ybtn ${i === S.round ? "cur" : ""} ${S.picks[rr.y] != null ? "done" : ""}" data-i="${i}">${rr.y}</button>`).join("");
  openModal(`<h3>📅 ${L("选择年份")}</h3><div class="ygrid">${btns}</div>`);
  for (const b of $("mbody").querySelectorAll(".ybtn")) b.onclick = () => {
    pausedAfterVote = false; S.round = +b.dataset.i; persist(); sel = null; stopAudio(); closeModal(); render(false);
  };
}

function exportSharePoster(champ) {
  const list = pickList(), top = champ || list[0];
  const cv = document.createElement("canvas"); cv.width = 900; cv.height = 580;
  const ctx = cv.getContext("2d");
  const bg = design === "c" ? "#f4efe3" : (design === "b" ? "#05060e" : "#17110a");
  const fg = design === "c" ? "#26221c" : "#f4e8d2";
  const ac = design === "b" ? "#25e8ff" : (design === "c" ? "#bf2c26" : "#c9a227");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 900, 580);
  ctx.fillStyle = ac; ctx.font = "bold 26px sans-serif";
  ctx.fillText(`${L("只能留一个")} · ${L(THEMES[design].label)} (1980–2026)`, 44, 58);
  if (top) {
    ctx.fillStyle = fg; ctx.font = "bold 44px sans-serif";
    ctx.fillText(`《${itemTitle(top.s)}》`, 44, 140);
    ctx.font = "22px sans-serif"; ctx.fillStyle = ac;
    ctx.fillText(`${top.y} · ${itemCreator(top.s)}`, 44, 184);
  }
  ctx.fillStyle = fg; ctx.font = "18px sans-serif";
  list.slice(0, 10).forEach((p, idx) => {
    ctx.fillText(`${p.y}  《${itemTitle(p.s)}》`, 44 + (idx % 2) * 420, 260 + Math.floor(idx / 2) * 48);
  });
  const a = document.createElement("a"); a.download = `saveone-${curCat}.png`; a.href = cv.toDataURL("image/png"); a.click();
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
$("newBtn").onclick = () => { if (confirm(L("清空本频道进度，重新开始？"))) { pausedAfterVote = false; S = { round: 0, picks: {} }; persist(); sel = null; juke = false; stopAudio(); view = "play"; render(false); } };
$("shareBtn").onclick = () => copyText("【" + L("只能留一个") + "】" + L("我的选择：") + "\n" + pickList().map(p => p.y + " 《" + itemTitle(p.s) + "》").join("\n"));
$("posterBtn").onclick = () => exportSharePoster(null);
$("champPosterBtn").onclick = () => exportSharePoster(dmChampion);
$("againBtn").onclick = () => { pausedAfterVote = false; S = { round: 0, picks: {} }; persist(); sel = null; view = "play"; render(false); };
$("dmBtn").onclick = () => { pausedAfterVote = false; stopAudio(); pool = pickList(); view = "dm"; render(false); };
$("dmNavBtn").onclick = () => {
  const list = pickList();
  if (list.length < 2) { toast(L("请至少先在 2 个年份留下作品，再开启死斗模式！")); return; }
  pausedAfterVote = false; stopAudio(); pool = list; view = "dm"; render(false);
};
$("dmAgainBtn").onclick = () => { stopAudio(); pool = pickList(); view = "dm"; render(false); };
$("backBtn").onclick = () => { stopAudio(); view = "result"; render(false); };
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
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

(async () => {
  try {
    const tr = await fetch("./data/trivia.json?v=6", { cache: "no-store" });
    if (tr.ok) TRIVIA = await tr.json();
  } catch {}
  for (const c of CATS) {
    try {
      const r = await fetch(`./data/${c.id}.json?v=6`, { cache: "no-store" });
      if (r.ok) {
        CATALOGS[c.id] = await r.json();
        Object.values(CATALOGS[c.id]).flat().forEach(it => { ITEMS_BY_ID[it.id] = it; });
      }
    } catch {}
  }
  ROUNDS = buildRounds();
  S = loadState();
  view = S.round >= ROUNDS.length ? "result" : "play";
  render(false);
})();
