const SUPABASE_URL = "https://jkxfhyirscneiddbbkvc.supabase.co/rest/v1/".trim();
const SUPABASE_ANON_KEY = "sb_publishable_h0cFGsEE1YdYMdKwTx4U6g_qXHPF2Zg".trim();

const START_YEAR = 1980;
const END_YEAR = 2026;

const I18N = {
  sc: {
    brand: "只能留一个", music: "中文歌", movie: "华语电影", tv: "华语影视", animation: "华语动画",
    rankings: "全球排行榜", deathmatch: "终极淘汰赛", regionLabel: "地区赛道", genreLabel: "流派/类型",
    skipToYear: "跳转年份", prevYear: "上一年", nextYear: "下一年",
    selectYearTitle: "选择年份 (1980–2026)",
    yearHint: "绿框 = 你已投票保留；右上角黄点 = 当前已有数据的年份",
    prompt: "如果这一年只能保留一部作品，你会救下哪一个？",
    savedTag: "已保留", votesUnit: "票",
    allRegion: "全部 (同台竞技)", CN: "中国大陆", HK: "香港", TW: "台湾", MO: "澳门",
    trailerBtn: "预告", listenBtn: "试听",
    noDataYear: "当前年份的数据将在第 4 步统一装入（目前可先点击带黄点的年份测试）。",
    goAvailable: "前往已有数据的年份",
    dmNeedMore: "请至少先在 2 个不同年份投票保留作品，再开启终极淘汰赛！",
    dmChampion: "🏆 你的终极唯一保留", dmRestart: "再战一轮", dmDownload: "📥 导出分享海报 (PNG)",
    liveBanner: "🟢 已连接 Supabase 全球真实投票数据库",
    needSbBanner: "🟡 尚未填入 Supabase 密钥：请编辑 app.js 第 4–5 行以开启全球真实投票",
    dataStarterNote: "（第 3 步测试版）",
    resetLocal: "🔄 清空我本地记录"
  },
  tc: {
    brand: "只能留一個", music: "中文歌", movie: "華語電影", tv: "華語影視", animation: "華語動畫",
    rankings: "全球排行榜", deathmatch: "終極淘汰賽", regionLabel: "地區賽道", genreLabel: "流派/類型",
    skipToYear: "跳轉年份", prevYear: "上一年", nextYear: "下一年",
    selectYearTitle: "選擇年份 (1980–2026)",
    yearHint: "綠框 = 你已投票保留；右上角黃點 = 目前已有數據的年份",
    prompt: "如果這一年只能保留一部作品，你會救下哪一個？",
    savedTag: "已保留", votesUnit: "票",
    allRegion: "全部 (同台競技)", CN: "中國大陸", HK: "香港", TW: "台灣", MO: "澳門",
    trailerBtn: "預告", listenBtn: "試聽",
    noDataYear: "目前年份的數據將在第 4 步統一裝入（現可先點擊帶黃點的年份測試）。",
    goAvailable: "前往已有數據的年份",
    dmNeedMore: "請至少先在 2 個不同年份投票保留作品，再開啟終極淘汰賽！",
    dmChampion: "🏆 你的終極唯一保留", dmRestart: "再戰一輪", dmDownload: "📥 導出分享海報 (PNG)",
    liveBanner: "🟢 已連接 Supabase 全球真實投票數據庫",
    needSbBanner: "🟡 尚未填入 Supabase 密鑰：請編輯 app.js 第 4–5 行以開啟全球真實投票",
    dataStarterNote: "（第 3 步測試版）",
    resetLocal: "🔄 清空我本地記錄"
  }
};

