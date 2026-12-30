"use strict";
{
/* ---------- basics ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const main = $("#main"), tabs = $("#tabs"), sheet = $("#sheet"), toastEl = $("#toast");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const SITE = window.UPSC_SITE || null; /* set only on the public website, where progress lives in this browser */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("upsc." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("upsc." + k, JSON.stringify(v)); } catch {} } };
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const today = () => dayFmt.format(new Date());
const utc = d => Date.parse(d + "T00:00:00Z");
const add = (d, n) => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const say = (d, o) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(utc(d)));
const short = d => say(d, { day: "numeric", month: "short" });
const SUB = {
  exam: ["The exam", "#ff6b47", "#15132b", "Ex"], polity: ["Polity", "#3a36f0", "#ffffff", "Po"], history: ["Modern history", "#ffa62b", "#15132b", "Hi"],
  geography: ["Geography", "#1cc8b8", "#15132b", "Ge"], economy: ["Economy", "#ffd23f", "#15132b", "Ec"], environment: ["Environment", "#7ddb6f", "#15132b", "En"],
  culture: ["Ancient, medieval, culture", "#ff9ad0", "#15132b", "Cu"], science: ["Science", "#8fd6ff", "#15132b", "Sc"], csat: ["CSAT", "#c8b8ff", "#15132b", "CS"], world: ["World affairs", "#8fd6ff", "#15132b", "Wo"]
};
const sub = k => SUB[k] || SUB.exam;
const col = k => `--c:${sub(k)[1]};--k:${sub(k)[2]}`;
const I = {
  today: '<path d="M4 11.5 12 5l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>', learn: '<path d="M12 6.5C10 5 7 4.5 4 4.5v14c3 0 6 .5 8 2 2-1.5 5-2 8-2v-14c-3 0-6 .5-8 2zM12 6.5v14"/>',
  cards: '<rect x="3" y="7" width="13" height="14" rx="3"/><path d="M8 3.5h10a3 3 0 0 1 3 3V17"/>', news: '<path d="M4 5h13v15H7a3 3 0 0 1-3-3zM17 10h3v7a3 3 0 0 1-3 3M8 9h5M8 13h5"/>',
  progress: '<path d="M5 20v-6M12 20V5M19 20v-9"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', tick: '<path d="M5 13l4.5 4.5L19 7"/>', go: '<path d="M5 12h14M13 6l6 6-6 6"/>', book: '<path d="M6 4h12v16H6zM9 8h6"/>'
};
const ic = k => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
/* **bold** and [[term-id|words]] are the only markup lessons may use */
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]([.,;:!?)’”]*)/g, (_, id, w, end) => D.cards[id] ? `<button type="button" class="kt" data-a="term" data-v="${id}"><span>${w || id}</span>${end}</button>` : (w || id) + end); /* the full stop sits inside, or it can wrap to a line of its own */
const link = s => /^https:\/\//.test(s?.url || "") ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s?.name);
let toastT; const toast = t => { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 2600); };

/* ---------- data ---------- */
const CONTENT = ["lessons", "extras", "news", "days", "meta"], MINE = ["reviews", "done", "activity", "scores", "flags"];
const D = Object.fromEntries([...CONTENT, ...MINE].map(k => [k, {}]));
/* a lesson carries its own quiz and cards, so one save adds all of it; extras/<id> holds more cards for a lesson */
D.cards = {}; D.quizzes = {};
function unpack() {
  D.cards = {}; D.quizzes = {};
  for (const l of Object.values(D.lessons)) { D.quizzes[l.id] = { questions: l.quiz || [] }; for (const c of l.cards || []) D.cards[c.id] = { ...c, lesson: l.id, subject: l.subject }; }
  for (const x of Object.values(D.extras)) for (const c of x.items || []) if (!D.cards[c.id]) D.cards[c.id] = { ...c, lesson: x.lesson, subject: x.subject };
}
const got = {}, sure = {}; let db = null, down = "", S = { les: null, ses: null, tab: "lessons", find: "", draft: "" };
const vals = k => Object.values(D[k]);
const lessons = () => vals("lessons").filter(l => l.steps?.length).sort((a, b) => a.order - b.order);
const plan = () => D.meta.plan || { exam: "2027-05-23", start: "2026-12-28", stages: [], dates: [], subjects: [], newPerDay: 8 };

/* one write at a time for each document; a failed one is kept on this device and retried */
const want = {}, busy = {};
const keep = () => store.set("unsaved", { ...left, ...want });
async function save(path, data) {
  const [c, id] = path.split("/"); D[c][id] = data; want[path] = data; keep();
  if (busy[path]) return; busy[path] = true;
  let tries = 0;
  while (want[path]) {
    const d = want[path];
    try { if (!db) throw { code: "unavailable" }; await db.doc(path).set(d); if (want[path] === d) delete want[path]; keep(); tries = 0; }
    catch (e) { if (++tries > 2 || !db) { toast(SITE ? "This browser isn’t letting the page save. Progress may be lost when you close it." : "Not saved yet. It's kept on this device and will be tried again."); break; } await new Promise(r => setTimeout(r, 900 * tries)); }
  }
  busy[path] = false;
}
const flush = () => { for (const [p, d] of Object.entries(want)) if (!busy[p]) save(p, d); };
addEventListener("online", flush);
/* writes left on this device by an earlier visit: send them only where nothing newer was saved since */
const left = store.get("unsaved", {});
function recover(c, o) {
  for (const [p, d] of Object.entries(left)) { const [k, id] = p.split("/"); if (k !== c) continue; delete left[p]; const s = o[id], t = x => x?.last && x.last.includes?.("T") ? x.last : x?.at || "";
    if (c === "activity" ? !s || (d.cards || 0) + (d.lessons?.length || 0) > (s.cards || 0) + (s.lessons?.length || 0) : !s || t(s) < t(d)) { o[id] = d; save(p, d); } }
}

const act = () => { const t = today(); return structuredClone(D.activity[t] || { date: t, cards: 0, right: 0, fresh: 0, lessons: [], quizRight: 0, quizTotal: 0 }); };

