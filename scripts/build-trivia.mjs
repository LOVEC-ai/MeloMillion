import fs from "node:fs";
import path from "node:path";

const TMDB_KEY = process.env.TMDB_KEY || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wikiSummary(cat, item, year) {
  const hints = {
    music: ["歌曲", "专辑", "演唱", "作曲", "填词", "单曲", "乐队", "歌手"],
    movie: ["电影", "导演", "主演", "上映", "票房", "影业"],
    tv: ["电视剧", "剧集", "主演", "首播", "电视", "导演"],
    animation: ["动画", "动漫", "卡通", "导演", "美影", "首播", "电影"]
  };
  const suffix = cat === "movie" ? "电影" : cat === "tv" ? "电视剧" : cat === "music" ? "歌曲" : "动画";
  const tries = [item.sc, `${item.sc} (${year}年${suffix})`, `${item.sc} (${suffix})`];
  const creatorKey = (item.creator || "").split("/")[0].replace(/[等|]/g, "").trim().slice(0, 2);

  for (const title of tries) {
    try {
      const res = await fetch(`https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
      if (!res.ok) continue;
      const j = await res.json();
      if (!j || j.type === "disambiguation" || !j.extract) continue;
      const txt = j.extract.replace(/\s+/g, " ").trim();
      const okCat = (hints[cat] || []).some((k) => txt.includes(k));
      const okAuth = (creatorKey.length >= 2 && txt.includes(creatorKey)) || txt.includes(String(year));
      if (okCat && okAuth) {
        return txt.split("。").slice(0, 2).join("。") + "。";
      }
    } catch {}
    await sleep(60);
  }
  return "";
}

async function tmdbOverview(cat, item, year) {
  if (!TMDB_KEY || cat === "music") return "";
  const type = (cat === "movie" || item.genre === "ani_movie") ? "movie" : "tv";
  const yParam = type === "movie" ? `year=${year}` : `first_air_date_year=${year}`;
  try {
    const res = await fetch(`https://api.themoviedb.org/3/search/${type}?api_key=${encodeURIComponent(TMDB_KEY)}&query=${encodeURIComponent(item.sc)}&${yParam}&language=zh-CN`);
    const j = await res.json();
    const hit = j.results?.[0];
    if (hit?.overview) {
      return hit.overview.split("。").slice(0, 2).join("。") + "。";
    }
  } catch {}
  return "";
}

async function itunesFact(item) {
  try {
    const q = encodeURIComponent(`${item.sc} ${(item.creator || "").split("/")[0].trim()}`);
    const res = await fetch(`https://itunes.apple.com/search?term=${q}&country=TW&entity=song&limit=3`);
    const j = await res.json();
    const hit = j.results?.find((r) => r.collectionName);
    if (hit) {
      const rel = (hit.releaseDate || "").slice(0, 10);
      return `收录于 ${item.creator.split("/")[0].trim()} 专辑《${hit.collectionName}》${rel ? `（发行日期：${rel}）` : ""}，是该年度传唱极广的代表作之一。`;
    }
  } catch {}
  return "";
}

(async () => {
  const triviaPath = path.join("data", "trivia.json");
  const trivia = fs.existsSync(triviaPath) ? JSON.parse(fs.readFileSync(triviaPath, "utf8")) : {};

  for (const cat of ["music", "movie", "tv", "animation"]) {
    const file = path.join("data", `${cat}.json`);
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf8"));

    for (const year of Object.keys(data).sort()) {
      for (const item of data[year]) {
        if (trivia[item.id]) continue;
        let fact = await wikiSummary(cat, item, year);
        if (!fact && cat !== "music") fact = await tmdbOverview(cat, item, year);
        if (!fact && cat === "music") fact = await itunesFact(item);
        if (fact) trivia[item.id] = fact;
        await sleep(80);
      }
      console.log(`Trivia done: ${cat} ${year}`);
    }
  }

  fs.writeFileSync(triviaPath, JSON.stringify(trivia, null, 2), "utf8");
  console.log("Total trivia entries:", Object.keys(trivia).length);
})();