const GENRES_BY_CAT = {
  music: [
    { id: "all", sc: "全部", tc: "全部" },
    { id: "mandopop", sc: "国语流行", tc: "國語流行" },
    { id: "cantopop", sc: "粤语经典", tc: "粵語經典" },
    { id: "hokkien", sc: "闽南语/方言", tc: "閩南語/方言" },
    { id: "rock_folk", sc: "摇滚/民谣/R&B", tc: "搖滾/民謠/R&B" }
  ],
  movie: [
    { id: "all", sc: "全部", tc: "全部" },
    { id: "drama", sc: "剧情/文艺", tc: "劇情/文藝" },
    { id: "comedy", sc: "喜剧", tc: "喜劇" },
    { id: "action", sc: "动作/武侠/警匪", tc: "動作/武俠/警匪" },
    { id: "romance", sc: "爱情", tc: "愛情" },
    { id: "scifi", sc: "科幻/奇幻", tc: "科幻/奇幻" }
  ],
  tv: [
    { id: "all", sc: "全部", tc: "全部" },
    { id: "costume", sc: "古装/武侠/仙侠", tc: "古裝/武俠/仙俠" },
    { id: "modern", sc: "现代都市/偶像", tc: "現代都市/偶像" },
    { id: "crime", sc: "悬疑/罪案", tc: "懸疑/罪案" },
    { id: "family", sc: "家庭/喜剧", tc: "家庭/喜劇" }
  ],
  animation: [
    { id: "all", sc: "全部", tc: "全部" },
    { id: "ani_movie", sc: "动画电影", tc: "動畫電影" },
    { id: "ani_series", sc: "动画剧集", tc: "動畫劇集" }
  ]
};