/* ---------- revision ---------- */
const STEP = [1, 3, 7, 16, 35], LAST = "2027-05-21";
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function nextDue(id, step) {
  let d = add(today(), STEP[Math.min(step, STEP.length - 1)]);
  if (d > LAST) { const f = add("2027-05-10", hash(id) % 12); d = f > today() ? f : "2027-05-22"; } /* once more just before the exam */
  return d;
}
const known = c => D.reviews[c.id];
function queue() {
  const t = today(), due = vals("cards").filter(c => known(c) && known(c).due <= t).sort((a, b) => known(a).due < known(b).due ? -1 : 1);
  const room = Math.max(0, (plan().newPerDay || 8) - (D.activity[t]?.fresh || 0));
  const fresh = vals("cards").filter(c => !known(c) && D.done[c.lesson]).sort((a, b) => D.done[a.lesson].at < D.done[b.lesson].at ? -1 : D.done[a.lesson].at > D.done[b.lesson].at ? 1 : a.order - b.order);
  /* before any lesson is finished, start with the first key terms */
  const basics = fresh.length || Object.keys(D.done).length ? [] : vals("cards").filter(c => c.kind === "term" && !known(c)).sort((a, b) => a.order - b.order);
  return { due: due.slice(0, 40), more: Math.max(0, due.length - 40), fresh: [...fresh, ...basics].slice(0, room) };
}
const after = (r, g) => g === 0 ? 0 : g === 1 ? Math.max(0, r?.step ?? 0) : g === 2 ? (r ? r.step + 1 : 1) : (r ? r.step + 2 : 2);
function grade(id, g) {
  const r = D.reviews[id], first = !S.ses.seen[id]; S.ses.seen[id] = true;
  const a = act(); a.cards++; if (g > 0) a.right++; if (!r) a.fresh = (a.fresh || 0) + 1;
  /* a card missed in this sitting comes back tomorrow, even if you know it the second time */
  const step = first ? after(r, g) : 0;
  save("reviews/" + id, { id, step, due: g === 0 ? add(today(), 1) : nextDue(id, first ? step : 0), last: g > 0 && first ? "ok" : "miss", at: new Date().toISOString(), reps: (r?.reps || 0) + 1, lapses: (r?.lapses || 0) + (g === 0 && first ? 1 : 0) });
  save("activity/" + a.date, a);
}

/* ---------- pictures inside lessons ---------- */
function pic(v, k) {
  if (!v) return ""; const it = v.items || [], i = n => `--i:${n}`; let h = "";
  if (v.type === "flow") h = it.map((x, n) => `<div class="fl" style="${i(n)}"><b>${n + 1}</b><div><strong>${esc(x.t)}</strong>${esc(x.s)}</div></div>`).join("");
  else if (v.type === "funnel") h = it.map((x, n) => `<div class="fu" style="${i(n)};--w:${100 - n * (46 / Math.max(1, it.length - 1))}%"><strong>${esc(x.n)}</strong>${esc(x.t)}</div>`).join("");
  else if (v.type === "timeline") h = it.map((x, n) => `<div class="tl" style="${i(n)}"><strong>${esc(x.d)}</strong><i></i><span>${esc(x.t)}</span></div>`).join("");
  else if (v.type === "compare") h = `<div class="cm">${[v.left, v.right].map(s => `<div><h3>${esc(s?.h)}</h3>${(s?.items || []).map(t => `<p>${esc(t)}</p>`).join("")}</div>`).join("")}</div>`;
  else if (v.type === "split") { const top = Math.max(...it.map(x => +x.n || 0), 1); h = `<div class="sp">${it.map((x, n) => `<div class="s"><span><span>${esc(x.t)}</span><span>${esc(x.n)}${v.unit ? esc(v.unit) : ""}</span></span><i style="${i(n)};--w:${(+x.n || 0) / top * 100}%"></i></div>`).join("")}</div>`; }
  else if (v.type === "tree") h = `<div class="tr"><b>${esc(v.root)}</b><div>${it.map(x => `<p><strong>${esc(x.t)}</strong>${esc(x.s)}</p>`).join("")}</div></div>`;
  return h && `<div class="v" style="${col(k)}">${h}</div>`;
}

/* ---------- the line to exam day ---------- */
const PATH = "M14 168H92L134 126H196L238 84H292L338 38";
function lineSvg() {
  const p = plan(), all = gap(p.start, p.exam) || 1;
  return `<svg class="line" viewBox="0 0 360 212" role="img" aria-label="Your line to prelims. ${esc(p.stages.map(s => s.title + " from " + short(s.from)).join(". "))}"><path class="track" d="${PATH}"/><path class="ran" id="ran" d="${PATH}"/>
  <g id="stops" data-f='${esc(JSON.stringify(p.stages.map(s => [Math.max(0, gap(p.start, s.from) / all), s.short || s.title, short(s.from)]).concat([[1, "Prelims", short(p.exam)]])))}'></g>
  <g id="train"><circle class="pulse" r="15" fill="#ff6b47" opacity=".6"/><rect x="-15" y="-10" width="30" height="20" rx="7" fill="#ff6b47" stroke="#15132b" stroke-width="2.5"/><rect x="-9" y="-5" width="7" height="6" rx="2" fill="#15132b"/><rect x="2" y="-5" width="7" height="6" rx="2" fill="#15132b"/></g></svg>`;
}
let rideId = 0;
function ride(anim) {
  const ran = $("#ran"), train = $("#train"), stops = $("#stops"); if (!ran?.getTotalLength) return;
  const L = ran.getTotalLength(), p = plan(), to = Math.min(1, Math.max(.012, gap(p.start, today()) / (gap(p.start, p.exam) || 1)));
  stops.innerHTML = JSON.parse(stops.dataset.f).map(([f, name, d], n, a) => { const q = ran.getPointAtLength(L * f), end = n === a.length - 1; return `<circle cx="${q.x}" cy="${q.y}" r="${end ? 11 : 8}" fill="${end ? "#ffd23f" : "#fff"}" stroke="#15132b" stroke-width="3"/><text x="${end ? q.x + 14 : q.x + (n ? 4 : -6)}" y="${end ? q.y - 20 : q.y + 28}" ${end ? 'text-anchor="end"' : ""}>${esc(name)}</text>${end ? "" : `<text x="${q.x + (n ? 4 : -6)}" y="${q.y + 44}" opacity=".8">${esc(d)}</text>`}`; }).join("");
  const at = f => { const q = ran.getPointAtLength(L * f), r = ran.getPointAtLength(Math.min(L, L * f + 2)), s = ran.getPointAtLength(Math.max(0, L * f - 2)); train.setAttribute("transform", `translate(${q.x} ${q.y}) rotate(${Math.atan2(r.y - s.y, r.x - s.x) * 57.3})`); ran.style.strokeDasharray = `${L * f} ${L}`; };
  const num = $("#left"), left = Math.max(0, gap(today(), p.exam)), id = ++rideId;
  if (!anim || calm.matches) { at(to); if (num) num.textContent = left; return; }
  const t0 = performance.now(), T = 1500;
  /* runs a little way up the line and settles back at today, so the move is visible on day one too */
  (function f(t) { if (id !== rideId || !train.isConnected) return; const x = Math.min(1, (t - t0) / T), e = 1 - (1 - x) ** 3; at(Math.min(1, to * e + .16 * Math.sin(Math.PI * x) * (1 - x))); if (num) num.textContent = Math.round(left + (1 - e) * 60); if (x < 1) requestAnimationFrame(f); else { at(to); if (num) num.textContent = left; } })(t0);
}

