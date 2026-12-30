"use strict";
/* The public website's stand-in for the private page's database.
   Lessons, news and dates come from data.json. Progress stays in this browser (localStorage). */
{
const MINE = ["reviews", "done", "activity", "scores", "flags"], KEY = "upsc.site.", subs = {};
let content = null, asked = 0;
const plain = x => x && typeof x === "object" && !Array.isArray(x);
const mine = c => { try { const o = JSON.parse(localStorage.getItem(KEY + c)); return plain(o) ? o : {}; } catch { return {}; } };
const snap = c => ({ metadata: { fromCache: false }, docs: Object.entries(MINE.includes(c) ? mine(c) : content?.[c] || {}).map(([id, d]) => ({ id, data: () => d })) });
const tell = c => (subs[c] || []).forEach(s => s.ok(snap(c)));
const fetchContent = async () => { asked = Date.now(); const r = await fetch("data.json", { cache: "no-cache" }); if (!r.ok) throw new Error("data.json " + r.status); const j = await r.json(); if (!plain(j.lessons)) throw new Error("data.json has no lessons"); content = j; };
const first = fetchContent();
first.catch(() => {});
const db = {
  collection: c => ({ onSnapshot(ok, bad) { (subs[c] ||= []).push({ ok, bad }); if (MINE.includes(c)) queueMicrotask(() => ok(snap(c))); else first.then(() => ok(snap(c)), e => bad?.(e)); } }),
  doc: p => ({ async set(d) { const [c, id] = p.split("/"); if (!MINE.includes(c)) throw new Error("read only"); localStorage.setItem(KEY + c, JSON.stringify({ ...mine(c), [id]: d })); tell(c); } })
};
/* new lessons are picked up when the page is opened again, and progress made in another tab shows here */
const again = () => { if (document.visibilityState === "visible" && Date.now() - asked > 18e5) fetchContent().then(() => Object.keys(subs).filter(c => !MINE.includes(c)).forEach(tell), () => {}); };
document.addEventListener("visibilitychange", again); addEventListener("online", again);
addEventListener("storage", e => { const c = e.key?.startsWith(KEY) && e.key.slice(KEY.length); if (c && MINE.includes(c)) tell(c); });
navigator.storage?.persist?.().catch(() => {});

/* progress files: only the fields the page itself writes are taken in, and the newer or larger record wins */
const day = /^\d{4}-\d\d-\d\d$/, num = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi, iso = x => typeof x === "string" && x.length < 40 && !Number.isNaN(Date.parse(x)), id = x => /^[A-Za-z0-9_-]{1,80}$/.test(x);
const CHECK = {
  reviews: d => day.test(d.due) && num(d.step, 0, 99) && iso(d.at) && { id: d.id, step: d.step, due: d.due, last: d.last === "ok" ? "ok" : "miss", at: d.at, reps: num(d.reps, 0, 1e5) ? d.reps : 1, lapses: num(d.lapses, 0, 1e5) ? d.lapses : 0 },
  done: d => iso(d.at) && { id: d.id, at: d.at, last: iso(d.last) ? d.last : d.at, right: num(d.right, 0, 99) ? d.right : 0, total: num(d.total, 0, 99) ? d.total : 0, times: num(d.times, 1, 1e4) ? d.times : 1 },
  activity: (d, k) => day.test(k) && Array.isArray(d.lessons) && { date: k, lessons: d.lessons.filter(x => typeof x === "string" && id(x)).slice(0, 200), ...Object.fromEntries(["cards", "right", "fresh", "quizRight", "quizTotal"].map(f => [f, num(d[f], 0, 1e5) ? d[f] : 0])) },
  scores: d => day.test(d.date) && num(d.score, -100, 200) && { id: d.id, date: d.date, paper: d.paper === "CSAT" ? "CSAT" : "Paper I", score: d.score }
};
const newer = {
  reviews: (a, b) => a.at > b.at, scores: () => false, done: (a, b) => a.last > b.last,
  activity: (a, b) => a.cards + a.lessons.length + a.quizTotal > b.cards + b.lessons.length + b.quizTotal
};
window.UPSC_SITE = {
  pack: () => JSON.stringify({ kind: "upsc-2027-progress", version: 1, savedAt: new Date().toISOString(), ...Object.fromEntries(Object.keys(CHECK).map(c => [c, mine(c)])) }),
  exportFile() { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([this.pack()], { type: "application/json" })); a.href = u; a.download = "upsc-progress.json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); },
  /* returns how many records were taken in, or -1 when it isn't a progress file */
  load(text) {
    let j, n = 0; try { j = JSON.parse(text); } catch { return -1; } if (!plain(j) || j.kind !== "upsc-2027-progress") return -1;
    try {
      for (const c of Object.keys(CHECK)) { const have = mine(c); let k = 0; for (const [key, d] of Object.entries(plain(j[c]) ? j[c] : {})) { if (!id(key) || !plain(d)) continue; const x = CHECK[c]({ ...d, id: key }, key); if (x && (!Object.hasOwn(have, key) || newer[c](x, have[key]))) { have[key] = x; k++; } } if (k) { localStorage.setItem(KEY + c, JSON.stringify(have)); n += k; tell(c); } }
    } catch { return -1; }
    return n;
  }
};
window.host = { use: async n => n === "db" ? db : null };
}