const STARTER_FALLBACK = {
  music: {
    1993: [
      { id:"m1993_1", sc:"吻别", tc:"吻別", creator:"张学友 / 張學友", region:"HK", genre:"mandopop" },
      { id:"m1993_2", sc:"海阔天空", tc:"海闊天空", creator:"Beyond", region:"HK", genre:"cantopop" },
      { id:"m1993_3", sc:"执迷不悔", tc:"執迷不悔", creator:"王菲", region:"HK", genre:"cantopop" },
      { id:"m1993_4", sc:"爱如潮水", tc:"愛如潮水", creator:"张信哲 / 張信哲", region:"TW", genre:"mandopop" },
      { id:"m1993_5", sc:"花心", tc:"花心", creator:"周华健 / 周華健", region:"TW", genre:"mandopop" },
      { id:"m1993_6", sc:"当爱已成往事", tc:"當愛已成往事", creator:"林忆莲 / 李宗盛", region:"TW", genre:"mandopop" },
      { id:"m1993_7", sc:"新鸳鸯蝴蝶梦", tc:"新鴛鴦蝴蝶夢", creator:"黄安 / 黃安", region:"TW", genre:"mandopop" },
      { id:"m1993_8", sc:"牵手", tc:"牽手", creator:"苏芮 / 蘇芮", region:"TW", genre:"mandopop" },
      { id:"m1993_9", sc:"涛声依旧", tc:"濤聲依舊", creator:"毛宁 / 毛寧", region:"CN", genre:"mandopop" },
      { id:"m1993_10", sc:"小芳", tc:"小芳", creator:"李春波", region:"CN", genre:"rock_folk" }
    ]
  },
  movie: {
    1994: [
      { id:"f1994_1", sc:"重庆森林", tc:"重慶森林", creator:"王家卫 / 王家衛", region:"HK", genre:"romance" },
      { id:"f1994_2", sc:"活着", tc:"活著", creator:"张艺谋 / 張藝謀", region:"CN", genre:"drama" },
      { id:"f1994_3", sc:"饮食男女", tc:"飲食男女", creator:"李安", region:"TW", genre:"drama" },
      { id:"f1994_4", sc:"东邪西毒", tc:"東邪西毒", creator:"王家卫 / 王家衛", region:"HK", genre:"action" },
      { id:"f1994_5", sc:"九品芝麻官", tc:"九品芝麻官", creator:"王晶", region:"HK", genre:"comedy" },
      { id:"f1994_6", sc:"国产凌凌漆", tc:"國產凌凌漆", creator:"周星驰 / 周星馳", region:"HK", genre:"comedy" },
      { id:"f1994_7", sc:"精武英雄", tc:"精武英雄", creator:"陈嘉上 / 陳嘉上", region:"HK", genre:"action" },
      { id:"f1994_8", sc:"醉拳II", tc:"醉拳II", creator:"刘家良 / 劉家良", region:"HK", genre:"action" },
      { id:"f1994_9", sc:"赌神2", tc:"賭神2", creator:"王晶", region:"HK", genre:"action" },
      { id:"f1994_10", sc:"背靠背，脸对脸", tc:"背靠背，臉對臉", creator:"黄建新 / 黃建新", region:"CN", genre:"drama" }
    ]
  },
  tv: {
    2015: [
      { id:"t2015_1", sc:"琅琊榜", tc:"琅琊榜", creator:"胡歌 / 王凯", region:"CN", genre:"costume" },
      { id:"t2015_2", sc:"伪装者", tc:"偽裝者", creator:"胡歌 / 靳东", region:"CN", genre:"crime" },
      { id:"t2015_3", sc:"一把青", tc:"一把青", creator:"曹瑞原 / 吴慷仁", region:"TW", genre:"modern" },
      { id:"t2015_4", sc:"花千骨", tc:"花千骨", creator:"霍建华 / 赵丽颖", region:"CN", genre:"costume" },
      { id:"t2015_5", sc:"无心法师", tc:"無心法師", creator:"韩东君 / 金晨", region:"CN", genre:"costume" },
      { id:"t2015_6", sc:"麻醉风暴", tc:"麻醉風暴", creator:"黄健玮 / 吴慷仁", region:"TW", genre:"crime" },
      { id:"t2015_7", sc:"太子妃升职记", tc:"太子妃升職記", creator:"张天爱 / 盛一伦", region:"CN", genre:"costume" },
      { id:"t2015_8", sc:"何以笙箫默", tc:"何以笙簫默", creator:"钟汉良 / 唐嫣", region:"CN", genre:"modern" },
      { id:"t2015_9", sc:"他来了，请闭眼", tc:"他來了，請閉眼", creator:"霍建华 / 马思纯", region:"CN", genre:"crime" },
      { id:"t2015_10", sc:"导火新闻线", tc:"導火新聞線", creator:"周家怡 / 梁小冰", region:"HK", genre:"crime" }
    ]
  },
  animation: {
    2019: [
      { id:"a2019_1", sc:"哪吒之魔童降世", tc:"哪吒之魔童降世", creator:"饺子 / 餃子", region:"CN", genre:"ani_movie" },
      { id:"a2019_2", sc:"罗小黑战记", tc:"羅小黑戰記", creator:"木头 / MTJJ", region:"CN", genre:"ani_movie" },
      { id:"a2019_3", sc:"白蛇：缘起", tc:"白蛇：緣起", creator:"黄家康 / 赵霁", region:"CN", genre:"ani_movie" },
      { id:"a2019_4", sc:"灵笼", tc:"靈籠", creator:"艺画开天", region:"CN", genre:"ani_series" },
      { id:"a2019_5", sc:"伍六七之最强发型师", tc:"伍六七之最強髮型師", creator:"何小疯", region:"CN", genre:"ani_series" },
      { id:"a2019_6", sc:"大侦探福尔摩斯：逃狱大追捕", tc:"大偵探福爾摩斯：逃獄大追捕", creator:"袁建滔", region:"HK", genre:"ani_movie" },
      { id:"a2019_7", sc:"全职高手之巅峰荣耀", tc:"全職高手之巔峰榮耀", creator:"视美影业", region:"CN", genre:"ani_movie" },
      { id:"a2019_8", sc:"汉化日记", tc:"漢化日記", creator:"艾尔平方", region:"CN", genre:"ani_series" },
      { id:"a2019_9", sc:"熊出没·原始时代", tc:"熊出沒·原始時代", creator:"华强方特", region:"CN", genre:"ani_movie" },
      { id:"a2019_10", sc:"重甲机神：神降临", tc:"重甲機神：神降臨", creator:"黄瀛洲 / 纪敦智", region:"TW", genre:"ani_movie" }
    ]
  }
};