/* ---------- screens ---------- */
const TABS = [["today", "Today"], ["learn", "Learn"], ["cards", "Cards"], ["news", "News"], ["progress", "Progress"]];
const drawTabs = cur => { const q = queue(), n = q.due.length + q.fresh.length; tabs.innerHTML = TABS.map(([k, t]) => `<a href="#${k}" ${k === cur ? 'aria-current="page"' : ""}>${ic(k)}<span>${t}</span>${k === "cards" && n ? `<b aria-label="${n} waiting">${n}</b>` : ""}</a>`).join(""); };
const nextUp = () => lessons().filter(l => !D.done[l.id]);
const chip = (l, done) => `<span class="chip" style="${col(l.subject)}">${done ? ic("tick") : lessons().findIndex(x => x.id === l.id) + 1}</span>`;
const lrow = l => { const d = D.done[l.id]; return `<a class="row" href="#${d ? "read" : "lesson"}-${l.id}">${chip(l, d)}<span><strong>${esc(l.title)}</strong><span class="m sm">${esc(sub(l.subject)[0])}, ${l.minutes || 4} min${d && d.total ? `. Quiz ${d.right} of ${d.total}` : ""}</span></span>${ic("go")}</a>`; };
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 6e4); return !(m >= 0) ? "just now" : m < 2 ? "just now" : m < 60 ? m + " minutes ago" : m < 120 ? "an hour ago" : m < 2880 ? Math.round(m / 60) + " hours ago" : Math.round(m / 1440) + " days ago"; };
const moment3h = () => { const t = vals("cards").filter(c => c.kind === "term").sort((a, b) => a.order - b.order); return t.length ? t[Math.floor(Date.now() / 108e5) % t.length] : null; };

