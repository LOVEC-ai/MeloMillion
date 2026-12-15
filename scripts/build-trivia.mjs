import fs from "fs";
import path from "path";

const TMDB_KEY = process.env.TMDB_API_KEY;
const TMDB_BASE = "https://api.themoviedb.org/3";
const OUT_FILE = path.join("data", "trivia.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isStaleMusicTrivia(old, itemYear) {
  if (!old) return true;
  if (old.startsWith("收录于") && /live|concert|演唱|現場|现场|精選|精选|greatest hits|best of|remix/i.test(old)) {
    return true;
  }
  // 检查旧文案里是否带有偏离原发行年 > 2 年的错配日期（如 1970-01-01 或后世精选集年份）
  const m = /(?:发行日期：|（)(\d{4})/.exec(old);
  if (m && Math.abs(Number(m[1]) - Number(itemYear)) > 2) {
    return true;
  }
  return false;
}

function isChineseOrigin(r) {
  if (["zh", "cn", "yue", "bo"].includes(r.original_language)) return true;
  if (Array.isArray(r.origin_country) && r.origin_country.some((c) => ["CN", "HK", "TW", "MO"].includes(c))) {
    return true;
  }
  return false;
}

async function tmdbOverview(item, cat) {
  if (!TMDB_KEY) return "";

  // 优先直接用 hydrate 阶段已匹配的 tmdbId
  if (item.tmdbId) {
    const types = cat === "tv" ? ["tv"] : cat === "movie" ? ["movie"] : ["movie", "tv"];
    for (const type of types) {
      try {
        const res = await fetch(`${TMDB_BASE}/${type}/${item.tmdbId}?api_key=${TMDB_KEY}&language=zh-CN`);
        if (res.ok) {
          const j = await res.json();
          if (j.overview?.trim()) return j.overview.trim();
        }
      } catch {}
    }
  }

  const type = cat === "tv" ? "tv" : "movie";
  for (const q of [item.sc, item.tc].filter(Boolean)) {
    const url = `${TMDB_BASE}/search/${type}?api_key=${TMDB_KEY}&query=${encodeURIComponent(q)}&language=zh-CN`;
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const j = await r.json();
      const hit = (j.results || []).find(isChineseOrigin);
      if (hit?.overview?.trim()) return hit.overview.trim();
    } catch {}
  }
  return "";
}

async function itunesTrivia(item, year) {
  const artist = (item.creator || "").split(/[/|、]/)[0].trim();
  const queries = [
    `${item.sc} ${artist}`.trim(),
    item.tc && item.tc !== item.sc ? `${item.tc} ${artist}`.trim() : ""
  ].filter(Boolean);

  for (const country of ["TW", "HK"]) {
    for (const q of queries) {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=15&country=${country}`;
      try {
        const r = await fetch(url);
        if (!r.ok) continue;
        const j = await r.json();
        const pool = (j.results || []).filter(
          (x) =>
            x.collectionName &&
            !/live|concert|演唱|現場|现场|精選|精选|greatest hits|best of|remix/i.test(x.collectionName)
        );
        if (!pool.length) continue;

        const targetTitles = [item.sc, item.tc].filter(Boolean).map((s) => s.toLowerCase());
        const exactList = pool.filter((x) => {
          const tn = (x.trackName || "").toLowerCase();
          return targetTitles.some((t) => tn.includes(t) || t.includes(tn));
        });
        const candidates = exactList.length ? exactList : pool;

        // 优先选发行年最接近 item.year 的录音室专辑
        candidates.sort((a, b) => {
          const da = Math.abs(Number((a.releaseDate || "").slice(0, 4) || 9999) - Number(year));
          const db = Math.abs(Number((b.releaseDate || "").slice(0, 4) || 9999) - Number(year));
          return da - db;
        });

        const best = candidates[0];
        if (!best) continue;
        const rel = best.releaseDate ? best.releaseDate.slice(0, 4) : "";
        const relNote = rel && Math.abs(Number(rel) - Number(year)) <= 2 ? `（${rel} 年发行）` : "";
        return `收录于 ${artist || best.artistName} 专辑《${best.collectionName}》${relNote}，是 ${year} 年极具代表性的华语金曲。`;
      } catch {}
    }
  }
  return "";
}

async function main() {
  const db = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, "utf-8")) : {};
  let added = 0;
  let cleaned = 0;

  for (const cat of ["movie", "tv", "animation", "music"]) {
    const file = path.join("data", `${cat}.json`);
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));

    for (const [year, list] of Object.entries(data)) {
      for (const item of list) {
        const old = db[item.id];
        if (cat === "music") {
          if (old && !isStaleMusicTrivia(old, year)) continue;
          if (old) {
            delete db[item.id];
            cleaned++;
          }
          const t = await itunesTrivia(item, year);
          if (t) {
            db[item.id] = t;
            added++;
          }
          await sleep(1100);
        } else {
          if (old) continue;
          if (item.overview?.trim()) {
            db[item.id] = item.overview.trim();
            added++;
            continue;
          }
          const t = await tmdbOverview(item, cat);
          if (t) {
            db[item.id] = t;
            added++;
          }
          await sleep(220);
        }
      }
    }
  }

  fs.writeFileSync(OUT_FILE, JSON.stringify(db, null, 2), "utf-8");
  console.log(`✅ trivia.json 更新完成，清理旧错误缓存 ${cleaned} 条，新增/更新 ${added} 条，总计 ${Object.keys(db).length} 条`);
}

main();