const state = {
  lang: localStorage.getItem("so_lang") || "sc",
  cat: "music",
  year: 1993,
  region: "all",
  genre: "all",
  picks: JSON.parse(localStorage.getItem("so_picks") || "{}"),
  catalogs: {},
  isFullData: false,
  votesMap: {},
  previewCache: {},
  renderedMap: {},
  sbClient: null,
  audio: new Audio(),
  playingId: null,
  dm: null
};

function t(k) { return I18N[state.lang][k] || k; }
function getTitle(item) { return state.lang === "tc" ? (item.tc || item.sc) : (item.sc || item.tc); }
function showToast(msg, duration = 4000) {
  const el = document.getElementById("toast");
  el.textContent = msg; el.classList.add("show");
  clearTimeout(window.__tt); window.__tt = setTimeout(() => el.classList.remove("show"), duration);
}

function initSupabase() {
  const valid = SUPABASE_URL.startsWith("https://") && !SUPABASE_ANON_KEY.includes("在这里填入") && SUPABASE_ANON_KEY.length > 15;
  if (valid && window.supabase) {
    state.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
}

async function loadAllCatalogs() {
  for (const cat of ["music", "movie", "tv", "animation"]) {
    try {
      const res = await fetch(`./data/${cat}.json`);
      if (res.ok) { state.catalogs[cat] = await res.json(); state.isFullData = true; }
      else { state.catalogs[cat] = STARTER_FALLBACK[cat]; }
    } catch { state.catalogs[cat] = STARTER_FALLBACK[cat]; }
  }
}

async function fetchYearVotes(cat, year) {
  if (!state.sbClient) return;
  const { data, error } = await state.sbClient
    .from("work_votes").select("item_id, save_count, dm_wins")
    .eq("category", cat).eq("year", year);
  if (error) {
    showToast("❌ 读取投票失败: " + error.message, 6000);
    return;
  }
  if (data) {
    data.forEach(d => { state.votesMap[`${cat}_${year}_${d.item_id}`] = d; });
  }
}

async function sendVote(cat, year, item, oldItemId, isDm = false) {
  if (!state.sbClient) {
    showToast("尚未配置 Supabase 密钥，当前仅保存在本地");
    return false;
  }
  const { error } = await state.sbClient.rpc("record_saveone_vote", {
    p_item_id: item.id, p_category: cat, p_year: year,
    p_title: item.sc, p_region: item.region, p_genre: item.genre,
    p_is_dm: isDm, p_old_item_id: oldItemId || null
  });
  if (error) {
    showToast("❌ 投票写入数据库失败: " + error.message, 8000);
    console.error("Supabase RPC error:", error);
    return false;
  }
  await fetchYearVotes(cat, year);
  showToast("✅ 已同步至全球数据库！");
  return true;
}

function resetLocalPicks() {
  state.picks = {};
  localStorage.removeItem("so_picks");
  showToast("已清空本地记忆，现在可以重新投票测试了！");
  renderStage();
}

function renderBanner() {
  const el = document.getElementById("statusBanner");
  const note = state.isFullData ? "" : ` ${t("dataStarterNote")}`;
  if (state.sbClient) {
    el.className = "status-banner live";
    el.innerHTML = `<span>${t("liveBanner")}${note}</span><button class="pill-btn" onclick="resetLocalPicks()">${t("resetLocal")}</button>`;
  } else {
    el.className = "status-banner";
    el.innerHTML = `<span>${t("needSbBanner")}${note}</span>`;
  }
}

function renderHeaderAndFilters() {
  document.getElementById("brandTitle").textContent = t("brand");
  document.getElementById("langToggleBtn").textContent = state.lang === "sc" ? "繁體" : "简体";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.getAttribute("data-i18n")); });

  const cats = [{ id: "music", icon: "🎵" }, { id: "movie", icon: "🎬" }, { id: "tv", icon: "📺" }, { id: "animation", icon: "🎨" }];
  document.getElementById("catTabs").innerHTML = cats.map(c =>
    `<button class="cat-btn ${state.cat === c.id ? "active" : ""}" onclick="switchCat('${c.id}')">${c.icon} ${t(c.id)}</button>`
  ).join("");

  const regions = ["all", "CN", "HK", "TW", "MO"];
  document.getElementById("regionFilters").innerHTML = regions.map(r =>
    `<button class="tag-btn ${state.region === r ? "active" : ""}" onclick="setRegion('${r}')">${t(r === "all" ? "allRegion" : r)}</button>`
  ).join("");

  document.getElementById("genreFilters").innerHTML = GENRES_BY_CAT[state.cat].map(g =>
    `<button class="tag-btn ${state.genre === g.id ? "active" : ""}" onclick="setGenre('${g.id}')">${state.lang === "tc" ? g.tc : g.sc}</button>`
  ).join("");
}