const V = {
  today() {
    const p = plan(), t = today(), up = nextUp(), n = up[0], d = D.days[t], q = queue(), m = moment3h(), st = D.meta.state, latest = vals("news").sort((a, b) => a.date < b.date ? 1 : -1)[0];
    const dates = p.dates.filter(x => x.date >= t).slice(0, 3), a = D.activity[t];
    return `<section class="band hero"><div class="in"><p class="when">${say(t, { weekday: "long", day: "numeric", month: "long" })}</p><h1 class="n" id="left">${Math.max(0, gap(t, p.exam))}</h1><p class="to">days to prelims</p>${lineSvg()}</div></section>
    ${n ? `<section class="band next" style="${col(n.subject)}"><div class="in"><p class="sm">${esc(sub(n.subject)[0])}, ${n.minutes || 4} minutes</p><h2 style="font-size:32px">${esc(n.title)}</h2><p>${esc(n.lead)}</p><a class="b" href="#lesson-${n.id}">${Object.keys(D.done).length ? "Next lesson" : "Start here"}${ic("go")}</a></div></section>` : `<section class="band next" style="${col("environment")}"><div class="in"><h2 style="font-size:32px">You’ve finished every lesson so far</h2><p>New ones are added through the day. Your cards are a good use of the time.</p><a class="b" href="#cards">Open cards</a></div></section>`}
    <section class="band"><div class="in two">
      <a class="tile" href="#cards" style="text-decoration:none;color:inherit"><span class="big">${q.due.length + q.fresh.length}</span><h3>${q.due.length + q.fresh.length === 1 ? "card" : "cards"} for today</h3><p class="m">${q.due.length ? q.due.length + " to revise" : "Nothing to revise yet"}${q.fresh.length ? `, ${q.fresh.length} new` : ""}. About ${Math.max(1, Math.round((q.due.length + q.fresh.length) / 4))} min.</p><span class="t">Open cards ${ic("go")}</span></a>
      ${m ? `<button type="button" class="tile moment" data-a="moment" data-v="${m.id}"><span class="sm">Do you know this word?</span><span class="w">${esc(m.term)}</span><span class="a"><strong>Tap to see it in plain words</strong></span></button>` : ""}
    </div></section>
    <section class="band" style="padding-top:0"><div class="in two">
      <div class="sec"><h2>${d ? esc(d.title) : "Today’s reading"}</h2><div class="rows">${d?.book ? `<div class="row"><span class="chip" style="${col("economy")}">${ic("book")}</span><span><strong>${esc(d.book)}</strong><span class="m sm">In the book itself</span></span></div>` : ""}${up.slice(1, 4).map(lrow).join("")}</div>${d?.note ? `<p class="m">${esc(d.note)}</p>` : ""}${a?.lessons?.length ? `<p><strong>${a.lessons.length} ${a.lessons.length === 1 ? "lesson" : "lessons"} done today.</strong></p>` : ""}</div>
      <div class="sec"><h2>Dates to hold</h2><div class="rows">${dates.map(x => `<div class="row"><span class="dt">${short(x.date)}</span><span><strong>${esc(x.title)}</strong><span class="m sm">${esc(x.note)}</span></span><span class="m sm">${gap(t, x.date)} days</span></div>`).join("")}</div></div>
      ${latest ? `<div class="sec"><h2>In the news</h2><div class="rows">${latest.items.slice(0, 3).map(x => `<a class="row" href="#news"><span class="chip" style="${col(x.tag)}">${ic("news")}</span><span><strong>${esc(x.title)}</strong><span class="m sm">${esc(x.exam)}</span></span>${ic("go")}</a>`).join("")}</div></div>` : ""}
      ${st ? `<div class="sec"><h2>Added lately</h2><div class="rows">${(st.log || []).slice(0, 4).map(x => `<p style="padding:12px 0;border-bottom:1px solid var(--line)">${esc(x.did)}<span class="m sm" style="display:block">${ago(x.at)}</span></p>`).join("")}</div>${Date.now() - Date.parse(st.updatedAt) > (SITE ? 1728e5 : 432e5) ? `<p class="m">Updates have been quiet since then. Everything already here still works.</p>` : ""}</div>` : ""}
    </div></section>`;
  },
  learn() {
    const L = lessons(), T = vals("cards").filter(c => c.kind === "term");
    const by = {}; for (const l of L) (by[l.subject] ||= []).push(l);
    return `<section class="band head"><div class="in"><h1>Learn</h1><p class="m">${S.tab === "terms" ? `${T.length} key terms in plain words.` : `${Object.keys(D.done).filter(k => D.lessons[k]).length} of ${L.length} lessons done. New ones are added as you finish these.`}</p></div></section>
    <section class="band" style="padding-top:8px"><div class="in sec"><div class="seg">${[["lessons", "Lessons"], ["terms", "Key terms"]].map(([k, t]) => `<button type="button" data-a="tab" data-v="${k}" aria-pressed="${S.tab === k}">${t}</button>`).join("")}</div>
    ${S.tab === "terms" ? `<label for="find">Find a term<input id="find" type="search" autocomplete="off" value="${esc(S.find)}"></label><div class="rows" id="found">${found()}</div>` : Object.entries(by).map(([k, a]) => `<h2>${esc(sub(k)[0])}</h2><div class="rows">${a.map(lrow).join("")}</div>`).join("")}</div></section>`;
  },
  cards() {
    const q = queue(), n = q.due.length + q.fresh.length, all = vals("reviews"), firm = all.filter(r => r.step >= 2).length, soon = [1, 2, 3, 4, 5, 6, 7].map(i => add(today(), i)).map(d => [d, all.filter(r => r.due === d).length]), top = Math.max(1, ...soon.map(x => x[1]));
    return `<section class="band" style="${col(n ? "polity" : "environment")};background:var(--c);color:var(--k);padding-top:calc(30px + env(safe-area-inset-top,0px))"><div class="in" style="display:grid;gap:12px"><h1>${n ? `${n} ${n === 1 ? "card" : "cards"} for today` : "No cards left today"}</h1><p style="max-width:44ch">${n ? `${q.due.length} to revise and ${q.fresh.length} new. Say the answer first, then flip.${q.more ? ` ${q.more} older ones wait for tomorrow.` : ""}` : "They come back when you are about to forget them. Finish a lesson to unlock new ones."}</p><div>${n ? `<button type="button" class="b sun" data-a="deal">Start${ic("go")}</button>` : `<a class="b" href="#learn" style="background:var(--k);color:var(--c)">Find a lesson</a>`}</div></div></section>
    <section class="band"><div class="in two"><div class="sec"><h2>Coming back this week</h2>${all.length ? `<div class="sp" style="${col("polity")}">${soon.map(([d, c], i) => `<div class="s"><span><span>${say(d, { weekday: "short", day: "numeric", month: "short" })}</span><span>${c}</span></span><i style="--i:${i};height:14px;--w:${c / top * 100}%"></i></div>`).join("")}</div>` : `<p class="m">Once you rate a few cards, you’ll see here when they return.</p>`}</div>
    <div class="sec"><h2>How it works</h2><p>Miss a card and it’s back tomorrow. Know it and it waits 3 days, then 7, 16 and 35. Every card returns once more just before prelims.</p><div class="figs"><p><b>${all.length}</b>seen</p><p><b>${firm}</b>sticking</p><p><b>${vals("cards").length}</b>in total</p></div></div></div></section>`;
  },
  news() {
    const days = vals("news").sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 14);
    return `<section class="band head"><div class="in"><h1>News that counts</h1><p class="m">A few stories a day, in plain words, with the topic each one leads to.</p></div></section>${days.map(d => `<section class="band" style="padding-top:10px"><div class="in sec"><h2>${d.date === today() ? "Today" : say(d.date, { weekday: "long", day: "numeric", month: "long" })}</h2><div class="two" style="grid-template-columns:repeat(auto-fit,minmax(min(400px,100%),1fr))">${d.items.map(x => `<article class="nw" style="${col(x.tag)}"><p class="tags m"><span>${esc(sub(x.tag)[0])}</span><span>${esc(x.exam)}</span></p><h2>${esc(x.title)}</h2><p>${esc(x.what)}</p><div class="pl"><strong>In plain words</strong>${esc(x.plain)}</div><p class="rv"><strong>Remember for the exam</strong>${esc(x.revise)}</p><p class="sm m">${link(x.source)}</p></article>`).join("")}</div></div></section>`).join("") || `<section class="band"><p class="in m">No stories yet.</p></section>`}`;
  },
  progress() {
    const p = plan(), t = today(), L = lessons(), A = D.activity, days = Array.from({ length: 28 }, (_, i) => add(t, i - 27)), on = d => A[d] && (A[d].cards || A[d].lessons?.length || A[d].quizTotal), sc = vals("scores").sort((a, b) => a.date < b.date ? -1 : 1);
    const w = days.slice(-7), wk = w.reduce((s, d) => { const a = A[d]; if (a) { s[0] += a.lessons?.length || 0; s[1] += a.cards || 0; } if (on(d)) s[2]++; return s; }, [0, 0, 0]);
    return `<section class="band hero"><div class="in"><p class="when">Prelims, ${say(p.exam, { day: "numeric", month: "long", year: "numeric" })}</p><h1 class="n" id="left">${Math.max(0, gap(t, p.exam))}</h1><p class="to">days to go</p>${lineSvg()}</div></section>
    <section class="band"><div class="in sec"><h2>The last seven days</h2><div class="figs"><p><b>${wk[0]}</b>lessons</p><p><b>${wk[1]}</b>cards</p><p><b>${wk[2]}</b>days studied</p></div><div class="days" role="img" aria-label="${days.filter(on).length} of the last 28 days had some study">${days.map(d => `<i class="${on(d) ? "on" : ""} ${d === t ? "now" : ""}"></i>`).join("")}</div></div></section>
    <section class="band" style="padding-top:0"><div class="in two"><div class="sec"><h2>Subjects</h2>${p.subjects.map(s => { const a = L.filter(l => l.subject === s.k), n = a.filter(l => D.done[l.id]).length; return `<div style="${col(s.k)};display:grid;gap:7px"><p style="display:flex;justify-content:space-between;gap:12px"><strong>${esc(sub(s.k)[0])}</strong><span class="m sm">${a.length ? `${n} of ${a.length} lessons` : s.when}</span></p><div class="meter"><i style="--w:${a.length ? n / a.length * 100 : 0}%"></i></div><p class="m sm">${esc(s.read)}</p></div>`; }).join("")}</div>
    <div class="sec"><h2>Paper scores</h2>${sc.length ? `<div class="sp">${sc.map((s, i) => `<div class="s" style="${col(s.paper === "CSAT" ? "csat" : "polity")}"><span><span>${short(s.date)}, ${esc(s.paper)}</span><span>${esc(s.score)} of 200</span></span><i style="--i:${i};--w:${Math.min(100, Math.max(0, s.score / 2))}%"></i></div>`).join("")}</div><p class="m sm">The general cut-off for Paper I was 92.66 in 2025. CSAT needs about 67.</p>` : `<p class="m">Add your first practice paper here. ${SITE ? "" : ""}</p>`}
    <form id="score" class="sec"><label for="s-paper">Paper<select id="s-paper"><option>Paper I</option><option>CSAT</option></select></label><label for="s-date">Date<input id="s-date" type="date" value="${t}" max="${t}"></label><label for="s-score">Score out of 200<input id="s-score" type="number" step="0.01" min="-70" max="200" inputmode="decimal" required></label><button class="b">Add score</button></form></div></div></section>${SITE ? `<section class="band" style="padding-top:0"><div class="in sec"><h2>Your progress on this device</h2><p style="max-width:60ch">It’s saved in this browser only. To carry it to another device, save a file here and load it there. Loading adds to what’s already there.</p><div style="display:flex;flex-wrap:wrap;gap:10px"><button type="button" class="b" data-a="export">Save a file</button><button type="button" class="b ghost" data-a="import">Load a file</button><input id="progress-file" type="file" accept="application/json,.json" hidden></div></div></section>` : ""}`;
  }
};
const found = () => { const q = S.find.trim().toLowerCase(), t = vals("cards").filter(c => c.kind === "term" && (!q || (c.term + " " + c.plain).toLowerCase().includes(q))).sort((a, b) => a.term.localeCompare(b.term)); return t.map(c => `<button type="button" class="row" data-a="term" data-v="${c.id}"><span class="chip" style="${col(c.subject)}">${esc(c.term[0])}</span><span><strong>${esc(c.term)}</strong><span class="m sm">${esc(c.plain)}</span></span>${ic("go")}</button>`).join("") || `<p class="m" style="padding:16px 0">No term matches that.</p>`; };