async function renderStage(skipFetchVotes = false) {
  document.getElementById("currentYearText").textContent = state.year;
  document.getElementById("stagePrompt").textContent = t("prompt");
  const catPicks = state.picks[state.cat] || {};
  const totalYears = END_YEAR - START_YEAR + 1;
  document.getElementById("progressFill").style.width = `${Math.round((Object.keys(catPicks).length / totalYears) * 100)}%`;
  document.getElementById("stageSub").textContent = `${t(state.cat)} · ${Object.keys(catPicks).length} / ${totalYears}`;

  if (!skipFetchVotes) await fetchYearVotes(state.cat, state.year);

  const yearList = state.catalogs[state.cat]?.[state.year] || [];
  const filtered = yearList.filter(it =>
    (state.region === "all" || it.region === state.region) &&
    (state.genre === "all" || it.genre === state.genre)
  );

  const container = document.getElementById("cardsContainer");
  if (!filtered.length) {
    const avail = Object.keys(state.catalogs[state.cat] || {})[0] || 1993;
    container.innerHTML = `
      <div class="empty-state">
        <p style="color:var(--muted);max-width:520px;">${t("noDataYear")}</p>
        <button class="pill-btn primary" onclick="jumpToYear(${avail})">${t("goAvailable")} (${avail})</button>
      </div>`;
    return;
  }

  state.renderedMap = {};
  filtered.forEach(it => { state.renderedMap[it.id] = it; });

  const pickedItem = catPicks[state.year];
  const totalVotes = filtered.reduce((sum, it) => sum + (state.votesMap[`${state.cat}_${state.year}_${it.id}`]?.save_count || 0), 0) || 1;
  const isSq = state.cat === "music";

  container.innerHTML = `<div class="grid">${filtered.map(item => {
    const isPicked = pickedItem && pickedItem.id === item.id;
    const vCount = state.votesMap[`${state.cat}_${state.year}_${item.id}`]?.save_count || 0;
    const pct = pickedItem ? Math.round((vCount / totalVotes) * 1000) / 10 : 0;
    const cover = item.poster || state.previewCache[item.id]?.poster;
    const isPlaying = state.playingId === item.id;

    return `
      <article class="card ${pickedItem ? (isPicked ? "picked" : "dimmed") : ""}" onclick="pickItemById('${item.id}')">
        <div class="poster-box ${isSq ? "square" : ""}">
          ${cover ? `<img src="${cover}" alt="${getTitle(item)}" loading="lazy" />`
                  : `<div class="poster-fallback" data-year="${state.year}"><div class="poster-fallback-title">${getTitle(item)}</div></div>`}
          <span class="region-badge">${t(item.region)}</span>
          ${isPicked ? `<span class="saved-badge">✓ ${t("savedTag")}</span>` : ""}
          ${state.cat === "music"
            ? `<button class="media-btn ${isPlaying ? "playing" : ""}" onclick="playSongById(event, '${item.id}')">${isPlaying ? "❚❚" : "▶ " + t("listenBtn")}</button>`
            : `<button class="media-btn" onclick="openTrailerById(event, '${item.id}')">🎬 ${t("trailerBtn")}</button>`}
        </div>
        <div class="card-body">
          <div class="card-title">${getTitle(item)}</div>
          <div class="card-meta">${item.creator || ""}</div>
          ${pickedItem ? `
            <div class="vote-bar-wrap">
              <div class="vote-bar-track"><div class="vote-bar-fill" style="width:${pct}%"></div></div>
              <div class="vote-stats"><span>${pct}%</span><span>${vCount} ${t("votesUnit")}</span></div>
            </div>` : ""}
        </div>
      </article>`;
  }).join("")}</div>`;
}