/* ---------- lesson ---------- */
const slides = l => [{ k: "open" }, ...l.steps.map((s, i) => ({ k: "step", s, i })), ...(l.trap ? [{ k: "trap" }] : []), ...(D.quizzes[l.id]?.questions || []).map((q, i) => ({ k: "quiz", q, i })), { k: "end" }];
const size = () => store.get("size", 1), applySize = () => document.documentElement.style.setProperty("--rd", [16, 18, 21][size()] + "px");
function quizHtml(q, pick) {
  const seen = pick !== undefined;
  return `<p class="tx">${esc(q.q)}</p>${q.lines ? `<ol class="st tx">${q.lines.map(x => `<li>${esc(x)}</li>`).join("")}</ol><p class="tx">${esc(q.tail)}</p>` : ""}<div style="display:grid;gap:10px">${q.opts.map((o, n) => `<button type="button" class="op ${seen && n === q.a ? "ok" : seen && n === pick ? "no" : ""}" data-a="pick" data-v="${n}" ${seen ? "disabled" : ""}><b>${"abcd"[n]}</b><span>${esc(o)}</span>${seen && n === q.a ? ic("tick") : seen && n === pick ? ic("x") : ""}</button>`).join("")}</div>${seen ? `<div class="why" role="status"><strong>${pick === q.a ? "Yes, that’s it" : "Not quite"}</strong><p>${esc(q.why)}</p></div>` : ""}`;
}
const srcs = l => `<p class="m sm">Checked ${short(l.checkedAt)} against ${(l.sources || []).map(link).join("; ")}.</p>`;
function lesson(dir) {
  const L = S.les, l = D.lessons[L?.id]; if (!l) return;
  const sl = slides(l), s = sl[L.i = Math.min(L.i, sl.length - 1)], c = sub(l.subject); let h = "", btn = "Next", skin = "";
  if (s.k === "open") { skin = `--lb:${c[1]};--lk:${c[2]}`; h = `<p>${esc(c[0])}, ${l.minutes || 4} minutes</p><h1 style="font-size:clamp(40px,11vw,64px)">${esc(l.title)}</h1><p style="font-size:22px;line-height:1.4">${esc(l.lead)}</p><a class="t" style="color:inherit;text-decoration:underline" href="#read-${l.id}">Read it all on one page</a>`; btn = "Start"; }
  if (s.k === "step") h = `<h2>${esc(s.s.h)}</h2><p class="tx">${rich(s.s.t)}</p>${pic(s.s.v, l.subject)}`;
  if (s.k === "trap") { skin = "--lb:#ffd23f;--lk:#15132b"; h = `<h2>Where people slip</h2><p class="tx" style="font-size:calc(var(--rd) + 4px)">${esc(l.trap)}</p>`; }
  if (s.k === "quiz") { h = `<p class="m">Check yourself, ${s.i + 1} of ${D.quizzes[l.id].questions.length}</p>${quizHtml(s.q, L.ans[s.i])}`; btn = L.ans[s.i] === undefined ? "Skip" : "Next"; }
  if (s.k === "end") {
    skin = `--lb:${c[1]};--lk:${c[2]}`; const n = vals("cards").filter(x => x.lesson === l.id).length, T = D.quizzes[l.id]?.questions || [], r = T.filter((q, i) => L.ans[i] === q.a).length, nx = nextUp().find(x => x.id !== l.id);
    h = `<h1 style="font-size:clamp(40px,11vw,60px)">Done</h1><p style="font-size:21px;line-height:1.45">${T.length ? `You got ${r} of ${T.length} right. ` : ""}${n ? `${n} ${n === 1 ? "card" : "cards"} from this lesson ${n === 1 ? "is" : "are"} ready for revision.` : ""}</p>${l.book ? `<p><strong>Now in the book:</strong> ${esc(l.book)}</p>` : ""}<div style="display:flex;flex-wrap:wrap;gap:10px"><a class="b" href="#cards">Revise the cards</a>${nx ? `<a class="b ghost" href="#lesson-${nx.id}">${esc(nx.title)}</a>` : ""}</div>${SITE ? "" : `<button type="button" class="t" data-a="wrong" data-v="lessons/${l.id}" style="color:inherit;text-decoration:underline;justify-self:start">Something looks wrong</button>`}`; btn = "Finish";
  }
  main.innerHTML = `<div class="les" style="${skin}"><div class="top"><button type="button" class="ib" data-a="close" aria-label="Close lesson">${ic("x")}</button><div class="bar" role="img" aria-label="Part ${L.i + 1} of ${sl.length}">${sl.map((_, i) => `<i class="${i < L.i ? "on" : i === L.i ? "on now" : ""}"></i>`).join("")}</div><button type="button" class="ib" data-a="size" aria-label="Change text size">Aa</button></div><div class="slide ${dir < 0 ? "back" : ""}">${h}</div><div class="foot"><div>${L.i ? `<button type="button" class="b ghost x" data-a="prev" aria-label="Back">${ic("back")}</button>` : ""}<button type="button" class="b" data-a="fwd">${btn}</button></div></div></div>`;
  scrollTo(0, 0);
}
function move(n) {
  const L = S.les, l = D.lessons[L.id], sl = slides(l); if (n > 0 && L.i === sl.length - 1) return go("today");
  L.i = Math.max(0, L.i + n); lesson(n);
  if (sl[L.i]?.k === "end" && !L.saved) {
    L.saved = true; const T = D.quizzes[l.id]?.questions || [], right = T.filter((q, i) => L.ans[i] === q.a).length, a = act(), old = D.done[l.id];
    if (!a.lessons.includes(l.id)) a.lessons.push(l.id); a.quizRight += right; a.quizTotal += Object.keys(L.ans).length;
    save("done/" + l.id, { id: l.id, at: old?.at || new Date().toISOString(), last: new Date().toISOString(), right: Math.max(right, old?.right || 0), total: T.length, times: (old?.times || 0) + 1 }); save("activity/" + a.date, a); party();
  }
}
function read(id) {
  const l = D.lessons[id]; if (!l) return missing();
  main.innerHTML = `<div class="top" style="background:var(--bg)"><a class="ib" href="#learn" aria-label="Back to lessons" style="color:inherit">${ic("back")}</a><span style="flex:1"></span><button type="button" class="ib" data-a="size" aria-label="Change text size">Aa</button></div><article class="art enter"><header style="display:grid;gap:10px"><p class="m">${esc(sub(l.subject)[0])}, ${l.minutes || 4} minutes</p><h1>${esc(l.title)}</h1><p style="font-size:20px">${esc(l.lead)}</p></header>${l.steps.map(s => `<section><h2>${esc(s.h)}</h2><p class="tx">${rich(s.t)}</p>${pic(s.v, l.subject)}</section>`).join("")}${l.trap ? `<div class="trap"><h3>Where people slip</h3><p class="tx" style="margin-top:6px">${esc(l.trap)}</p></div>` : ""}${l.book ? `<p><strong>In the book:</strong> ${esc(l.book)}</p>` : ""}${srcs(l)}<div style="display:flex;flex-wrap:wrap;gap:10px"><a class="b" href="#lesson-${id}">${D.done[id] ? "Go through it again" : "Take it step by step"}</a>${SITE ? "" : `<button type="button" class="b ghost" data-a="wrong" data-v="lessons/${id}">Something looks wrong</button>`}</div></article>`;
}
const missing = () => { main.innerHTML = `<div class="wait"><p>That lesson isn’t here.</p><a class="b" href="#learn">All lessons</a></div>`; };