async function pickItemById(id) {
  const item = state.renderedMap[id];
  if (!item) return;
  if (!state.picks[state.cat]) state.picks[state.cat] = {};
  const oldPick = state.picks[state.cat][state.year];
  if (oldPick?.id === item.id) {
    showToast("你已经投过这个作品啦，换另一个或点上方「清空本地记录」可重测");
    return;
  }

  const ok = await sendVote(state.cat, state.year, item, oldPick?.id || null, false);
  if (ok || !state.sbClient) {
    state.picks[state.cat][state.year] = { ...item, year: state.year };
    localStorage.setItem("so_picks", JSON.stringify(state.picks));
  }
  renderStage(true);
}

async function playSongById(ev, id) {
  ev.stopPropagation();
  const item = state.renderedMap[id];
  if (!item) return;
  if (state.playingId === id) { toggleAudioPause(); return; }

  let url = item.previewUrl || state.previewCache[id]?.previewUrl;
  let poster = item.poster || state.previewCache[id]?.poster;
  if (!url) {
    showToast(state.lang === "tc" ? "正在獲取 30 秒試聽..." : "正在获取 30 秒试听...");
    try {
      const q = encodeURIComponent(`${item.sc} ${(item.creator || "").split("/")[0].trim()}`);
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=TW&entity=song&limit=3`);
      const json = await res.json();
      const match = json.results?.find(r => r.previewUrl);
      if (match) {
        url = match.previewUrl;
        poster = match.artworkUrl100?.replace("100x100", "400x400");
        state.previewCache[id] = { previewUrl: url, poster };
      }
    } catch {}
  }
  if (!url) { showToast(state.lang === "tc" ? "暫未找到免費試聽源" : "暂未找到免费试听源"); return; }

  state.audio.src = url;
  state.audio.play();
  state.playingId = id;
  document.getElementById("audioTitle").textContent = getTitle(item);
  document.getElementById("audioArtist").textContent = item.creator || "";
  document.getElementById("audioPauseBtn").textContent = "⏸";
  document.getElementById("audioBar").classList.add("visible");
  renderStage(true);
}

function toggleAudioPause() {
  if (!state.audio.src) return;
  if (state.audio.paused) { state.audio.play(); document.getElementById("audioPauseBtn").textContent = "⏸"; }
  else { state.audio.pause(); document.getElementById("audioPauseBtn").textContent = "▶"; }
}
function stopAudio() {
  state.audio.pause(); state.audio.src = ""; state.playingId = null;
  document.getElementById("audioBar").classList.remove("visible"); renderStage(true);
}
state.audio.onended = stopAudio;

function openTrailerById(ev, id) {
  ev.stopPropagation();
  const item = state.renderedMap[id];
  if (!item) return;
  const title = getTitle(item);
  document.getElementById("trailerTitle").textContent = `🎬 ${title} (${state.year})`;
  const biliUrl = `https://search.bilibili.com/all?keyword=${encodeURIComponent(item.sc + " 预告片")}`;
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(item.sc + " 预告片 trailer")}`;

  document.getElementById("trailerBody").innerHTML = `
    ${item.trailerKey
      ? `<iframe class="trailer-frame" src="https://www.youtube.com/embed/${item.trailerKey}?autoplay=1" allowfullscreen></iframe>`
      : `<div class="empty-state"><p style="color:var(--muted);">${state.lang === "tc" ? "第 4 步補全數據後此處將直接內嵌官方預告片；現在可直接跳轉觀看：" : "第 4 步补全数据后此处将直接内嵌官方预告片；现在可直接跳转观看："}</p></div>`
    }
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
      <a class="pill-btn primary" href="${biliUrl}" target="_blank" rel="noopener">📺 B站看预告片</a>
      <a class="pill-btn" href="${ytSearchUrl}" target="_blank" rel="noopener">▶ YouTube 搜预告</a>
    </div>
  `;
  document.getElementById("trailerModal").classList.add("open");
}
function closeTrailer() { document.getElementById("trailerBody").innerHTML = ""; closeModal("trailerModal"); }

function switchCat(cat) {
  state.cat = cat; state.genre = "all";
  const avail = Object.keys(state.catalogs[cat] || {});
  if (avail.length && !state.catalogs[cat][state.year]) state.year = Number(avail[0]);
  renderHeaderAndFilters(); renderStage();
}
function setRegion(r) { state.region = r; renderHeaderAndFilters(); renderStage(true); }
function setGenre(g) { state.genre = g; renderHeaderAndFilters(); renderStage(true); }
function toggleLang() {
  state.lang = state.lang === "sc" ? "tc" : "sc"; localStorage.setItem("so_lang", state.lang);
  renderBanner(); renderHeaderAndFilters(); renderStage(true);
}
function prevYear() { if (state.year > START_YEAR) { state.year--; renderStage(); } }
function nextYear() { if (state.year < END_YEAR) { state.year++; renderStage(); } }
function jumpToYear(y) { state.year = y; closeModal("yearModal"); renderStage(); }

function openYearJump() {
  const catPicks = state.picks[state.cat] || {};
  const catData = state.catalogs[state.cat] || {};
  let html = "";
  for (let y = START_YEAR; y <= END_YEAR; y++) {
    const cls = ["year-chip", y === state.year ? "current" : "", catPicks[y] ? "done" : "", catData[y] ? "has-data" : ""].join(" ");
    html += `<button class="${cls}" onclick="jumpToYear(${y})">${y}</button>`;
  }
  document.getElementById("yearGrid").innerHTML = html;
  document.getElementById("yearModal").classList.add("open");
}

function openDeathmatch() {
  const picks = Object.values(state.picks[state.cat] || {});
  if (picks.length < 2) {
    document.getElementById("deathmatchBody").innerHTML = `<div class="empty-state"><p>${t("dmNeedMore")}</p></div>`;
  } else {
    const pool = [...picks].sort(() => Math.random() - 0.5);
    state.dm = { queue: pool.slice(2), left: pool[0], right: pool[1], round: 1, total: pool.length - 1 };
    renderDuel();
  }
  document.getElementById("deathmatchModal").classList.add("open");
}

function renderDuel() {
  const { left, right, round, total } = state.dm;
  const isSq = state.cat === "music";
  const fighter = (it, side) => {
    const c = it.poster || state.previewCache[it.id]?.poster;
    return `
      <div class="duel-card" onclick="pickDuel('${side}')">
        <div class="duel-cover ${isSq ? "square" : ""}">
          ${c ? `<img src="${c}" />` : `<div class="poster-fallback" data-year="${it.year}"><div class="poster-fallback-title">${getTitle(it)}</div></div>`}
        </div>
        <div style="font-size:0.78rem;color:var(--accent);font-weight:700;">${it.year} · ${t(it.region)}</div>
        <div style="font-size:1.05rem;font-weight:800;margin:4px 0;">${getTitle(it)}</div>
        <div style="font-size:0.8rem;color:var(--muted);">${it.creator || ""}</div>
      </div>`;
  };
  document.getElementById("deathmatchBody").innerHTML = `
    <div style="text-align:center;color:var(--muted);font-size:0.88rem;margin-bottom:8px;">第 ${round} / ${total} 轮</div>
    <div class="arena">${fighter(left, "left")}<div class="vs-badge">VS</div>${fighter(right, "right")}</div>`;
}

async function pickDuel(side) {
  const w = side === "left" ? state.dm.left : state.dm.right;
  if (!state.dm.queue.length) {
    await sendVote(state.cat, w.year || state.year, w, null, true);
    state.dmChampion = w;
    document.getElementById("deathmatchBody").innerHTML = `
      <div class="empty-state">
        <div style="font-size:2.4rem;">🏆</div>
        <h3>${t("dmChampion")}</h3>
        <div style="font-size:1.5rem;font-weight:900;color:var(--accent);">${getTitle(w)}</div>
        <p style="color:var(--muted);">${w.year} · ${t(w.region)} · ${w.creator || ""}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:8px;">
          <button class="pill-btn primary" onclick="exportPoster()">${t("dmDownload")}</button>
          <button class="pill-btn" onclick="openDeathmatch()">${t("dmRestart")}</button>
        </div>
      </div>`;
    return;
  }
  state.dm.left = w; state.dm.right = state.dm.queue.shift(); state.dm.round++;
  renderDuel();
}

function exportPoster() {
  const c = state.dmChampion; if (!c) return;
  const cv = document.createElement("canvas"); cv.width = 900; cv.height = 560;
  const ctx = cv.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 900, 560); g.addColorStop(0, "#0b0e14"); g.addColorStop(1, "#1e293b");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 900, 560);
  ctx.fillStyle = "#f59e0b"; ctx.font = "bold 26px sans-serif"; ctx.fillText(`${t("brand")} · ${t(state.cat)} (1980–2026)`, 48, 60);
  ctx.fillStyle = "#94a3b8"; ctx.font = "20px sans-serif"; ctx.fillText(t("dmChampion"), 48, 120);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 46px sans-serif"; ctx.fillText(getTitle(c), 48, 180);
  ctx.fillStyle = "#10b981"; ctx.font = "24px sans-serif"; ctx.fillText(`${c.year} · ${t(c.region)}`, 48, 226);
  const a = document.createElement("a"); a.download = `saveone-${state.cat}.png`; a.href = cv.toDataURL("image/png"); a.click();
}

async function openRankings() {
  document.getElementById("rankingsModeBanner").textContent = state.sbClient ? t("liveBanner") : t("needSbBanner");
  let list = [];
  if (state.sbClient) {
    let q = state.sbClient.from("work_votes").select("*").eq("category", state.cat).order("save_count", { ascending: false }).limit(20);
    if (state.region !== "all") q = q.eq("region", state.region);
    const { data, error } = await q;
    if (error) {
      document.getElementById("rankingsList").innerHTML = `<div class="empty-state"><p style="color:#fda4af;">❌ 查询失败: ${error.message}</p></div>`;
      document.getElementById("rankingsModal").classList.add("open");
      return;
    }
    if (data) list = data;
  }
  document.getElementById("rankingsList").innerHTML = list.length
    ? list.map((it, i) => `
      <div class="rank-row">
        <div class="rank-num">#${i + 1}</div>
        <div style="flex:1;"><div style="font-weight:700;">${it.title}</div><div style="font-size:0.78rem;color:var(--muted);">${it.year} · ${t(it.region)}</div></div>
        <div style="text-align:right;"><div style="font-weight:800;color:var(--accent);">${it.save_count} ${t("votesUnit")}</div>${it.dm_wins ? `<div style="font-size:0.72rem;color:var(--green);">🏆 ${it.dm_wins}</div>` : ""}</div>
      </div>`).join("")
    : `<div class="empty-state"><p style="color:var(--muted);">暂无投票记录，快去投下第一票吧！</p></div>`;
  document.getElementById("rankingsModal").classList.add("open");
}

function closeModal(id) { document.getElementById(id).classList.remove("open"); }

(async () => {
  initSupabase();
  await loadAllCatalogs();
  renderBanner();
  renderHeaderAndFilters();
  renderStage();
})();