/* ---------- card session ---------- */
function deal() { if (!sure.reviews || !sure.activity) return toast("Still loading your progress. Try again in a moment."); const q = queue(), ids = [...q.due, ...q.fresh].map(c => c.id); if (!ids.length) return; S.ses = { q: ids, i: 0, up: false, seen: {}, right: 0, n: ids.length }; if (location.hash === "#cards") hand(); else go("cards"); }
const wait = d => { const n = gap(today(), d); return n <= 1 ? "tomorrow" : n + " days"; };
function hand() {
  const s = S.ses, c = D.cards[s.q[s.i]]; document.body.classList.add("full");
  if (!c) {
    main.innerHTML = `<div class="les" style="--lb:#3a36f0;--lk:#fff"><div class="slide"><h1 style="font-size:clamp(44px,12vw,64px)">All done</h1><p style="font-size:21px">${s.right} of ${s.n} right first time. Each one comes back just before you’d forget it.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="b" href="#today" data-a="endses">Back to today</a><a class="b ghost" href="#learn" data-a="endses">Pick a lesson</a></div></div></div>`; party(); return;
  }
  const r = D.reviews[c.id], first = !s.seen[c.id], t = c.kind === "term";
  main.innerHTML = `<div class="les" style="${col(c.subject)}"><div class="top"><button type="button" class="ib" data-a="endses" aria-label="Stop for now">${ic("x")}</button><div class="bar" role="img" aria-label="Card ${s.i + 1} of ${s.q.length}">${s.q.map((_, i) => `<i class="${i < s.i ? "on" : ""}"></i>`).join("")}</div></div>
  <div class="deck"><div class="drag" id="drag"><div class="fc" id="fc"><div class="f ${t ? "" : "q"}"><span>${esc(sub(c.subject)[0])}${r ? "" : ", new"}</span><h2>${esc(t ? c.term : c.front)}</h2><span>${t ? "What does it mean?" : "Say it out loud"}</span></div><div class="k" aria-hidden="true"><p>${esc(t ? c.plain : c.back)}</p>${t && c.example ? `<p>${esc(c.example)}</p>` : ""}${SITE ? "" : `<button type="button" class="t" data-a="wrong" data-v="cards/${c.id}">Something looks wrong</button>`}</div></div></div></div>
  <div class="foot"><div id="ctl"><button type="button" class="b" data-a="flip">Show answer</button></div></div></div>`;
  s.up = false; scrollTo(0, 0);
}
function flip() {
  const s = S.ses, c = D.cards[s?.q[s.i]]; if (!c || s.up) return; s.up = true; $("#fc").classList.add("up"); $("#fc .k").removeAttribute("aria-hidden"); $("#fc .f").setAttribute("aria-hidden", "true");
  const r = D.reviews[c.id], first = !s.seen[c.id], w = g => g === 0 ? "again soon" : wait(nextDue(c.id, first ? after(r, g) : 0));
  $("#ctl").innerHTML = `<div class="gr">${["Missed", "Hard", "Good", "Easy"].map((n, g) => `<button type="button" data-a="grade" data-v="${g}">${n}<small>${w(g)}</small></button>`).join("")}</div>`;
}
function rate(g) {
  const s = S.ses; if (!s?.up) return; const id = s.q[s.i], first = !s.seen[id]; grade(id, g); if (g > 0 && first) s.right++; if (g === 0 && s.q.filter(x => x === id).length < 3) s.q.splice(Math.min(s.i + 4, s.q.length), 0, id);
  s.i++; s.up = false; const el = $("#drag");
  if (calm.matches || !el?.animate) return hand();
  el.animate({ transform: [getComputedStyle(el).transform === "none" ? "none" : getComputedStyle(el).transform, `translateX(${g ? 120 : -120}%) rotate(${g ? 14 : -14}deg)`], opacity: [1, 0] }, { duration: 230, easing: "ease-in", fill: "forwards" }).finished.then(hand, hand);
}
{ let x0 = null, y0 = 0, dx = 0;
  main.addEventListener("pointerdown", e => { if (e.target.closest("#fc") && !e.target.closest("button")) { x0 = e.clientX; y0 = e.clientY; dx = 0; } });
  addEventListener("pointermove", e => { if (x0 === null || !S.ses?.up) return; dx = e.clientX - x0; if (Math.abs(dx) < 8 || Math.abs(e.clientY - y0) > Math.abs(dx) * 1.5) return; const el = $("#drag"); if (el) el.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; });
  const end = e => { if (x0 === null) return; x0 = null; const el = $("#drag"); if (e.type === "pointerup" && !S.ses?.up && Math.abs(dx) < 8) return flip(); if (S.ses?.up && Math.abs(dx) > 90 && e.type === "pointerup") return rate(dx > 0 ? 2 : 0); if (el) { el.style.transition = "transform .25s"; el.style.transform = ""; setTimeout(() => el.style.transition = "", 260); } };
  addEventListener("pointerup", end); addEventListener("pointercancel", end); }

/* ---------- sheets ---------- */
function openSheet(h) { sheet.innerHTML = `<div class="g">${h}<button type="button" class="b" data-a="shut">Close</button></div>`; if (!sheet.open) sheet.showModal(); }
const termSheet = id => { const c = D.cards[id]; if (c) openSheet(`<p style="${col(c.subject)}"><span style="background:var(--c);color:var(--k);padding:5px 12px;border-radius:12px;font-weight:600;font-size:15px">${esc(sub(c.subject)[0])}</span></p><h2 style="font-size:32px">${esc(c.term)}</h2><p style="font-size:20px;line-height:1.5">${esc(c.plain)}</p>${c.example ? `<p class="m">${esc(c.example)}</p>` : ""}<p class="m sm">${(c.sources || []).map(link).join("; ")}</p>`); };
const wrong = p => { S.flag = p; openSheet(`<h2>What looks wrong?</h2><label for="flag">A few words are enough<textarea id="flag" maxlength="600">${esc(S.draft)}</textarea></label><button type="button" class="b sun" data-a="flag">Send it for checking</button><p class="m sm">The next update looks at this first.</p>`); };

/* ---------- confetti ---------- */
function party() {
  if (calm.matches) return; const c = $("#party"), x = c.getContext?.("2d"); if (!x) return; const r = devicePixelRatio || 1, W = c.width = innerWidth * r, H = c.height = innerHeight * r, K = ["#ffd23f", "#ff6b47", "#fff", "#1cc8b8", "#ff9ad0", "#15132b"];
  const P = Array.from({ length: 70 }, (_, i) => ({ x: W * (.2 + .6 * Math.random()), y: H * .32, vx: (Math.random() - .5) * 15 * r, vy: (-6 - Math.random() * 13) * r, s: (6 + Math.random() * 8) * r, a: Math.random() * 6, c: K[i % 6] })), t0 = performance.now();
  (function f(t) { x.clearRect(0, 0, W, H); if (t - t0 > 1900) return; x.globalAlpha = Math.min(1, (1900 - (t - t0)) / 500); for (const p of P) { p.x += p.vx; p.y += p.vy; p.vy += .5 * r; p.a += .15; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.6); x.restore(); } requestAnimationFrame(f); })(t0);
}

/* ---------- moving around ---------- */
const route = () => { const h = location.hash.slice(1), m = /^(lesson|read)-(.+)$/.exec(h); return m ? { k: m[1], id: m[2] } : { k: V[h] ? h : "today" }; };
const go = k => { if (location.hash === "#" + k) draw(true); else location.hash = k; };
function draw(fresh) {
  if (!got.lessons) return waiting();
  const r = route(), full = r.k === "lesson" || r.k === "read" || (r.k === "cards" && !!S.ses);
  if (r.k !== "cards") S.ses = null;
  document.body.classList.toggle("full", full); drawTabs(r.k === "read" ? "learn" : r.k);
  if (r.k === "lesson") { if (!D.lessons[r.id]) return missing(); if (S.les?.id !== r.id) S.les = { id: r.id, i: 0, ans: {} }; return lesson(1); }
  S.les = null; if (r.k === "read") { read(r.id); if (fresh) scrollTo(0, 0); return; }
  if (r.k === "cards" && S.ses) return hand();
  main.innerHTML = `<div class="${fresh ? "enter" : ""}">${V[r.k]()}</div>`; if (fresh) scrollTo(0, 0); if (r.k === "today" || r.k === "progress") ride(fresh);
}
const change = () => { if (sheet.open) sheet.close(); if (document.startViewTransition && !calm.matches && got.lessons) document.startViewTransition(() => draw(true)); else draw(true); };
addEventListener("hashchange", change);
function waiting() { if (down) main.innerHTML = `<div class="wait"><p>${esc(down)}</p></div>`; }
let rT; function refresh() { /* new data: redraw quietly, never under a lesson, a card, an open sheet or a field in use */
  clearTimeout(rT); rT = setTimeout(() => { const r = route(); if (S.shown && (r.k === "lesson" || r.k === "read" || (r.k === "cards" && S.ses) || sheet.open || main.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) return drawTabs(r.k); const y = scrollY, first = !S.shown; S.shown = true; draw(first); if (!first) scrollTo(0, y); }, 60);
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-a]"); if (!el) { if (e.target === sheet) sheet.close(); return; } const v = el.dataset.v;
  ({
    term: () => termSheet(v), shut: () => sheet.close(), tab: () => { S.tab = v; draw(false); }, fwd: () => move(1), prev: () => move(-1), close: () => go("today"),
    size: () => { store.set("size", (size() + 1) % 3); applySize(); toast(["Smaller text", "Medium text", "Larger text"][size()]); },
    pick: () => { const L = S.les, l = D.lessons[L.id], s = slides(l)[L.i]; if (s.k !== "quiz" || L.ans[s.i] !== undefined) return; L.ans[s.i] = +v; const y = scrollY; lesson(1); $(".slide").style.animation = "none"; scrollTo(0, y); $(".why")?.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); if (+v === s.q.a && !calm.matches) navigator.vibrate?.(12); },
    moment: () => { const c = D.cards[v]; el.querySelector(".a").outerHTML = `<span class="a"><strong>${esc(c.plain)}</strong><span>${esc(c.example)}</span></span>`; },
    deal, flip, grade: () => rate(+v), endses: () => { S.ses = null; if (el.tagName !== "A") draw(true); },
    export: () => SITE.exportFile(), import: () => $("#progress-file").click(),
    wrong: () => wrong(v), flag: () => { const t = $("#flag").value.trim(); if (!t) return $("#flag").focus(); const id = "f" + Date.now().toString(36); save("flags/" + id, { id, about: S.flag, text: t, at: new Date().toISOString(), status: "open" }); S.draft = ""; sheet.close(); toast("Thanks. It will be checked."); }
  })[el.dataset.a]?.();
});
document.addEventListener("input", e => { if (e.target.id === "find") { S.find = e.target.value; $("#found").innerHTML = found(); } if (e.target.id === "flag") S.draft = e.target.value; });
document.addEventListener("change", async e => { if (e.target.id !== "progress-file" || !e.target.files[0]) return; const f = e.target.files[0]; const n = f.size < 5e6 ? SITE.load(await f.text()) : -1; e.target.value = ""; toast(n < 0 ? "That isn’t a progress file from this site." : n ? "Progress loaded." : "Nothing newer in that file."); });
document.addEventListener("submit", e => { if (e.target.id !== "score") return; e.preventDefault(); const n = Number($("#s-score").value), date = $("#s-date").value || today(); if (!Number.isFinite(n)) return; const id = "s" + Date.now().toString(36); save("scores/" + id, { id, date, paper: $("#s-paper").value, score: n }); document.activeElement?.blur?.(); draw(false); toast("Score added."); });
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || sheet.open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const btn = e.target.closest?.("button,a");
  if (S.ses) { if ((e.key === " " || e.key === "Enter") && !S.ses.up && !btn) { e.preventDefault(); flip(); } else if (S.ses.up && "1234".includes(e.key)) rate(+e.key - 1); }
  else if (S.les) { if (e.key === "ArrowRight") move(1); else if (e.key === "ArrowLeft") move(-1); }
});

/* ---------- start ---------- */
async function boot(old) {
  if (old?.S) S = { ...S, ...old.S }; applySize(); drawTabs("today");
  const late = setTimeout(() => { if (!got.lessons) { down = "Your lessons can’t be reached yet. Check your connection. This page keeps trying."; waiting(); } }, 10000);
  db = await window.host?.use?.("db").catch(() => null) ?? null;
  if (!db) { clearTimeout(late); down = SITE ? "Your lessons can’t be reached right now. Close this page and open it again." : ""; return waiting(); }
  for (const c of [...CONTENT, ...MINE]) db.collection(c).onSnapshot(s => {
    const o = {}; for (const d of s.docs) o[d.id] = d.data(); for (const [p, d] of Object.entries(want)) { const [k, id] = p.split("/"); if (k === c) o[id] = d; }
    D[c] = o; if (!s.metadata.fromCache) { if (!sure[c]) { sure[c] = true; if (MINE.includes(c)) recover(c, o); } } if (c === "lessons" || c === "extras") unpack(); got[c] = got[c] || s.docs.length > 0 || !s.metadata.fromCache;
    if (got.lessons) clearTimeout(late); if (["lessons", "meta", "done", "reviews"].every(k => got[k])) refresh();
  }, () => { if (!got.lessons) { down = "Your lessons can’t be reached right now. Close this page and open it again."; waiting(); } else toast("Live updates stopped. Open the page again to carry on."); });
  let day = today(); setInterval(() => { if (day !== today()) { day = today(); refresh(); } }, 60000);
}
const hot = window.host?.hot; hot?.snapshot?.(() => ({ S: { les: S.les, ses: S.ses, tab: S.tab, find: S.find, draft: S.draft } }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
