"use strict";
// DFT SJT Mock Question Bank: practice sets, results, the guide, settings and anonymous community stats.

const PAPERS = {
  p1:{name:"Paper 1", from:0, to:32},
  p2:{name:"Paper 2", from:32, to:64},
  p3:{name:"Paper 3", from:64, to:96},
  p4:{name:"Paper 4 · Advanced", from:96, to:128, note:"harder than the live test"},
  p5:{name:"Paper 5 · Advanced", from:128, to:160, note:"harder than the live test"},
  p6:{name:"Paper 6 · Advanced", from:160, to:192, note:"harder than the live test"},
  p7:{name:"Paper 7 · Advanced", from:192, to:224, note:"harder than the live test"},
  p8:{name:"Paper 8 · Expert", from:224, to:256, note:"the hardest set: harder than Paper 7"},
  p9:{name:"Paper 9 · Expert", from:256, to:288, note:"themed: raising concerns, priorities, probity, confidentiality, safeguarding"},
  // Paper 10 comes after the brand-new mock's questions (Q289-344), so its range is not next to Paper 9's: question numbers never change.
  // hold:true keeps a paper off the site: no tab, in no quiz, list or count, while its questions stay in docs/questions.js and
  // any saved answers are kept. To release it, delete "hold:true, " and run node tools/build.js.
  p10:{name:"Paper 10 · Expert", from:344, to:376, note:"mixed themes, as demanding as Paper 9"}
};
const PAPER_IDS = Object.keys(PAPERS).filter(id => Q.length >= PAPERS[id].to && !PAPERS[id].hold);
const heldQ = i => !!Q[i] && !!(PAPERS["p" + Q[i].p] || {}).hold; // a question of a held paper: shown and counted nowhere
const PACE = 112.5; // seconds per item at live-test pace (105 min / 56)
const MOCK_SECS = 105 * 60; // the live test: 56 questions in 105 minutes
// The numbered mock papers: MOCK_COUNT fixed papers of MOCK_RANK ranking-type + MOCK_BEST best-three questions, built from
// Papers 1 to MOCK_LAST_PAPER only (so a later Paper 10 never reshuffles them). See mockPapers().
const MOCK_COUNT = 5, MOCK_RANK = 37, MOCK_BEST = 19, MOCK_LAST_PAPER = 9;
const calm = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const WORKER = "https://dft-sjt-mock.sajeev-r13.workers.dev";
const API = (location.protocol === "file:" || location.hostname.endsWith("github.io")) ? WORKER : "";
const GRIP = '<svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor"><circle cx="2" cy="2" r="1.5"/><circle cx="8" cy="2" r="1.5"/><circle cx="2" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="2" cy="14" r="1.5"/><circle cx="8" cy="14" r="1.5"/></g></svg>';
const isRank = q => q.t !== "best3";
const localNum = q => q.n - PAPERS["p" + q.p].from; // 1–32 within its paper (Paper 10 starts at Q345); q.n stays the site-wide ID used by the stats API
const range = (a, b) => Array.from({length: b - a}, (_, i) => a + i);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = s => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const pct = (g, m) => m ? Math.round(g / m * 100) : 0;
function uid(){ try { return crypto.randomUUID(); } catch(e) { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } }
function shuffle(a){ a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- state ----------
const STORE = "dft-sjt-mock-v5", V4 = "dft-sjt-mock-v4";
function newSet(extra){ return Object.assign({ans:{}, chk:{}, marked:false, el:0, cur:0, mode:"practice", logged:false}, extra || {}); }
function fresh(){ return {v:5, ts:0, cid:uid(), share:true, view:"practice", setId:"p1", sets:{p1:newSet(), p2:newSet(), p3:newSet(), p4:newSet(), p5:newSet(), p6:newSet(), p7:newSet(), p8:newSet(), p9:newSet(), p10:newSet(), custom:null}, att:{}, days:{}, hist:[], sent:{}, outbox:[], fb:{}, flags:{}, plan:null, mocks:[], exam:""}; }
let S = fresh();
// Rebuilds state from untrusted JSON (localStorage, IndexedDB or a pasted progress code),
// keeping only well-formed values so nothing odd can reach the page or crash rendering.
const num = (v, max = 1e9) => { v = Number(v); return Number.isFinite(v) && v >= 0 && v <= max ? v : 0; };
const isQi = i => Number.isInteger(i) && i >= 0 && i < Q.length;
function cleanAns(qi, a){
  if (!a || typeof a !== "object") return null;
  const sure = [1, 2, 3].includes(a.c) ? {c: a.c} : {}; // how sure you said you were: 1 guessing, 2 fairly sure, 3 sure
  if (isRank(Q[qi])) {
    const ord = Array.isArray(a.ord) ? a.ord.map(Number) : [];
    return ord.length === 5 && new Set(ord).size === 5 && ord.every(x => Number.isInteger(x) && x >= 0 && x < 5) ? {ord, set: !!a.set, ...sure} : null;
  }
  const p = Array.isArray(a.p) ? [...new Set(a.p.map(Number))].filter(x => Number.isInteger(x) && x >= 0 && x < 8).slice(0, 3) : [];
  return {p, ...sure};
}
function cleanSet(x, list){
  const set = newSet();
  if (!x || typeof x !== "object") return set;
  set.mode = x.mode === "exam" ? "exam" : "practice";
  set.marked = !!x.marked; set.logged = !!x.logged;
  set.el = Math.floor(num(x.el, 1e6)); set.cur = Math.floor(num(x.cur, list.length - 1));
  for (const k of Object.keys(x.ans || {})) { const i = +k; if (isQi(i) && list.includes(i)) { const a = cleanAns(i, x.ans[k]); if (a) set.ans[i] = a; } }
  for (const k of Object.keys(x.chk || {})) { const i = +k; if (isQi(i) && list.includes(i) && x.chk[k]) set.chk[i] = true; }
  if (x.qt && typeof x.qt === "object") { set.qt = {}; for (const k of Object.keys(x.qt)) { const i = +k; if (isQi(i) && list.includes(i)) set.qt[i] = Math.floor(num(x.qt[k], 1e5)); } }
  if (x.qs && typeof x.qs === "object") { set.qs = {}; for (const k of Object.keys(x.qs)) { const i = +k; if (isQi(i) && list.includes(i)) set.qs[i] = Math.floor(num(x.qs[k], 1e5)); } }
  return set;
}
function cleanCustom(c){
  if (!c || !Array.isArray(c.list)) return null;
  const list = [...new Set(c.list.map(Number))].filter(i => isQi(i) && !heldQ(i)); if (!list.length) return null; // a held paper's questions leave the quiz
  return Object.assign(cleanSet(c, list), {list, name: typeof c.name === "string" ? c.name.slice(0, 60) : "Quiz",
    kind: typeof c.kind === "string" ? c.kind.slice(0, 10) : "quick", created: num(c.created, 1e14),
    limit: Math.floor(num(c.limit, 20000)), started: !!c.started, left: !!c.left, mockNo: Math.floor(num(c.mockNo, 99))});
}
// Finished mocks are kept for ever (S.mocks), each attempt packed to what its review needs: the question list, the
// answers and the seconds per question as short strings in list order, the time used and the mock's number (0 for an
// earlier random mock). a: a ranking answer is its five option numbers in your order ("30412"), a best-three answer its
// picks ("157"), "" if not answered; q: seconds on each question ("" for none). Older copies stored the whole quiz;
// they are packed as they load (cleanArchived), keeping every answer that scores or shows in the review.
function packMock(s){
  const r = {kind: "mock", name: s.name, mockNo: s.mockNo || 0, created: s.created, limit: s.limit || MOCK_SECS, el: s.el || 0, marked: true, list: s.list.slice(),
    a: s.list.map(qi => { const x = s.ans[qi]; return !x ? "" : isRank(Q[qi]) ? (x.set ? x.ord.join("") : "") : x.p.slice().sort((p, q) => p - q).join(""); }).join(",")};
  const qt = s.qt || {}; if (s.list.some(qi => qt[qi] > 0)) r.q = s.list.map(qi => qt[qi] > 0 ? qt[qi] : "").join(",");
  if (s.mode === "practice") r.md = "practice";
  return r;
}
// A packed attempt back as a marked quiz (for its summary and review). Takes untrusted input; null if nothing usable.
function unpackMock(r){
  if (!r || typeof r !== "object" || !Array.isArray(r.list)) return null;
  const a = String(r.a || "").split(","), q = String(r.q || "").split(","), seen = new Set(), list = [], ans = {}, qt = {};
  r.list.map(Number).forEach((qi, k) => {
    if (!isQi(qi) || seen.has(qi)) return; seen.add(qi); list.push(qi);
    const ds = /^[0-7]{1,5}$/.test(a[k] || "") ? a[k].split("").map(Number) : [];
    const x = ds.length ? cleanAns(qi, isRank(Q[qi]) ? {ord: ds, set: true} : {p: ds}) : null;
    if (x && (x.set || (x.p && x.p.length))) ans[qi] = x;
    const t = Math.floor(num(q[k], 1e5)); if (t > 0) qt[qi] = t;
  });
  if (!list.length) return null;
  const set = newSet({name: typeof r.name === "string" ? r.name.slice(0, 60) : "Timed mock", kind: "mock", list, ans, created: num(r.created, 1e14), limit: Math.floor(num(r.limit, 20000)) || MOCK_SECS,
    el: Math.floor(num(r.el, 1e6)), mode: r.md === "practice" ? "practice" : "exam", marked: true, logged: true, started: true, left: false, mockNo: Math.floor(num(r.mockNo, 99))});
  for (const qi of Object.keys(ans)) set.chk[qi] = true;
  if (Object.keys(qt).length) set.qt = qt;
  return set;
}
// One saved attempt, cleaned: a packed one, or an older full copy of the quiz (packed now). null if it isn't a finished mock.
function cleanArchived(x){
  if (!x || typeof x !== "object") return null;
  if (typeof x.a !== "string") { const c = cleanCustom(x); return c && c.marked ? packMock(c) : null; }
  const s = unpackMock(x); return s ? packMock(s) : null;
}
// Adds attempts to a list of packed attempts, once each (by attempt id, created), oldest first; nothing is ever removed.
// Returns how many were new.
function addMocks(into, more){
  let n = 0;
  for (const m of more || []) if (m && !into.some(x => x.created === m.created)) { into.push(m); n++; }
  into.sort((p, q) => p.created - q.created); return n;
}
// The finished mock in the quiz slot of a copy, packed (it is also in that copy's mocks once saved).
const slotMock = s => { const c = s && s.sets && s.sets.custom; return c && c.kind === "mock" && c.limit > 0 && c.marked ? [packMock(c)] : []; };
function normalise(o){
  const s = fresh();
  if (!o || typeof o !== "object") return s;
  if (typeof o.cid === "string" && /^[A-Za-z0-9-]{8,64}$/.test(o.cid)) s.cid = o.cid;
  s.share = o.share !== false; // on unless someone turns it off
  s.ts = num(o.ts, 1e14);
  s.view = ["practice", "mocks", "results", "guide", "settings"].includes(o.view) ? o.view : "practice";
  const sets = o.sets || {};
  for (const id of Object.keys(PAPERS)) s.sets[id] = cleanSet(sets[id], range(PAPERS[id].from, PAPERS[id].to));
  const cc = cleanCustom(sets.custom); if (cc) s.sets.custom = cc;
  addMocks(s.mocks, (Array.isArray(o.mocks) ? o.mocks : []).map(cleanArchived)); addMocks(s.mocks, slotMock(s)); // every finished mock, never capped
  s.setId = s.sets[o.setId] && (o.setId === "custom" || PAPER_IDS.includes(o.setId)) ? o.setId : "p1";
  for (const k of Object.keys(o.att || {})) { const i = +k; if (isQi(i) && Array.isArray(o.att[k])) s.att[i] = o.att[k].slice(-5).map(a => { const r = {g: num(a && a.g, 20), m: num(a && a.m, 20) || 20, t: num(a && a.t, 1e14)}; const sec = Math.floor(num(a && a.s, 3600)); if (sec > 0) r.s = sec; if (a && [1, 2, 3].includes(a.c)) r.c = a.c; return r; }); }
  for (const d of Object.keys(o.days || {})) { const x = o.days[d]; if (/^\d{4}-\d{2}-\d{2}$/.test(d) && x) s.days[d] = {g: num(x.g), m: num(x.m), n: num(x.n)}; }
  s.hist = (Array.isArray(o.hist) ? o.hist : []).slice(-200).filter(h => h && typeof h === "object").map(h => ({t: num(h.t, 1e14), name: String(h.name || "Set").slice(0, 80), g: num(h.g), m: num(h.m) || 1, n: num(h.n), total: num(h.total), mode: h.mode === "exam" ? "exam" : "practice", c: num(h.c, 1e14)}));
  for (const k of Object.keys(o.sent || {})) { const i = +k; if (isQi(i)) s.sent[i] = 1; }
  for (const k of Object.keys(o.fb || {})) { const i = +k; if (isQi(i)) s.fb[i] = 1; }
  for (const k of Object.keys(o.flags || {})) { const i = +k; if (isQi(i) && o.flags[k]) s.flags[i] = 1; }
  s.outbox = (Array.isArray(o.outbox) ? o.outbox : []).filter(x => x && Number.isInteger(x.q) && x.q >= 1 && x.q <= Q.length && typeof x.a === "string" && /^[0-7]{3,5}$/.test(x.a)).slice(-300);
  s.plan = cleanPlan(o.plan);
  s.exam = typeof o.exam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.exam) ? o.exam : ""; // your SJT date (Progress), synced with the rest
  return s;
}
// The AI study plan is personal to you, so it is saved with your progress (and goes to your Sync account with it).
function cleanPlan(p){
  if (!p || typeof p !== "object" || !p.plan || typeof p.plan !== "object") return null;
  const t = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
  const pl = p.plan, pr = Array.isArray(pl.priorities) ? pl.priorities.slice(0, 3) : [];
  if (!t(pl.overview, 1500) || !pr.length) return null;
  return {at: num(p.at, 1e14), sig: t(p.sig, 40), plan: {overview: t(pl.overview, 1500), this_week: t(pl.this_week, 1500), priorities: pr.map(x => ({focus: t(x && x.focus, 120), why: t(x && x.why, 1500), read: t(x && x.read, 1500), do: t(x && x.do, 1500),
    sections: (Array.isArray(x && x.sections) ? x.sections : []).slice(0, 3).map(y => ({id: t(y && y.id, 12), title: t(y && y.title, 80)}))}))}};
}
// The question bank was rewritten in September 2026, so saved answers from v4 no longer match the options.
// Keep the browser code, sharing choice and progress history; start the papers fresh.
function carryOver(o){
  const s = fresh();
  if (o && typeof o === "object") {
    if (typeof o.cid === "string") s.cid = o.cid;
    if (typeof o.share === "boolean") s.share = o.share;
    if (o.days && typeof o.days === "object") s.days = o.days;
    if (Array.isArray(o.hist)) s.hist = o.hist.filter(h => h && typeof h === "object").map(h => Object.assign({}, h, {name: String(h.name || "Set") + " (old version)"}));
  }
  return normalise(s);
}
// Combines two copies of progress (this tab and another tab's newer save, or this device and a Sync copy) so nothing
// answered in either is lost. Every answered question is kept; one answered in both copies keeps the checked answer, or
// if both were checked the one checked more recently. Attempts, history, finished mocks, flags and timings are joined,
// a day's score keeps the fuller count, and plain settings come from the newer copy. Takes untrusted input.
// Tested by tools/test-merge.mjs.
function mergeState(mine, other){
  const a = normalise(mine), b = normalise(other), nw = b.ts > a.ts ? b : a, ol = nw === a ? b : a, m = nw;
  const lastT = (s, qi) => { const l = s.att[qi]; return l && l.length ? l[l.length - 1].t : 0; };
  const join = (x, y) => { // x from the newer copy (kept and added to), y from the older one
    for (const k of new Set([...Object.keys(y.ans), ...Object.keys(y.chk)])) {
      const xc = !!x.chk[k], yc = !!y.chk[k];
      if (!(!x.ans[k] && !xc) && !(yc && !xc) && !(yc && xc && lastT(ol, k) > lastT(nw, k))) continue;
      if (y.ans[k]) x.ans[k] = y.ans[k]; else delete x.ans[k];
      if (yc) x.chk[k] = true; else delete x.chk[k];
    }
    for (const f of ["qt", "qs"]) if (y[f]) { x[f] = x[f] || {}; for (const k of Object.keys(y[f])) x[f][k] = Math.max(x[f][k] || 0, y[f][k]); }
    x.el = Math.max(x.el, y.el); x.logged = x.logged || y.logged;
    if (y.marked && !x.marked) { x.marked = true; x.mode = y.mode; }
    if (y.list) { x.started = x.started || y.started; x.left = x.left || y.left; for (const i of y.list) if (!x.list.includes(i)) x.list.push(i); } // a rolling mistakes quiz may have grown differently in each copy
  };
  for (const id of Object.keys(PAPERS)) { join(m.sets[id], ol.sets[id]); m.sets[id].cur = a.sets[id].cur; }
  const xc = nw.sets.custom, yc = ol.sets.custom; let gone = null;
  if (xc && yc && xc.created === yc.created) { join(xc, yc); xc.cur = Math.max(0, xc.list.indexOf(a.sets.custom.list[a.sets.custom.cur])); } // same question this copy was on
  else if (yc && (!xc || yc.created > xc.created)) { m.sets.custom = yc; gone = xc; } // the more recently built quiz stays current
  else gone = yc;
  addMocks(m.mocks, ol.mocks); // m is the newer copy: every finished mock from both copies, never capped
  if (gone) addMocks(m.mocks, slotMock({sets: {custom: gone}})); addMocks(m.mocks, slotMock(m));
  for (const k of new Set([...Object.keys(nw.att), ...Object.keys(ol.att)])) {
    const seen = new Set();
    m.att[k] = [...(nw.att[k] || []), ...(ol.att[k] || [])].filter(x => { const id = x.t + "|" + x.g + "|" + x.m; return !seen.has(id) && seen.add(id); }).sort((p, q) => p.t - q.t || p.g - q.g || p.m - q.m).slice(-5);
  }
  for (const d of Object.keys(ol.days)) { const x = nw.days[d], y = ol.days[d]; if (!x || y.n > x.n || (y.n === x.n && y.m > x.m)) m.days[d] = y; }
  const hs = new Set();
  m.hist = [...nw.hist, ...ol.hist].filter(h => { const id = [h.t, h.name, h.g, h.m, h.n, h.total].join("|"); return !hs.has(id) && hs.add(id); }).sort((p, q) => p.t - q.t).slice(-200);
  for (const f of ["sent", "fb", "flags"]) Object.assign(m[f], ol[f]);
  const ob = new Set(nw.outbox.map(x => x.q + ":" + x.a));
  m.outbox = [...ol.outbox.filter(x => !ob.has(x.q + ":" + x.a)), ...nw.outbox].slice(-300);
  if (ol.plan && (!nw.plan || ol.plan.at > nw.plan.at)) m.plan = ol.plan;
  if (!m.exam) m.exam = ol.exam; // the newer copy's exam date, or the older one's if the newer has none
  m.cid = a.cid; m.view = a.view; m.setId = m.sets[a.setId] ? a.setId : "p1";
  return m;
}
const ui0 = {rewritten:false};
let timerOn = false; let autoPausedSet = null; // the practice set whose timer paused itself when an answer was checked; it restarts on the next question
// Progress lives in localStorage, with a debounced backup copy in IndexedDB in case one store is cleared.
let storageOk = true, savedAt = 0, idbTimer = null;
let knownTs = 0; // the timestamp of the copy in localStorage when this tab last read or wrote it
// quiet: only the clock changed. replace: a deliberate replacement (Clear everything, a progress code, a restore).
function save(now, quiet, replace){
  // Another tab saved since this one last looked (it was asleep, or a drag was in progress): never write over that copy.
  // A clock tick takes the newer copy; a real change is combined with it, so answers made in either tab are kept.
  const o = replace ? null : unseenCopy(), floor = o ? o.ts : replace ? storedTs() : 0;
  let combine = !!o;
  if (o && quiet && o.ts > (S.ts || 0) && !document.querySelector(".dragging")) { takeCopy(o); combine = false; }
  S.ts = Math.max(Date.now(), (S.ts || 0) + 1, floor + 1); // never go backwards, even if another device's clock was ahead; newer than any other tab's copy
  if (combine) takeCopy(mergeState(S, o));
  const json = JSON.stringify(S);
  try { localStorage.setItem(STORE, json); storageOk = true; } catch(e) { storageOk = false; report("storage", {reason: e && e.name || "write"}); }
  knownTs = S.ts; savedAt = Date.now();
  clearTimeout(idbTimer);
  if (now) idbPut(json); else idbTimer = setTimeout(() => idbPut(json), 800);
  if (!quiet && typeof scheduleSync === "function") scheduleSync();
  keepPlace();
}
// Writes the current state without changing its timestamp (moving between questions, or adopting a synced copy with
// force). If another tab has saved newer progress meanwhile, that copy is taken first (keeping this tab's place).
function persistAsIs(force){
  if (!force && !catchUp(false)) return; // a drag is in progress: its drop saves (and combines) instead
  const json = JSON.stringify(S);
  try { localStorage.setItem(STORE, json); knownTs = S.ts; } catch(e) { report("storage", {reason: e && e.name || "write"}); }
  idbPut(json);
  keepPlace();
}
// The timestamp of the copy in localStorage, which another open tab may have saved since this one last did.
function storedTs(){ try { const raw = localStorage.getItem(STORE); return raw ? num(JSON.parse(raw).ts, 1e14) : 0; } catch(e) { return 0; } }
// As the page closes or reloads: write anything not yet saved (the last few seconds of a clock) without marking it as a
// new change, which Sync would treat as fresh progress. A tab holding an older copy than another tab saved writes nothing.
function keepUnsaved(){
  let raw = null; try { raw = localStorage.getItem(STORE); } catch(e) {}
  let ts = 0; try { ts = raw ? num(JSON.parse(raw).ts, 1e14) : 0; } catch(e) {}
  if ((S.ts || 0) < ts) return;
  const json = JSON.stringify(S);
  if (json !== raw) persistAsIs(); else idbPut(json);
}
// Which view, set and question this tab is on. Kept per tab (sessionStorage survives a reload), so a reload comes back
// here even if another open tab has moved elsewhere since. The clock flags are only written as the page closes or reloads.
const PLACE = "dft-place";
function keepPlace(closing){
  try {
    const set = S.sets[S.setId], p = {view: S.view, setId: S.setId, c: (set && set.created) || 0, cur: set ? set.cur : 0};
    if (closing) { p.at = Date.now(); p.run = timerOn && !isMock(set); p.paused = autoPausedSet === S.setId; p.summary = !!ui.summary; }
    sessionStorage.setItem(PLACE, JSON.stringify(p));
  } catch(e) {}
}
function applyPlace(clock){
  let p = null; try { p = JSON.parse(sessionStorage.getItem(PLACE) || "null"); } catch(e) {}
  const set = p && typeof p.setId === "string" && S.sets[p.setId];
  if (!set || !(PAPER_IDS.includes(p.setId) || (p.setId === "custom" && set.created === p.c))) return;
  S.setId = p.setId; set.cur = Math.min(listOf(p.setId).length - 1, Math.floor(num(p.cur, 1e4)));
  if (["practice", "mocks", "results", "guide", "settings"].includes(p.view)) S.view = p.view;
  if (!clock || !(Date.now() - num(p.at, 1e14) < 120000)) return; // a running clock carries over a reload, not a visit days later
  if (p.run && !isMock(set)) timerOn = true;
  if (p.paused && !isMock(set)) autoPausedSet = p.setId;
  if (p.summary && (isMock(set) || set.kind === "mistakes") && set.marked) ui.summary = true;
}
// The copy in localStorage, if another tab has saved it since this tab last read or wrote it.
function unseenCopy(){
  try { const raw = localStorage.getItem(STORE), o = raw && JSON.parse(raw); return o && num(o.ts, 1e14) !== knownTs ? normalise(o) : null; } catch(e) { return null; }
}
// Puts another copy into S, keeping this tab's view, set and question. Sets are updated in place, so code holding the
// current set (a drag handler) keeps working on the live copy.
function takeCopy(n){
  const view = S.view, setId = S.setId, cur = S.sets[setId] && S.sets[setId].cur, onQ = setId === "custom" && S.sets.custom ? S.sets.custom.list[cur] : null;
  addMocks(n.mocks, S.mocks); addMocks(n.mocks, slotMock(S)); // a finished mock is never lost by taking another copy
  for (const id of Object.keys(n.sets)) { const x = S.sets[id], y = n.sets[id]; if (x && y && (id !== "custom" || x.created === y.created)) { for (const k of Object.keys(x)) delete x[k]; n.sets[id] = Object.assign(x, y); } }
  Object.assign(S, n); S.view = view;
  if (S.sets[setId]) { S.setId = setId; S.sets[setId].cur = cur; if (onQ != null && S.sets.custom.list.indexOf(onQ) >= 0) S.sets.custom.cur = S.sets.custom.list.indexOf(onQ); } // a quiz list may have grown in another tab
}
// A tab that was asleep, hidden or in the back/forward cache may have missed other tabs' saves. When it wakes (and on
// every save another tab makes), take a newer saved copy so this tab never writes its older one over it.
// Returns false only if a newer copy is waiting but a drag is in progress (the drop then combines the two).
function catchUp(draw){
  const n = unseenCopy();
  if (!n || n.ts <= (S.ts || 0)) return true;
  if (document.querySelector(".dragging")) return false;
  takeCopy(n); knownTs = n.ts;
  if (draw) { if (busyTyping()) pendingRender = true; else render(); }
  return true;
}
window.addEventListener("storage", e => { if (e.key === STORE && e.newValue) catchUp(true); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") catchUp(true); });
window.addEventListener("pageshow", e => { if (e.persisted) catchUp(true); });
window.addEventListener("focus", () => catchUp(true));
document.addEventListener("resume", () => catchUp(true)); // a frozen tab coming back (Chrome)
// Re-rendering rebuilds forms, so wait until the person has finished typing.
let pendingRender = false;
function busyTyping(){ const a = document.activeElement; return !!(a && a.matches && a.matches("input, textarea") && a.type !== "checkbox") || !!(document.getElementById("code-in") || {}).value || (typeof syncUi !== "undefined" && syncUi.open); }
document.addEventListener("focusout", () => setTimeout(() => { if (pendingRender && !busyTyping()) { pendingRender = false; render(); } }, 0));
window.addEventListener("pagehide", () => { clearTimeout(idbTimer); keepUnsaved(); keepPlace(true); });
function idb(){
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error("no idb"));
    const r = indexedDB.open("dft-sjt-mock", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
// The start-up read of the backup. Nothing is written to the backup until it has been read, so the first save of a
// page whose localStorage copy was lost can't replace the backup before it is restored (see the end of this file).
let idbFirst = null;
async function idbPut(json){ try { if (idbFirst) await idbFirst; const db = await idb(); db.transaction("kv", "readwrite").objectStore("kv").put(json, STORE); } catch(e) {} }
async function idbGet(){ try { const db = await idb(); return await new Promise(res => { const r = db.transaction("kv").objectStore("kv").get(STORE); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch(e) { return null; } }
function answeredCount(s){ return Object.values(s.att || {}).length; }

// ---------- set helpers ----------
function listOf(id, s = S){ const P = PAPERS[id]; if (P) return range(P.from, Math.min(P.to, Q.length)); return (s.sets.custom && s.sets.custom.list) || []; }
function setName(id){ return PAPERS[id] ? PAPERS[id].name : quizName(S.sets.custom); }
// A quiz's name on screen; a numbered mock's always comes from mockLabel(), as its saved name may be out of date.
function quizName(c){ return !c ? "Quiz" : c.kind === "mock" && c.mockNo ? mockLabel(c.mockNo) : c.name; }
const curSet = () => S.sets[S.setId];
const curList = () => listOf(S.setId);
function curQi(){ const l = curList(), set = curSet(); set.cur = Math.max(0, Math.min(l.length - 1, set.cur || 0)); return l[set.cur]; }

// A timed mock is the 56-question custom set with a countdown; flags are kept per question across every set.
const isMock = set => !!set && set.kind === "mock" && set.limit > 0;
const mockLive = set => isMock(set) && set.started && !set.marked;
const left = set => Math.max(0, set.limit - set.el);
const flagged = qi => !!S.flags[qi];
const revealed = (set, qi) => !!set.chk[qi] || (set.mode === "exam" && !!set.marked);
function ansOf(set, qi){ if (!set.ans[qi]) set.ans[qi] = isRank(Q[qi]) ? {ord:[0,1,2,3,4], set:false} : {p:[]}; return set.ans[qi]; }
function complete(set, qi){ const a = set.ans[qi]; if (!a) return false; return isRank(Q[qi]) ? !!a.set : a.p.length === 3; }
function started(set, qi){ const a = set.ans[qi]; if (!a) return false; return isRank(Q[qi]) ? !!a.set : a.p.length > 0; }
const keyRank = (q, idx) => q.k.indexOf(L[idx]) + 1;
function userRank(set, qi, idx){ const a = set.ans[qi]; return a && a.set ? a.ord.indexOf(idx) + 1 : 0; }
function optPts(set, qi, idx){
  const q = Q[qi];
  if (isRank(q)) { const r = userRank(set, qi, idx); return r ? Math.max(0, 4 - Math.abs(r - keyRank(q, idx))) : 0; }
  const a = set.ans[qi]; return (a && a.p.includes(idx) && q.k.includes(L[idx])) ? 4 : 0;
}
function qScore(set, qi){ let got = 0; Q[qi].o.forEach((_, idx) => got += optPts(set, qi, idx)); return {got, max: isRank(Q[qi]) ? 20 : 12}; }
function band(got, max){ const p = got / max; return p >= 0.8 ? "good" : p >= 0.55 ? "near" : "bad"; }
function lastAtt(qi){ const a = !heldQ(qi) && S.att[qi]; return a && a.length ? a[a.length - 1] : null; } // a held paper's attempts are kept but count nowhere

// ---------- recording attempts and community submissions ----------
function addAttempt(s, set, qi, submit = true){
  const sc = qScore(set, qi);
  const spent = set.qs && set.qs[qi] > 0 ? Math.min(3600, set.qs[qi]) : 0; // seconds the practice timer ran on this question
  (s.att[qi] = s.att[qi] || []).push(spent ? {g:sc.got, m:sc.max, t:Date.now(), s:spent} : {g:sc.got, m:sc.max, t:Date.now()});
  if (set.ans[qi] && set.ans[qi].c) s.att[qi][s.att[qi].length - 1].c = set.ans[qi].c;
  if (set.qs) delete set.qs[qi];
  if (s.att[qi].length > 5) s.att[qi] = s.att[qi].slice(-5); // keep the last 5 attempts per question
  const d = s.days[today()] = s.days[today()] || {g:0, m:0, n:0};
  d.g += sc.got; d.m += sc.max; d.n++;
  if (submit && s.share && !s.sent[qi] && complete(set, qi)) {
    const a = set.ans[qi];
    const item = {q:qi + 1, a: isRank(Q[qi]) ? a.ord.join("") : a.p.slice().sort((x, y) => x - y).join("")};
    if (spent) item.s = spent;
    s.outbox.push(item);
    s.sent[qi] = 1;
    if (s.outbox.length > 300) s.outbox = s.outbox.slice(-300);
  }
}
// Load saved progress (after the helpers above exist).
try {
  const raw = localStorage.getItem(STORE);
  if (raw) S = normalise(JSON.parse(raw));
  else { const old = localStorage.getItem(V4); if (old) { S = carryOver(JSON.parse(old)); ui0.rewritten = true; } }
} catch(e) {}
knownTs = storedTs();
idbFirst = idbGet();

// Sends queued first attempts. Returns the in-flight promise so callers can wait for it.
let flushP = null;
function flush(){
  if (flushP) return flushP;
  if (!S.outbox.length || !S.share) return Promise.resolve();
  flushP = (async () => {
    while (S.outbox.length && S.share) {
      const items = S.outbox.slice(0, 100);
      try {
        const r = await fetch(API + "/api/answers", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({client:S.cid, items})});
        if (!(r.ok || r.status === 400)) break;
        const done = new Set(items.map(x => x.q + ":" + x.a));
        S.outbox = S.outbox.filter(x => !done.has(x.q + ":" + x.a)); save();
      } catch(e) { break; }
    }
  })().finally(() => { flushP = null; });
  return flushP;
}
// Tells the dashboard a timed mock started or ended (anonymous: random browser code and the mock's creation time only).
// Events wait in a small queue and are sent in order, so one that fails (offline, server hiccup) is retried later with the time it happened.
let mockQ = []; try { const a = JSON.parse(localStorage.getItem("dft-mock-queue") || "[]"); if (Array.isArray(a)) mockQ = a.filter(e => !(e && e.event === "paper" && (PAPERS["p" + (e.no - 100)] || {}).hold)).slice(-20); } catch (e) {} // a held paper's score is never sent (100 is PAPER_BASE)
const saveMockQ = () => { try { if (mockQ.length) localStorage.setItem("dft-mock-queue", JSON.stringify(mockQ)); else localStorage.removeItem("dft-mock-queue"); } catch (e) {} };
let mockSending = false;
async function flushMockEvents(){
  if (mockSending || location.protocol === "file:" || !mockQ.length) return;
  mockSending = true;
  try {
    while (mockQ.length) {
      let r;
      try { r = await fetch(API + "/api/mock", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(mockQ[0]), keepalive:true}); } catch (e) { break; }
      if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429)) { mockQ.shift(); saveMockQ(); } else break; // a refusal that can never succeed is dropped; busy or server errors are tried again later
    }
  } finally { mockSending = false; }
}
function mockEvent(ev, set, mode){
  crumb("mock-" + ev);
  if (!S.share || location.protocol === "file:" || !set || !set.created) return;
  const e = {client:S.cid, run:set.created, event:ev, mode: mode || (window.Exam && Exam.isOpen() ? "exam" : "plain"), at:Date.now()};
  if (set.mockNo) e.no = set.mockNo; // which numbered mock (the server ignores fields it doesn't use)
  if (set.mockNo && ev !== "start") { let g = 0, m = 0; set.list.forEach(qi => { const x = qScore(set, qi); g += x.got; m += x.max; }); e.p = pct(g, m); } // the score as a percentage, for "better than X% of people who sat this mock"
  mockQ.push(e);
  if (mockQ.length > 20) mockQ.shift();
  saveMockQ(); flushMockEvents();
}
function logSetIfDone(id){
  const set = S.sets[id], list = listOf(id);
  if (set.logged || !list.length) return;
  if (!list.every(qi => revealed(set, qi))) return;
  let g = 0, m = 0, n = 0;
  list.forEach(qi => { if (started(set, qi)) { const s = qScore(set, qi); g += s.got; n++; } m += isRank(Q[qi]) ? 20 : 12; });
  const first = PAPERS[id] && n === list.length && firstFull(S.hist, setName(id), list.length) == null; // the first time every question of this paper is answered
  S.hist.push({t:Date.now(), name:setName(id), g, m, n, total:list.length, mode:set.mode, c: isMock(set) ? set.created : 0});
  set.logged = true;
  if (first && S.share && location.protocol !== "file:") { // for "better than X% of people" on Progress: the score only, queued and sent like a mock event
    mockQ.push({client: S.cid, run: Date.now(), event: "paper", no: PAPER_BASE + +id.slice(1), p: pct(g, m), at: Date.now()});
    if (mockQ.length > 20) mockQ.shift();
    saveMockQ(); flushMockEvents();
  }
}

// ---------- community stats ----------
const stats = {};
async function loadStats(qi, force){
  const st = stats[qi];
  if (st && !force && (st.state !== "error" || Date.now() - st.at < 60000)) return;
  stats[qi] = {state:"loading"};
  try {
    const r = await fetch(API + "/api/stats?q=" + (qi + 1), {cache:"no-store"});
    stats[qi] = r.ok ? {state:"ok", data: await r.json()} : {state: r.status === 503 ? "off" : "error", at:Date.now()};
  } catch(e) { stats[qi] = {state:"error", at:Date.now()}; }
  const box = document.getElementById("stats-" + qi);
  if (box) box.outerHTML = statsHtml(qi);
}
function statsHtml(qi){
  const st = stats[qi], q = Q[qi];
  if (!st) return `<div class="stats" id="stats-${qi}"><button type="button" class="btn small statsopen" data-act="show-stats" aria-expanded="false">Show how others answered</button>${fbHtml(qi, null)}</div>`;
  if (st.state === "loading") return `<div class="stats" id="stats-${qi}"><p class="muted">Loading how others answered…</p></div>`;
  if (st.state === "off") return `<div class="stats" id="stats-${qi}">${fbHtml(qi, null)}</div>`;
  if (st.state !== "ok") return `<div class="stats" id="stats-${qi}"><p class="muted">Couldn’t load how others answered. <button type="button" class="btn small" data-act="show-stats">Try again</button></p>${fbHtml(qi, null)}</div>`;
  const d = st.data;
  let h = `<div class="stats" id="stats-${qi}"><p class="xhead">How others answered · ${d.n} ${d.n === 1 ? "person" : "people"}</p>`;
  if (d.n < d.min) {
    h += `<p class="muted">Community stats appear once ${d.min} people have answered this question. ${S.share ? "Your answer has been counted." : "Turn on anonymous sharing at the bottom of Settings to add yours."}</p>`;
  } else if (isRank(q)) {
    h += `<p class="muted">Each row is one option, in the key’s order. The boxes show what share of people put it 1st, 2nd, 3rd, 4th or 5th.</p><div class="heat" role="table" aria-label="How others ranked each option">`;
    h += `<div class="hrow hhead" role="row"><span role="columnheader"><span class="sr-only">Option</span></span>${["1st","2nd","3rd","4th","5th"].map(n => `<span role="columnheader">${n}</span>`).join("")}<span role="columnheader">Same as key</span></div>`;
    q.k.split("").forEach(ch => {
      const o = L.indexOf(ch), row = d.pos[o], kp = keyRank(q, o) - 1, tot = row.reduce((a, b) => a + b, 0) || 1;
      h += `<div class="hrow" role="row"><span class="letter" role="rowheader">${ch}</span>` + row.map((c, p) => {
        const share = c / tot;
        return `<span role="cell" class="hcell${p === kp ? " key" : ""}${share >= 0.5 ? " hi" : ""}" style="--a:${(0.08 + share * 0.92).toFixed(2)}" title="${Math.round(share * 100)}% put ${ch} ${["1st","2nd","3rd","4th","5th"][p]}${p === kp ? " (the key’s position)" : ""}">${share >= 0.1 ? Math.round(share * 100) + "%" : `<span class="sr-only">${Math.round(share * 100)}%</span>`}</span>`;
      }).join("") + `<span class="hagree" role="cell">${Math.round(row[kp] / tot * 100)}%</span></div>`;
    });
    h += `</div><p class="hlegend"><span><i class="hcell key" style="--a:.08"></i>Where the key puts it</span><span><i class="hcell" style="--a:.2"></i><i class="hcell" style="--a:.6"></i><i class="hcell" style="--a:1"></i>Darker = more people</span></p>`;
  } else {
    h += `<div class="picks">`;
    q.o.forEach((_, o) => {
      const share = d.pick[o] / d.n, key = q.k.includes(L[o]);
      h += `<div class="prow"><span class="letter">${L[o]}</span><div class="pbar"><i style="width:${Math.round(share * 100)}%"></i></div><span class="pval">${Math.round(share * 100)}%${key ? ' <b class="kbadge">key</b>' : ""}</span></div>`;
    });
    h += `</div>`;
  }
  return h + fbHtml(qi, d) + `</div>`;
}
// "I disagree with this key" is always available, whether or not the community stats are open.
function fbHtml(qi, d){
  if (S.fb[qi]) return `<p class="muted fbdone">Thanks. Your feedback on this key was sent.</p>`;
  if (ui.fbOpen === qi) return `<div class="fbform"><label for="fb-${qi}">What would you change, and why? (optional)</label><textarea id="fb-${qi}" maxlength="500" rows="3"></textarea><div class="row"><button type="button" class="btn small primary" data-act="send-fb">Send</button><button type="button" class="btn small" data-act="cancel-fb">Cancel</button></div></div>`;
  return `<div class="fbline"><button type="button" class="btn small" data-act="disagree">I disagree with this key</button>${d && d.disagree ? `<span class="muted">${d.disagree} ${d.disagree === 1 ? "person has" : "people have"} disagreed</span>` : ""}</div>`;
}

// ---------- UI state ----------
let ui = {warn:false, confirmReset:false, confirmMark:false, building:false, fbOpen:null, code:"", codeMsg:"", confirmLoad:false, confirmWipe:false, summary:false, popped:null, warned:{}, rdet:{}};
const FLAG = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13M3 2.5h8.5l-1.8 3 1.8 3H3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
let installPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; if (S.view === "settings") render(); });

// ---------- rendering: shell ----------
// noPanel: skip rebuilding the side panel (moving a ranking option changes nothing it shows until the answer is checked).
function render(noPanel){
  // a mock whose time ran out while paused or on another device is marked as soon as it is shown
  if (S.view === "practice" && !ui.building) { const st = curSet(); if (mockLive(st) && left(st) <= 0) { timeUp(); return; } }
  keepFocus(() => renderAll(noPanel));
  centerStrips();
}
// On phones the paper tabs and the question numbers are single scrolling rows; keep the current one in the middle of the row.
function centerStrips(){
  if (!window.matchMedia) return;
  if (matchMedia("(max-width:640px)").matches) { const sb = document.querySelector(".setbar"), t = sb && sb.querySelector('.ptab[aria-selected="true"]'); if (sb && t) sb.scrollLeft = Math.max(0, t.offsetLeft - (sb.clientWidth - t.offsetWidth) / 2); }
  if (matchMedia("(max-width:459px)").matches) { const g = document.getElementById("grid"), c = g && g.querySelector(".cell.cur"); if (g && c) g.scrollLeft = Math.max(0, c.offsetLeft - (g.clientWidth - c.offsetWidth) / 2); }
}
// Rebuilding the page's HTML would drop keyboard focus, so put it back on the same control (or the nearest sensible one).
function focusKey(el){
  if (!el || el === document.body || !el.closest) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  const a = el.closest("[data-act]"); if (!a) return null;
  return "[data-act=\"" + a.dataset.act + "\"]" + ["k", "o", "d", "mode", "id", "kind", "arg", "v", "a", "nd"].filter(k => a.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join("");
}
function keepFocus(fn){
  const was = document.activeElement, key = focusKey(was), box = was && was.closest && was.closest("#panel, #card, #view-settings, #syncpanel, #view-results, #view-mocks, #resetrow");
  fn();
  if (!was || was === document.body || document.activeElement !== document.body) return;
  let t = key && document.querySelector(key);
  // a confirmation's yes/no button is gone after it closes: go back to the button that opened it
  const opener = key && key.match(/^\[data-act="([a-z-]+?)-(?:no|yes)"\]/);
  if (!t && opener) t = document.querySelector(`[data-act="${opener[1]}"]`);
  if (!t && box) { const nb = document.getElementById(box.id); t = nb && (nb.querySelector(".confirm button, [role=alert], .bh, .qnum") || nb); if (t && t === nb && !nb.hasAttribute("tabindex")) nb.setAttribute("tabindex", "-1"); }
  if (t && t.offsetParent !== null) t.focus({preventScroll: true});
}
function renderAll(noPanel){
  document.querySelectorAll("[data-view-panel]").forEach(el => el.hidden = el.dataset.viewPanel !== S.view);
  document.querySelectorAll(".views [data-v]").forEach(b => b.setAttribute("aria-current", b.dataset.v === S.view ? "page" : "false"));
  if (S.view === "practice") { renderTabs(); renderGrid(); renderCard(); if (!noPanel) renderPanelRaw(); }
  else if (S.view === "mocks") renderMocks();
  else if (S.view === "results") renderResults();
  else if (S.view === "guide") renderGuide();
  else if (S.view === "settings") renderSettings();
}

function renderTabs(){
  let h = PAPER_IDS.map(id => {
    const P = PAPERS[id], set = S.sets[id], list = listOf(id);
    const done = list.filter(qi => complete(set, qi)).length;
    return `<button type="button" class="ptab" role="tab" data-act="set" data-id="${id}" aria-selected="${S.setId === id}">${P.name}<small>${done}/${list.length}</small></button>`;
  }).join("");
  const c = S.sets.custom;
  if (c) { const done = c.list.filter(qi => complete(c, qi)).length, total = c.list.length + (rolling(c) ? nextBatch(mistakesList(), c.list, Q.length).length : 0); h += `<button type="button" class="ptab quiz" role="tab" data-act="set" data-id="custom" aria-selected="${S.setId === "custom"}">${esc(quizName(c))}<small>${done}/${total}</small></button>`; }
  document.getElementById("ptabs").innerHTML = h;
  document.getElementById("newquiz").setAttribute("aria-pressed", String(ui.building));
}

function cellHtml(set, qi, k, lower){
  let cls = "cell" + (lower ? " lo" : ""), status = "not started";
  if (revealed(set, qi)) { const s = qScore(set, qi); cls += " " + band(s.got, s.max); status = s.got + " of " + s.max + " marks"; }
  else if (started(set, qi)) { cls += " done"; status = complete(set, qi) ? "answered" : "in progress"; }
  if (k === set.cur && !ui.building) cls += " cur";
  if (flagged(qi)) { cls += " flagged"; status += ", flagged"; }
  const label = k + 1;
  return `<button type="button" class="${cls}" data-act="go" data-k="${k}" aria-label="Question ${label}, ${status}"${k === set.cur ? ' aria-current="step"' : ""}>${label}</button>`;
}
function renderGrid(){
  const set = curSet(), list = curList(), title = document.getElementById("chart-title");
  let h = "";
  if (PAPERS[S.setId] && list.length === 32) {
    const P = PAPERS[S.setId];
    title.textContent = `${P.name} · questions 1–32${P.note ? " · " + P.note : ""}`;
    const arch = (from, lower) => { let a = ""; for (let k = from; k < from + 16; k++) { if (k === from + 8) a += '<span class="mid" aria-hidden="true"></span>'; a += cellHtml(set, list[k], k, lower); } return a; };
    h = `<div class="arch">${arch(0, false)}</div><div class="occl" aria-hidden="true"></div><div class="arch">${arch(16, true)}</div>`;
  } else {
    title.textContent = rolling(set) ? `${setName(S.setId)} · ${list.length} so far · oldest mistakes first` : `${setName(S.setId)} · ${list.length} questions`;
    h = `<div class="flat">${list.map((qi, k) => cellHtml(set, qi, k, false)).join("")}</div>`;
  }
  document.getElementById("grid").innerHTML = h;
  // Reset sits quietly under the grid, away from the main controls; it still asks before clearing anything.
  const name = setName(S.setId);
  if (isMock(set) && set.marked) { // a finished mock is never cleared: it can be retaken as a fresh attempt instead
    document.getElementById("resetrow").innerHTML = set.mockNo ? `<button type="button" class="resetlink" data-act="build" data-kind="mock" data-arg="${set.mockNo}">Retake ${esc(name)}</button>` : "";
    return;
  }
  document.getElementById("resetrow").innerHTML = ui.confirmReset
    ? `<div class="confirm"><span>Clear the answers and timer for ${esc(name)}? Your Progress history is kept.</span><div class="row"><button type="button" class="btn small danger" data-act="reset-yes">Clear ${esc(name)}</button><button type="button" class="btn small" data-act="reset-no">Cancel</button></div></div>`
    : `<button type="button" class="resetlink" data-act="reset">Reset ${esc(name)}</button>`;
}

// After an answer is revealed, the cues that drive the key are highlighted in the scenario.
function markPhrases(text, qi){
  const ps = (window.KEY_PHRASES && KEY_PHRASES[qi]) || [];
  ps.forEach((p, n) => { const at = text.indexOf(p); if (at >= 0) text = text.slice(0, at) + `<mark class="kp" style="--n:${n}">${p}</mark>` + text.slice(at + p.length); });
  return text;
}
// Citations in a justification ("Std 1.5.1, 8.2.3", "GDC candour guidance") link to the standards in the guide.
const stdId = n => "guide-std-" + n.replace(/\./g, "-");
function linkCites(text){
  const STD = window.STANDARDS || {}, GM = window.GUIDANCE_MATCH || [];
  const one = n => STD[n] ? `<a class="cite" href="#${stdId(n)}" data-tip="Std ${n}: ${esc(STD[n])}">${n}</a>` : n;
  return text.replace(/\(([^()]*)\)/g, (m, inner) => {
    let t = inner.replace(/\bStd\s+([\d.]+(?:\s*[–,-]\s*[\d.]+)*)/g, (mm, nums) => "Std " + nums.replace(/\d+(?:\.\d+)*/g, one));
    GM.forEach(([re, id]) => { const g = (window.GUIDANCE || []).find(x => x.id === id); t = t.replace(new RegExp(`(^|[;,]\\s*)(${re})`), (x, pre, name) => `${pre}<a class="cite" href="#guide-g-${id}" data-tip="${esc(g ? g.name : name)}">${name}</a>`); });
    return "(" + t + ")";
  });
}
function crow(pos, o, text, cls, pts, note){
  return `<div class="crow ${cls}"><span class="pos">${pos}</span><span class="letter">${L[o]}</span><span class="ctext">${text}${note ? `<span class="cmove">${note}</span>` : ""}</span><span class="pts">${pts}</span></div>`;
}

const NTH = ["1st", "2nd", "3rd", "4th", "5th"];
// The order the explanations are read in: a ranking in the key's order; best-three with the key's three first, then your wrong picks.
function explainOrder(q, a){
  if (isRank(q)) return q.k.split("").map(c => L.indexOf(c));
  const w = i => q.k.includes(L[i]) ? 0 : a && a.p.includes(i) ? 1 : 2;
  return q.o.map((_, i) => i).sort((x, y) => w(x) - w(y) || x - y);
}
// Above each explanation: where the option belongs and where you put it.
function placeHtml(set, qi, idx){
  const q = Q[qi], a = set.ans[qi], tag = (cls, key, you) => `<span class="xpos ${cls}"><b>${key}</b>${you ? ` · ${you}` : ""}</span>`;
  if (isRank(q)) {
    const kr = keyRank(q, idx), ur = userRank(set, qi, idx);
    return !ur ? tag("none", `Belongs ${NTH[kr - 1]}`, "") : ur === kr ? tag("b4", `✓ ${NTH[kr - 1]}`, "you had it here") : tag("b" + optPts(set, qi, idx), `Belongs ${NTH[kr - 1]}`, `you put it ${NTH[ur - 1]}`);
  }
  const key = q.k.includes(L[idx]), chose = !!a && a.p.includes(idx);
  return key ? tag(chose ? "b4" : "b0", chose ? "✓ One of the best three" : "One of the best three", chose ? "you chose it" : "you didn’t choose it")
    : tag(chose ? "b0" : "none", "Not in the best three", chose ? "you chose it" : "");
}
// Phones: the key and your answer as two rows of letters, in place of the two full lists (each explanation says where its option belongs).
function stripHtml(set, qi){
  const q = Q[qi], a = set.ans[qi], rank = isRank(q), key = q.k.split("").map(c => L.indexOf(c));
  const you = !a ? [] : rank ? (a.set ? a.ord : []) : a.p.slice().sort((x, y) => x - y), names = l => l.map(o => L[o]).join(", ");
  const row = (label, l, cls) => `<span class="vl">${label}</span><span class="vs">${l.length ? l.map(o => `<i class="${cls(o)}">${L[o]}</i>`).join("") : "Not answered"}</span>`;
  return `<div class="vstrip" role="img" aria-label="Correct ${rank ? "order" : "three"}: ${names(key)}. Your answer: ${names(you) || "not answered"}.">${row("Correct", key, () => "key")}${row("You", you, o => "b" + (rank ? optPts(set, qi, o) : q.k.includes(L[o]) ? 4 : 0))}</div>`;
}
const SURE = {1: "Guessing", 2: "Fairly sure", 3: "Sure"};
function sureHtml(a){
  return `<div class="sure" role="group" aria-label="How sure are you? Optional"><span>How sure are you? <small>Optional</small></span><span class="sureb">${[1, 2, 3].map(c => `<button type="button" class="chipbtn" id="sure-${c}" data-act="sure" data-c="${c}" aria-pressed="${a.c === c}">${SURE[c]}</button>`).join("")}</span></div>`;
}
function sureNote(a, sc){
  if (!a || !a.c) return "";
  const t = a.c === 3 && sc.got / sc.max < SURE_WRONG ? "You were sure of this one. Mistakes you feel sure about are the ones most likely to repeat, so read the reasoning closely."
    : a.c === 1 && sc.got === sc.max ? `Right, but you were guessing, so it comes back in Spaced review in ${REVIEW_DAYS[0]} days.` : "";
  return t ? `<p class="surenote">${t}</p>` : "";
}
function renderCard(){
  const card = document.getElementById("card");
  if (ui.building) { card.innerHTML = builderHtml(); destroyDrag(); animateCard("build"); return; }
  const set = curSet();
  if (mockLive(set) && window.Exam && Exam.open()) return; // exam overlay (exam.js): a running timed mock is always shown full-screen
  if (isMock(set) && !set.started && !set.marked) { card.innerHTML = mockIntroHtml(set); destroyDrag(); animateCard("intro"); return; }
  if (isMock(set) && set.marked && ui.summary) { card.innerHTML = mockSummaryHtml(set); destroyDrag(); animateCard("summary"); return; }
  if (set.kind === "mistakes" && set.marked && ui.summary) { card.innerHTML = rollSummaryHtml(set); destroyDrag(); animateCard("summary"); return; }
  const list = curList(), k = set.cur, qi = curQi(), q = Q[qi], a = set.ans[qi], rev = revealed(set, qi), rank = isRank(q);
  const word = q.t === "consider" ? "important" : "appropriate";
  const where = S.setId === "custom" ? ` <span class="qfrom">· ${q.mk ? `${mockLabel(newMockOf(q))} (brand-new), question ${mockPaperList(newMockOf(q)).indexOf(qi) + 1}` : `Paper ${q.p}, question ${localNum(q)}`}</span>` : "";
  const roll = rolling(set), nleft = roll ? rollLeft() : 0, more = roll && upNext(set, 1).length > 0; // a rolling quiz has no fixed length
  let h = ui0.rewritten ? `<div class="notice"><b>The questions have been rewritten to be harder.</b> Every option is now plausible, so your earlier answers have been cleared. Your progress chart and visit history are kept. <button type="button" class="btn small" data-act="dismiss-notice">OK</button></div>` : "";
  if (mockLive(set)) h += mockBarHtml(set);
  if (isMock(set) && set.marked) h += `<div class="mxback"><button type="button" class="btn small" data-act="view" data-v="mocks">← Back to Mock exams</button><button type="button" class="btn small" data-act="summary">${esc(set.mockNo ? mockLabel(set.mockNo) : "Mock")} summary</button></div>`;
  h += `<div class="qhead"><span class="qnum" tabindex="-1">Question ${k + 1}${roll ? ` · ${nleft} mistake${nleft === 1 ? "" : "s"} left` : ` of ${list.length}`}${where}</span><div class="chips"><span class="chip type">${TYPES[q.t]}</span><span class="chip">${DOMAINS[q.d]}</span>${q.mk ? `<span class="chip newq" title="A brand-new question written for ${mockLabel(newMockOf(q))}; it is not in any practice paper">${mockLabel(newMockOf(q))} · new</span>` : q.p >= 8 ? `<span class="chip hard" title="Papers 8 to 10 are the hardest sets: harder than the Advanced papers and the live test">Expert</span>` : q.p >= 4 ? `<span class="chip hard" title="Papers 4 to 7 are deliberately harder than the live test">Advanced</span>` : ""}` +
    `<button type="button" class="flagbtn" data-act="flag" aria-pressed="${flagged(qi)}" title="Flag this question to come back to (shortcut: F)">${FLAG}<span>${flagged(qi) ? "Flagged" : "Flag"}</span></button></div></div>`;
  h += `<p class="scenario">${rev ? markPhrases(q.s, qi) : q.s}</p><p class="instr">${PROMPTS[q.t]}</p>`;
  if (!rev) {
    if (rank) {
      const ord = a ? a.ord : [0,1,2,3,4], isSet = !!(a && a.set);
      h += `<p class="rend">Most ${word}</p><ol class="rlist${isSet ? "" : " unset"}" id="rlist" aria-label="Your ranking, most ${word} first">`;
      ord.forEach((o, pos) => {
        h += `<li class="ritem" data-o="${o}"><span class="grip">${GRIP}</span><span class="letter">${L[o]}</span><span class="otext">${q.o[o][0]}</span><span class="mv">` +
          `<button type="button" class="mvb" id="mv-${qi}-${o}-up" data-act="mv" data-o="${o}" data-d="-1" aria-label="Move option ${L[o]} up"${pos === 0 ? " disabled" : ""}>↑</button>` +
          `<button type="button" class="mvb" id="mv-${qi}-${o}-down" data-act="mv" data-o="${o}" data-d="1" aria-label="Move option ${L[o]} down"${pos === 4 ? " disabled" : ""}>↓</button></span></li>`;
      });
      h += `</ol><p class="rend bottom">Least ${word}</p>`;
      if (!isSet) h += `<div class="setrow"><span>Drag the options into order, or use the arrows. If the order shown is already your answer, press Keep this order${set.mode === "exam" ? " (unconfirmed rankings score 0)" : ""}.</span><button type="button" class="btn small" data-act="keep">Keep this order</button></div>`;
    } else {
      const n = a ? a.p.length : 0;
      h += `<p class="scale${ui.warn ? " warn" : ""}"><span>${n} of 3 chosen</span><span>${ui.warn ? "Untick one first: only three can be chosen" : ""}</span></p><div class="opts">`;
      q.o.forEach(([text], idx) => {
        const picked = !!(a && a.p.includes(idx));
        h += `<button type="button" class="opt pick" id="pk-${qi}-${idx}" data-act="pick" data-o="${idx}" aria-pressed="${picked}"><span class="letter">${L[idx]}</span><span class="otext">${text}</span></button>`;
      });
      h += "</div>";
    }
    if (set.mode === "practice" && complete(set, qi)) h += sureHtml(a);
  } else {
    const sc = qScore(set, qi);
    h += `<div class="reveal"><div class="result"><div class="scoreline"><span class="sr-only">${sc.got} out of ${sc.max} marks</span><span class="sv" aria-hidden="true">${sc.got} / ${sc.max} marks</span></div>${sureNote(a, sc)}${stripHtml(set, qi)}<div class="compare"><div class="ccol"><h4>Your answer</h4><div class="crows">`;
    if (rank) {
      const ORD = ["1st", "2nd", "3rd", "4th", "5th"];
      if (a && a.set) a.ord.forEach((o, pos) => { const pts = optPts(set, qi, o), kr = keyRank(q, o);
        h += crow(pos + 1, o, q.o[o][0], "b" + pts, pts + "/4", kr === pos + 1 ? "✓ Right place" : `${kr < pos + 1 ? "↑" : "↓"} Belongs ${ORD[kr - 1]}`); });
      else h += `<div class="cempty">Not answered</div>`;
    } else {
      const picks = a ? a.p.slice().sort((x, y) => x - y) : [];
      picks.forEach(o => { const ok = q.k.includes(L[o]); h += crow(ok ? "✓" : "✗", o, q.o[o][0], ok ? "b4" : "b0", ok ? "4/4" : "0/4"); });
      if (!picks.length) h += `<div class="cempty">Not answered</div>`;
      else if (picks.length < 3) h += `<div class="cempty">${3 - picks.length} pick${picks.length === 2 ? "" : "s"} left blank</div>`;
    }
    h += `</div></div><div class="ccol key"><h4>Correct answer</h4><div class="crows">`;
    q.k.split("").forEach((ch, pos) => { const o = L.indexOf(ch); h += crow(rank ? pos + 1 : "", o, q.o[o][0], "neutral", ""); });
    h += `</div></div></div></div>`;
    h += `<div class="xcol"><p class="xhead">${rank ? "Why each option sits where it does, best first" : "Why each option is or isn’t one of the best three"}</p><div class="xlist">`;
    explainOrder(q, a).forEach((idx, i) => { const [text, why] = q.o[idx]; h += `<div class="xitem" style="--i:${i}"><span class="letter">${L[idx]}</span><div>${placeHtml(set, qi, idx)}<span class="otext">${text}</span><span class="xwhy"><b>Justification:</b> ${linkCites(why)}</span></div></div>`; });
    h += `</div></div><div class="rmore">`;
    h += `<div class="takeaway"><span class="tlabel">Pattern · ${q.a}</span>${q.tk}<a class="tlink" href="#guide-${q.g}">${THEMES[q.g]} playbook →</a></div>`;
    h += statsHtml(qi) + `</div></div>`;
  }
  h += `<div class="actions"><div class="act-l"><button type="button" class="btn" data-act="prev"${k === 0 ? " disabled" : ""}>Previous</button><button type="button" class="btn flagbig nd-only" data-act="flag" aria-pressed="${flagged(qi)}">${FLAG}<span>${flagged(qi) ? "Flagged for review" : "Flag for review"}</span></button></div><div class="act-r">`;
  if (set.mode === "practice" && rev) h += `<button type="button" class="btn" data-act="retry">Try again</button>`;
  if (set.mode === "practice" && !rev) h += `<button type="button" class="btn primary" data-act="check"${complete(set, qi) ? "" : " disabled"}>Check answer</button>`;
  if (roll && list.some(i => started(set, i) || set.chk[i]) && (more || k < list.length - 1)) h += `<button type="button" class="btn" data-act="finish-roll">Finish for now</button>`;
  if (roll && k === list.length - 1 && !more) h += `<button type="button" class="btn${rev || set.mode === "exam" ? " primary" : ""}" data-act="next"${list.some(i => started(set, i) || set.chk[i]) ? "" : " disabled"}>Finish</button></div></div>`;
  else h += `<button type="button" class="btn${rev || set.mode === "exam" ? " primary" : ""}" data-act="next"${k === list.length - 1 && !roll ? " disabled" : ""}>Next</button></div></div>`;
  if (roll && k === list.length - 1 && !more && rev) h += `<p class="hint">${qScore(set, qi).got < qScore(set, qi).max ? "No other mistakes are waiting, so this one comes back in your next round." : "That was the last mistake waiting."} Press Finish to see how this round went.</p>`;
  if (set.mode === "practice" && !rev && !complete(set, qi) && !rank) h += `<p class="hint">Choose three options, then check your answer.</p>`;
  if (set.mode === "exam" && !rev) h += `<p class="hint">Exam mode: your answers are saved and the whole set is marked when you press Mark.</p>`;
  card.innerHTML = h;
  animateCard(`${S.setId}:${qi}:${rev ? 1 : 0}`, k, rev);
  if (rev) flush(); // community stats load only when someone opens them
  initDrag();
}

// ---------- motion ----------
// The card animates only when what it shows changes (a new question, a reveal, the builder), not on every re-render.
let lastSig = "", lastK = 0, lastSet = "";
function animateCard(sig, k = 0, rev = false){
  const card = document.getElementById("card");
  if (sig === lastSig) return popPicked();
  const prevSig = lastSig, sameQ = prevSig.split(":").slice(0, 2).join(":") === sig.split(":").slice(0, 2).join(":");
  let cls = "in-fade";
  if (sameQ && rev) cls = "in-reveal";
  else if (lastSet === S.setId && /^\w+:\d+:/.test(prevSig) && /^\w+:\d+:/.test(sig)) cls = k >= lastK ? "in-next" : "in-prev";
  lastSig = sig; lastK = k; lastSet = S.setId;
  if (calm() || !prevSig) return;
  card.classList.remove("in-fade", "in-next", "in-prev", "in-reveal");
  void card.offsetWidth;
  card.classList.add(cls);
  if (cls === "in-reveal") countUp(card.querySelector(".scoreline .sv"));
}
function countUp(el){
  const m = el && el.textContent.match(/^(\d+) \/ (\d+)/); if (!m) return;
  const end = +m[1], max = m[2], t0 = performance.now(), dur = 300;
  const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = `${Math.round(end * e)} / ${max} marks`; if (p < 1) requestAnimationFrame(step); };
  el.textContent = `0 / ${max} marks`; requestAnimationFrame(step);
}
function popPicked(){
  if (ui.popped == null || calm()) return;
  const b = document.querySelector(`#card [data-act="pick"][data-o="${ui.popped}"]`); ui.popped = null;
  if (b) { b.classList.remove("popped"); void b.offsetWidth; b.classList.add("popped"); }
}
// FLIP: remember where the ranked options were, re-render, then glide each one from its old place.
function rankPositions(){ const m = {}; document.querySelectorAll("#rlist .ritem").forEach(li => m[li.dataset.o] = li.getBoundingClientRect().top); return m; }
function glide(before){
  if (calm() || !before) return;
  document.querySelectorAll("#rlist .ritem").forEach(li => {
    const dy = (before[li.dataset.o] ?? 0) - li.getBoundingClientRect().top;
    if (dy && li.animate) li.animate([{transform: `translateY(${dy}px)`}, {transform: "none"}], {duration: 240, easing: "cubic-bezier(.2,.8,.2,1)"});
  });
}

// ---------- timed mock ----------
function mockBarHtml(set){
  const list = curList(), done = list.filter(i => complete(set, i)).length, nf = list.filter(flagged).length, t = left(set);
  const cls = t <= 300 ? " crit" : t <= 900 ? " low" : "";
  return `<div class="mockbar${cls}" id="mockbar"><span class="mt" id="mclock" aria-label="Time left">${fmt(Math.floor(t))}</span>` +
    `<span class="mstat"><b>${done}</b>/${list.length} answered${nf ? ` · <b>${nf}</b> flagged` : ""}</span>` +
    `<button type="button" class="btn small" data-act="timer">${timerOn ? "Pause" : "Resume"}</button></div>`;
}
function mockIntroHtml(set){
  const n = curList().length, r = curList().filter(i => isRank(Q[i])).length;
  return `<h2 class="bh" tabindex="-1">${esc(quizName(set))}</h2><p class="lead">${n} questions in ${fmt(set.limit)}, the same length and timing as the live test.</p>` +
    `<ul class="mocklist"><li><b>${r}</b> ranking questions, then <b>${n - r}</b> best-three questions${set.mockNo ? ", the same for everyone taking this mock" : ", in random order"}.</li>${set.mockNo === NEW_MOCK || set.mockNo === NEW_MOCK2 || set.mockNo === NEW_MOCK3 ? "<li>Every question is brand new: none of them is in any practice paper.</li>" : ""}<li>The countdown stays at the top of the question. You get warnings at 15 and 5 minutes left.</li>` +
    `<li>There’s no feedback until the end. Flag anything you want to come back to, and move freely between questions.</li><li>When time runs out, the mock is marked automatically. You can also finish early.</li><li>Leaving the site pauses the clock; Pause is there if you need it, but the real test has no pause.</li></ul>` +
    `<div class="actions"><button type="button" class="btn" data-act="new">Choose a different quiz</button><button type="button" class="btn primary" data-act="mock-start">Start the clock</button></div>`;
}
function ringSvg(frac, size, stroke, cls){
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="ring ${cls || ""}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="rbg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="rfg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}" style="--c:${c}"/></svg>`;
}
function mockSummaryHtml(set){
  const list = curList(); let got = 0, max = 0, done = 0;
  const dom = {}, typ = {rank:[0,0], best3:[0,0]}, thm = {};
  list.forEach(qi => { const s = qScore(set, qi), q = Q[qi], d = dom[q.d] || (dom[q.d] = [0,0]), t = typ[isRank(q) ? "rank" : "best3"], g = thm[q.g] || (thm[q.g] = [0,0,0]);
    got += s.got; max += s.max; d[0] += s.got; d[1] += s.max; t[0] += s.got; t[1] += s.max; g[0] += s.got; g[1] += s.max; g[2]++; if (complete(set, qi)) done++; });
  const nf = list.filter(flagged).length, used = Math.min(set.el, set.limit), p = pct(got, max), qt = set.qt || {};
  const timed = list.filter(qi => qt[qi]), avg = timed.length ? Math.round(timed.reduce((a, qi) => a + qt[qi], 0) / timed.length) : 0;
  const verdict = p >= 80 ? "Excellent: you’re reading almost every scenario the way the key does." : p >= 70 ? "Strong: most of your rankings line up with the key." : p >= 60 ? "Solid, with room to tighten the middle ranks." : "Keep going: the weakest questions below are the quickest wins.";
  const bar = (label, g, m, extra) => `<div class="dom"><span>${label}${extra || ""}</span><span>${m ? pct(g, m) + "%" : "–"}</span><div class="bar"><i style="width:${pct(g, m)}%"></i></div></div>`;
  let h = `<div class="mxback"><button type="button" class="btn small" data-act="view" data-v="mocks">← Back to Mock exams</button></div><h2 class="bh" tabindex="-1">${esc(mockLabel(set.mockNo))} complete</h2><p class="muted mdate">Taken ${new Date(set.created).toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short", year: "numeric"})}${set.mockNo ? ` · attempt ${Math.max(1, mockAttempts(set.mockNo).findIndex(a => a.r.created === set.created) + 1)} of ${Math.max(1, mockAttempts(set.mockNo).length)}` : ""}</p><div class="mhero"><div class="mring">${ringSvg(max ? got / max : 0, 132, 12, band(got, max || 1))}<div class="mrc"><b>${p}%</b><span>${got} / ${max}</span></div></div>` +
    `<div class="mside"><p class="mverdict">${verdict}</p><div class="mtiles"><div><span>Time used</span><b>${fmt(Math.floor(used))}</b><small>of ${fmt(set.limit)}</small></div><div><span>Answered</span><b>${done}</b><small>of ${list.length}</small></div><div><span>Per question</span><b>${avg ? fmt(avg) : "–"}</b><small>pace ${fmt(Math.round(PACE))}</small></div></div>` +
    `<div class="mtiles mparts"><div><span>Part One · ranking</span><b>${typ.rank[1] ? pct(...typ.rank) + "%" : "–"}</b><small>${typ.rank[0]} / ${typ.rank[1]} marks</small></div><div><span>Part Two · best three</span><b>${typ.best3[1] ? pct(...typ.best3) + "%" : "–"}</b><small>${typ.best3[0]} / ${typ.best3[1]} marks</small></div></div></div></div>`;
  // the five questions that cost the most marks
  const weak = list.map((qi, k) => ({qi, k, s: qScore(set, qi)})).sort((a, b) => (a.s.got / a.s.max) - (b.s.got / b.s.max) || a.k - b.k).slice(0, 5);
  // every question that lost marks, in paper order, to jump straight to (numbered as in the review: 1 to 56)
  const lost = list.map((qi, k) => ({qi, k, s: qScore(set, qi)})).filter(x => x.s.got < x.s.max);
  if (lost.length) {
    const row = (label, xs) => xs.length ? `<div class="mlrow"><span class="plabel">${label}</span><div class="mlost">` + xs.map(x => `<button type="button" class="mlq ${band(x.s.got, x.s.max)}" data-act="review-q" data-k="${x.k}" aria-label="Question ${x.k + 1}: ${x.s.got} of ${x.s.max} marks"><span>Q${x.k + 1}</span><b>${x.s.got}/${x.s.max}</b></button>`).join("") + `</div></div>` : "";
    h += `<h3 class="bsub">Questions that lost marks · ${lost.length} of ${list.length}</h3>` + row("Part One · ranking", lost.filter(x => isRank(Q[x.qi]))) + row("Part Two · best three", lost.filter(x => !isRank(Q[x.qi]))) +
      `<p class="muted">Tap a question to see the key, your marks and the reasoning. Previous and Next then take you through the whole paper.</p>`;
  }
  h += `<h3 class="bsub">Your weakest 5</h3><div class="mweak">` + weak.map(w => { const q = Q[w.qi]; return `<button type="button" class="mwrow" data-act="review-q" data-k="${w.k}"><span class="pill ${band(w.s.got, w.s.max)}">${w.s.got}/${w.s.max}</span><span class="mwt"><b>Question ${w.k + 1} · ${THEMES[q.g]}</b><span>${esc(q.s.replace(/<[^>]+>/g, "").slice(0, 110))}…</span></span><span class="mwgo" aria-hidden="true">→</span></button>`; }).join("") + `</div>`;
  // time spent on each question
  if (timed.length) {
    const W = 640, H = 170, pl = 34, pr = 8, pt = 10, pb = 22, iw = W - pl - pr, ih = H - pt - pb, bw = iw / list.length;
    const top = Math.max(PACE * 2, ...list.map(qi => qt[qi] || 0)), yv = v => pt + ih - v / top * ih;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Time spent on each question">`;
    [0, 60, 120, 180, 240, 300].filter(v => v <= top).forEach(v => svg += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${yv(v)}" y2="${yv(v)}"/><text class="ax" x="${pl - 5}" y="${yv(v) + 4}" text-anchor="end">${v / 60}m</text>`);
    list.forEach((qi, k) => { const t = qt[qi] || 0, sc = qScore(set, qi), y0 = yv(t), x = pl + k * bw;
      svg += `<g class="tb" data-act="review-q" data-k="${k}" data-tip="Question ${k + 1} · ${fmt(t)} · ${sc.got}/${sc.max} marks"><rect class="hit" x="${x}" y="${pt}" width="${bw}" height="${ih}"/><rect class="tbar ${band(sc.got, sc.max)}" x="${x + 1}" y="${Math.min(y0, pt + ih - 2)}" width="${Math.max(1, bw - 2)}" height="${Math.max(2, pt + ih - y0)}" rx="2" style="--k:${k}"/></g>`; });
    svg += `<line class="pace" x1="${pl}" x2="${W - pr}" y1="${yv(PACE)}" y2="${yv(PACE)}"/><text class="ax pacel" x="${W - pr}" y="${yv(PACE) - 5}" text-anchor="end">live-test pace ${fmt(Math.round(PACE))}</text>`;
    svg += `<text class="ax" x="${pl}" y="${H - 5}">Q1</text><text class="ax" x="${W - pr}" y="${H - 5}" text-anchor="end">Q${list.length}</text></svg>`;
    h += `<h3 class="bsub">Time per question</h3><div class="chartbox mtime">${svg}</div><p class="muted">Bar colour shows the score. Tap a bar to open that question.</p>`;
  }
  h += `<div class="mcols"><div><h3 class="bsub">By area</h3><div class="doms">` + Object.keys(DOMAINS).filter(d => dom[d]).map(d => bar(DOMAINS[d], dom[d][0], dom[d][1])).join("") + `</div>`;
  h += `<h3 class="bsub">By question type</h3><div class="doms">${bar("Ranking", ...typ.rank)}${bar("Best three of eight", ...typ.best3)}</div></div>`;
  h += `<div><h3 class="bsub">By theme</h3><div class="doms">` + Object.keys(thm).sort((a, b) => thm[a][0] / thm[a][1] - thm[b][0] / thm[b][1]).map(g => bar(`<a href="#guide-${g}">${THEMES[g]}</a>`, thm[g][0], thm[g][1], ` <small class="muted">${thm[g][2]}</small>`)).join("") + `</div></div></div>`;
  h += `<div class="actions"><div class="act-l">${set.mockNo ? `<button type="button" class="btn" data-act="build" data-kind="mock" data-arg="${set.mockNo}">Retake ${esc(mockLabel(set.mockNo))}</button>` : ""}<button type="button" class="btn" data-act="view" data-v="mocks">← Back to Mock exams</button></div><div class="act-r">` +
    (nf ? `<button type="button" class="btn" data-act="review-flagged">Review ${nf} flagged</button>` : "") +
    (mistakesList().length ? `<button type="button" class="btn" data-act="build" data-kind="mistakes">Practise my mistakes</button>` : "") + `<button type="button" class="btn" data-act="review-q" data-k="${weak[0] ? weak[0].k : 0}">Review weakest</button><button type="button" class="btn primary" data-act="review">Review all answers</button></div></div>`;
  return h;
}
function timeUp(){
  if (window.Exam && Exam.onTimeUp()) return; // exam overlay (exam.js): shows Time Expired, then its own completion screen and survey
  timerOn = false; autoPausedSet = null; ui.building = false;
  markSet(); S.view = "practice"; if (location.hash && location.hash !== "#practice") location.hash = "practice";
  announce("Time is up. Your mock has been marked."); render();
}

// ---------- drag to rank ----------
let sortable = null;
function destroyDrag(){ if (sortable) { try { sortable.destroy(); } catch(e) {} sortable = null; } }
function initDrag(){
  destroyDrag();
  const el = document.getElementById("rlist");
  if (!el || !window.Sortable) return;
  const set = curSet(), qi = curQi();
  const buzz = ms => { try { if (navigator.vibrate && !calm()) navigator.vibrate(ms); } catch(e) {} };
  // The whole row drags. On touch a short hold picks it up (a quick swipe still scrolls the page), and the grip picks it up at once.
  const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const HOLD = touch ? 150 : 220;
  sortable = Sortable.create(el, {
    animation: calm() ? 0 : 240, easing: "cubic-bezier(.2,.8,.2,1)",
    forceFallback: true, fallbackOnBody: true, fallbackTolerance: touch ? 0 : 3,
    delayOnTouchOnly: true, delay: HOLD, touchStartThreshold: touch ? 8 : 6,
    direction: "vertical", swapThreshold: 0.6, invertSwap: false,
    scroll: true, scrollSensitivity: 90, scrollSpeed: 14, bubbleScroll: true,
    filter: ".mvb", preventOnFilter: false, ghostClass: "ghost", chosenClass: "chosen", dragClass: "dragging",
    onChoose: () => buzz(6),
    onStart: evt => { el.classList.add("sorting"); document.body.classList.add("is-sorting"); const d = document.querySelector(".dragging"); if (d) d.dataset.pos = evt.oldIndex + 1; },
    onChange: evt => { buzz(3); const d = document.querySelector(".dragging"); if (d) d.dataset.pos = evt.newIndex + 1; },
    onEnd: evt => {
      crumb("drag");
      el.classList.remove("sorting"); document.body.classList.remove("is-sorting");
      const a = ansOf(set, qi), before = a.ord.join(""), wasSet = a.set;
      a.ord = [...el.children].map(li => +li.dataset.o);
      if (before === a.ord.join("") && !wasSet) return; // picked up and put back: not an answer yet
      a.set = true; save();
      // Update in place instead of rebuilding the card, so the list doesn't flash or jump on drop.
      el.classList.remove("unset");
      [...el.children].forEach((li, pos) => {
        const up = li.querySelector('[data-d="-1"]'), dn = li.querySelector('[data-d="1"]');
        if (up) up.disabled = pos === 0; if (dn) dn.disabled = pos === el.children.length - 1;
      });
      if (!wasSet) { document.querySelector("#card .setrow")?.remove(); const chk = document.querySelector('#card [data-act="check"]'); if (chk) chk.disabled = false; }
      if (!calm() && evt.item && before !== a.ord.join("")) { evt.item.classList.remove("settled"); void evt.item.offsetWidth; evt.item.classList.add("settled"); buzz(10); }
      announce(`Option ${L[+evt.item.dataset.o]} moved to position ${evt.newIndex + 1}.`);
      renderGrid(); renderTabs();
      if (!wasSet && set.mode !== "practice") renderPanel(); // the panel only counts answers; in practice it waits for Check
    }
  });
  // A press on the grip picks the row up at once; anywhere else waits for the short hold.
  if (!el._grab) {
    el._grab = true;
    const grab = e => { if (sortable) sortable.option("delay", e.target.closest && e.target.closest(".grip") ? 0 : HOLD); };
    el.addEventListener("pointerdown", grab, true);
    el.addEventListener("touchstart", grab, { capture: true, passive: true });
  }
}

// ---------- quiz builder ----------
// The order "Practise my mistakes" brings questions back in: oldest mistakes first, so what you got wrong long ago comes
// back before what you got wrong today. A mistake is a question whose latest attempt lost marks (g < m); full marks clear
// it until a later attempt loses marks again. Mistakes are grouped by whole days since that attempt, longest ago first;
// within the same day, the bigger share of marks lost comes first, then the question wrong on more of its saved attempts,
// then the earlier attempt. The last 24 hours come last and strictly in the order they happened, so a question just got
// wrong again goes to the very bottom, behind every older mistake. Ties go to the lower question number. A missing time
// counts as long ago and a missing maximum as 20, as normalise() does.
// Pure: att is S.att ({question index: [{g, m, t}, ...]}), now is a time in ms. Tested by tools/test-mistakes.mjs.
function mistakeOrder(att, now){
  const out = [], lost = a => { const m = Number(a && a.m) || 20; return (m - (Number(a && a.g) || 0)) / m; };
  for (const k of Object.keys(att || {})) {
    const l = att[k], qi = Number(k);
    if (!Array.isArray(l) || !l.length || !Number.isInteger(qi) || qi < 0) continue;
    const x = l[l.length - 1], t = Number(x && x.t) || 0;
    if (!(lost(x) > 0)) continue;
    out.push({qi, day: Math.max(0, Math.floor((now - t) / 86400000)), lost: lost(x), wrong: l.filter(a => lost(a) > 0).length, t});
  }
  return out.sort((a, b) => b.day - a.day || (a.day ? b.lost - a.lost || b.wrong - a.wrong : 0) || a.t - b.t || a.qi - b.qi).map(x => x.qi);
}
// The next n questions from that order that aren't already waiting in the quiz (list). Questions in "again" (already
// answered in this quiz and still a mistake) may come round again. Pure.
function nextBatch(order, list, n, again){ const ok = new Set(again || []), have = new Set(list.filter(i => !ok.has(i))); return order.filter(i => !have.has(i)).slice(0, n); }
function mistakesList(){ return mistakeOrder(S.att, Date.now()).filter(i => isQi(i) && !heldQ(i)); }
// A "My mistakes" quiz rolls: it starts with the ROLL most-due mistakes and tops itself up with the next ones when you
// reach the end, until you finish or none are left. One answered with full marks is no longer a mistake, so it doesn't
// come back; one that still lost marks comes round again in the same quiz, after the older ones (never straight away:
// the question on screen is not repeated next). An older fixed one (up to 20) tops up the same way.
const ROLL = 5;
const rolling = set => !!set && set.kind === "mistakes" && Array.isArray(set.list) && !set.marked;
const rollLeft = () => mistakesList().length; // every mistake still to get right, the one on screen included
function upNext(set, n){ const here = set.list[set.cur]; return nextBatch(mistakesList(), set.list, n, set.list.filter(i => set.chk[i] && i !== here)); }
// Adds the next mistakes to the end of the quiz. One coming round again moves from its earlier place to the end, cleared
// to answer afresh (its earlier attempt stays in Results); the place stays on the same question.
function topUp(set){
  const add = upNext(set, ROLL); if (!add.length) return 0;
  const here = set.list[set.cur], moved = new Set(add);
  set.list = set.list.filter(i => !moved.has(i)).concat(add);
  for (const i of add) { delete set.ans[i]; delete set.chk[i]; if (set.qs) delete set.qs[i]; }
  set.cur = Math.max(0, set.list.indexOf(here));
  return add.length;
}
// "Finish for now": questions not started leave the queue, what was answered is marked, and the round's summary shows.
function finishRoll(){
  const set = curSet(); if (!rolling(set)) return;
  const keep = set.list.filter(qi => started(set, qi) || set.chk[qi]); if (!keep.length) return;
  const qi = set.list[set.cur]; set.list = keep; set.cur = Math.max(0, keep.indexOf(qi));
  ui.summary = true; markSet(); scrollToCard(); focusCard();
}
function rollSummaryHtml(set){
  const list = curList(), rows = list.map((qi, k) => ({qi, k, s: qScore(set, qi)}));
  let got = 0, max = 0; rows.forEach(r => { got += r.s.got; max += r.s.max; });
  const fixed = rows.filter(r => r.s.got === r.s.max).length, still = rows.length - fixed, nm = mistakesList().length, pl = n => n === 1 ? "" : "s";
  let h = `<h2 class="bh" tabindex="-1">Mistakes round finished</h2><div class="mhero"><div class="mring">${ringSvg(max ? got / max : 0, 132, 12, band(got, max || 1))}<div class="mrc"><b>${pct(got, max)}%</b><span>${got} / ${max}</span></div></div>` +
    `<div class="mside"><p class="mverdict">You revisited ${rows.length} mistake${pl(rows.length)}: ${fixed} now got full marks${still ? `, and ${still} still lost marks, so ${still === 1 ? "it comes" : "they come"} back in a later round, after older mistakes` : ""}.</p>` +
    `<p class="muted">${nm ? `${nm} mistake${pl(nm)} waiting, oldest first.` : "No mistakes waiting. Well done: every question’s latest attempt got full marks."}</p></div></div>`;
  h += `<h3 class="bsub">This round</h3><div class="mweak">` + rows.map(w => { const q = Q[w.qi]; return `<button type="button" class="mwrow" data-act="review-q" data-k="${w.k}"><span class="pill ${band(w.s.got, w.s.max)}">${w.s.got}/${w.s.max}</span><span class="mwt"><b>Question ${w.k + 1} · ${THEMES[q.g]}</b><span>${esc(q.s.replace(/<[^>]+>/g, "").slice(0, 110))}…</span></span><span class="mwgo" aria-hidden="true">→</span></button>`; }).join("") + `</div>`;
  h += `<div class="actions"><button type="button" class="btn" data-act="view" data-v="results">Progress</button><div class="act-r"><button type="button" class="btn${nm ? "" : " primary"}" data-act="review">Review answers</button>` +
    (nm ? `<button type="button" class="btn primary" data-act="build" data-kind="mistakes">Practise my mistakes</button>` : "") + `</div></div>`;
  return h;
}
// Spaced review: a question you got wrong (or guessed) and have since got fully right comes back after 2 days, then 7, then
// 21, so it is still there on the day. Right answers count once a day; a guess doesn't count, so it starts again at 2 days.
// One you get wrong again goes back to My mistakes. Returns the questions due now, most overdue first.
// Pure: att is S.att. Tested by tools/test-review.mjs.
const REVIEW_DAYS = [2, 7, 21], REVIEW_MAX = 10;
function reviewDue(att, now){
  const DAY = 864e5, full = a => !!a && a.m > 0 && a.g >= a.m, out = [];
  for (const k of Object.keys(att || {})) {
    const l = att[k]; if (!Array.isArray(l) || !l.length || !full(l[l.length - 1])) continue;
    if (!l.some(a => !full(a) || a.c === 1)) continue; // always right and never a guess: nothing to review
    let run = 0, last = 0;
    for (const a of l) { if (!full(a) || a.c === 1) { run = 0; last = 0; } else if (!run || a.t - last >= 0.8 * DAY) { run++; last = a.t; } }
    if (run > REVIEW_DAYS.length) continue; // right after every gap: learned
    const over = now - l[l.length - 1].t - REVIEW_DAYS[Math.max(0, run - 1)] * DAY;
    if (over >= 0) out.push({qi: +k, over});
  }
  return out.sort((x, y) => y.over - x.over || x.qi - y.qi).map(x => x.qi);
}
function reviewList(){ return reviewDue(S.att, Date.now()).filter(i => isQi(i) && !heldQ(i)); }
// How your confidence matched your marks, from the latest attempt at each question where you said how sure you were:
// {1: {n, g, m}, 2: ..., 3: ..., wrong: [questions you were sure of but scored under 80% on, lowest first]}. Pure.
const SURE_WRONG = 0.8;
function sureStats(att){
  const r = {1: {n: 0, g: 0, m: 0}, 2: {n: 0, g: 0, m: 0}, 3: {n: 0, g: 0, m: 0}, wrong: []}, low = [];
  for (const k of Object.keys(att || {})) {
    const l = att[k], a = Array.isArray(l) && l[l.length - 1]; if (!a || !r[a.c] || !(a.m > 0)) continue;
    r[a.c].n++; r[a.c].g += a.g; r[a.c].m += a.m;
    if (a.c === 3 && a.g / a.m < SURE_WRONG) low.push({qi: +k, p: a.g / a.m});
  }
  r.wrong = low.sort((x, y) => x.p - y.p || x.qi - y.qi).map(x => x.qi);
  return r;
}
function sureList(){ return sureStats(S.att).wrong.filter(i => isQi(i) && !heldQ(i)); }
function weakList(){ return Q.map((_, i) => i).filter(i => { const a = lastAtt(i); return a && a.g / a.m < 0.7; }).sort((x, y) => { const a = lastAtt(x), b = lastAtt(y); return a.g / a.m - b.g / b.m; }); }
function pickFresh(pool, n){
  const unseen = shuffle(pool.filter(i => !S.att[i])), seen = shuffle(pool.filter(i => S.att[i]));
  return unseen.concat(seen).slice(0, n);
}
// ---------- numbered mock papers ----------
// Mock 1 to Mock 5 are fixed papers, the same for everyone and after every update. Each has MOCK_RANK ranking-type
// questions (Part One: rank and considerations) and MOCK_BEST best-three (Part Two), and no question is in more than one
// mock. They are worked out from the question data of Papers 1 to MOCK_LAST_PAPER, using only each question's number,
// format, area, theme and paper, so rewording a question never moves it, and a later Paper 10 never reshuffles them:
// 1. Each part's questions are sorted by paper, area, theme, then a fixed scramble of the question number, and dealt in
//    turn to the five mocks; what's left over (1 ranking-type and 7 best-three today) sits out of every mock.
// 2. Pairs of questions in the same part are then swapped between two mocks (or with one sitting out) whenever that
//    makes the mocks more alike, measured as the spread across the five mocks of the count of each area, theme, paper and
//    format (ranking vs considerations), plus each part's papers and areas at half weight (sum of squared differences from
//    the average). Pairs are tried in a fixed order until no swap helps.
// 3. Within each part, a mock's questions are put in a fixed shuffled order.
// Pure: bank is Q. Returns MOCK_COUNT lists of question indices, Part One first. Tested by tools/test-mocks.mjs.
function mockPapers(bank){
  const N = MOCK_COUNT, mix = n => { let x = Math.imul(n >>> 0, 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0; return (x ^ (x >>> 16)) >>> 0; };
  const ids = new Map(), id = k => ids.has(k) ? ids.get(k) : (ids.set(k, ids.size), ids.size - 1);
  const items = bank.map((q, i) => ({i, q, n: q.n, part: q.t === "best3" ? 2 : 1})).filter(x => x.q.p >= 1 && x.q.p <= MOCK_LAST_PAPER)
    .map(x => Object.assign(x, {keys: ["d" + x.q.d, "g" + x.q.g, "p" + x.q.p, "t" + x.q.t, x.part + "p" + x.q.p, x.part + "d" + x.q.d].map(id)}));
  const W = [...ids.keys()].map(k => /^[12]/.test(k) ? 0.5 : 1), cnt = [...ids.keys()].map(() => new Array(N + 1).fill(0)), bin = new Array(items.length); // bin N = sits out
  const by = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  for (const part of [1, 2]) {
    const size = part === 1 ? MOCK_RANK : MOCK_BEST;
    items.map((x, u) => u).filter(u => items[u].part === part)
      .sort((u, v) => { const a = items[u], b = items[v]; return a.q.p - b.q.p || by(a.q.d, b.q.d) || by(a.q.g, b.q.g) || mix(a.n) - mix(b.n) || a.n - b.n; })
      .forEach((u, k) => { bin[u] = k < size * N ? k % N : N; for (const key of items[u].keys) cnt[key][bin[u]]++; });
  }
  const cost = key => { const c = cnt[key]; let s = 0, s2 = 0; for (let b = 0; b < N; b++) { s += c[b]; s2 += c[b] * c[b]; } return W[key] * (s2 - s * s / N); };
  const move = (u, from, to) => { for (const key of items[u].keys) { cnt[key][from]--; cnt[key][to]++; } };
  const ord = items.map((x, u) => u).sort((u, v) => mix(items[u].n) - mix(items[v].n) || items[u].n - items[v].n);
  for (let better = true, pass = 0; better && pass < 100; pass++) {
    better = false;
    for (let x = 0; x < ord.length; x++) for (let y = x + 1; y < ord.length; y++) {
      const u = ord[x], v = ord[y], bu = bin[u], bv = bin[v];
      if (items[u].part !== items[v].part || bu === bv) continue;
      const keys = items[u].keys.concat(items[v].keys); let d = 0; // a key both share doesn't change, so counting it twice is harmless
      for (const k of keys) d -= cost(k);
      move(u, bu, bv); move(v, bv, bu);
      for (const k of keys) d += cost(k);
      if (d < -1e-9) { bin[u] = bv; bin[v] = bu; better = true; } else { move(u, bv, bu); move(v, bu, bv); }
    }
  }
  return Array.from({length: N}, (_, m) => { const mine = items.filter((x, u) => bin[u] === m), o = x => mix(x.n * 7919 + m + 1);
    return [1, 2].flatMap(part => mine.filter(x => x.part === part).sort((a, b) => o(a) - o(b) || a.n - b.n).map(x => x.i)); });
}
// ---------- the brand-new mocks ----------
// Mock-only questions (mk in docs/questions.js, q.p = 0) are written for one mock and are in no practice paper: mk: 1 is
// Mock 1's block (Q289-344, after Papers 1-9), mk: 2 is Mock 2's (Q377-432, after Paper 10), mk: 3 is Mock 3's (Q433-488). Until you have answered one
// there, it is never picked or counted for practice: not in Quick 10, area or theme quizzes, flagged questions, the paper
// tabs or any practice total. Once answered, it is like any other question for review, Weak spots and My mistakes, which
// work from your attempts.
const mockOnly = i => !!Q[i] && !!Q[i].mk;
const PRACTICE = Q.map((_, i) => i).filter(i => !mockOnly(i) && !heldQ(i)); // the practice bank: the papers with a tab (PAPER_IDS)
const forPractice = i => !heldQ(i) && (!mockOnly(i) || !!S.att[i]); // a practice question, or a mock-only one you have already answered
const flagList = () => Object.keys(S.flags).map(Number).filter(i => isQi(i) && forPractice(i)).sort((x, y) => x - y); // the Flagged questions quiz
// A brand-new mock: all MOCK_RANK + MOCK_BEST questions marked mk (1, 2 or 3) in a fixed order. Part One is the ranking-type
// ones in a fixed shuffled order (each mock its own seed), Part Two the best-three in the order written. Empty unless there
// are exactly that many of each (tools/build.js refuses anything else). Pure: bank is Q. Tested by tools/test-newmock.mjs.
function newMockPaper(bank, mk = 1){
  const mine = bank.map((q, i) => ({q, i})).filter(x => x.q && x.q.mk === mk), one = mine.filter(x => x.q.t !== "best3").map(x => x.i), two = mine.filter(x => x.q.t === "best3").map(x => x.i);
  if (one.length !== MOCK_RANK || two.length !== MOCK_BEST) return [];
  let x = mk === 1 ? 20261026 : 20261031 + mk; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  for (let j = one.length - 1; j > 0; j--) { const r = Math.floor(rnd() * (j + 1)); [one[j], one[r]] = [one[r], one[j]]; }
  return one.concat(two);
}
// Numbers in saved attempts (mockNo) never change: 1 to 5 are the five fixed papers, 6 is Mock 1 (mk: 1), 7 is Mock 2 (mk: 2), 8 is Mock 3 (mk: 3).
const NEW_MOCK = 6, NEW_MOCK2 = 7, NEW_MOCK3 = 8;
const NEW_LIST = newMockPaper(Q), NEW_LIST2 = newMockPaper(Q, 2), NEW_LIST3 = newMockPaper(Q, 3);
const newMockOf = q => q.mk === 3 ? NEW_MOCK3 : q.mk === 2 ? NEW_MOCK2 : NEW_MOCK; // the mock a mock-only question belongs to
const NEWEST_MOCK = NEW_LIST3.length ? NEW_MOCK3 : NEW_LIST2.length ? NEW_MOCK2 : NEW_MOCK; // the card with the "Brand new questions" badge
const NEW_MOCKS_ON = [[NEW_MOCK, NEW_LIST], [NEW_MOCK2, NEW_LIST2], [NEW_MOCK3, NEW_LIST3]].filter(x => x[1].length).map(x => x[0]); // the brand-new mocks present, in order
const newMockNames = () => { const n = NEW_MOCKS_ON.map(x => mockLabel(x)); return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n.join(""); };
// THE NUMBERING SWITCH. With the brand-new questions present, the Mock exams tab lists the brand-new mocks first, as Mock 1
// (mockNo 6), Mock 2 (mockNo 7) and Mock 3 (mockNo 8), and the five fixed papers as Mock 4 to Mock 8; without them, Mock 1 to Mock 5 as before.
// Saved attempts keep their own number (mockNo) and a name that may be out of date, so every mock name on screen comes from
// mockLabel(), never the saved name.
const MOCK_ORDER = (NEW_LIST.length ? [NEW_MOCK] : []).concat(NEW_LIST2.length ? [NEW_MOCK2] : [], NEW_LIST3.length ? [NEW_MOCK3] : [], range(1, MOCK_COUNT + 1)); // in display order: Mock 1, Mock 2, Mock 3, ...
function mockLabel(no, order = MOCK_ORDER){ const k = order.indexOf(no); return k >= 0 ? "Mock " + (k + 1) : no ? "Mock " + no : "Earlier random mock"; }
const mockNoOf = (shown, order = MOCK_ORDER) => order[shown - 1] || 0; // the other way: the mock shown as "Mock 3" is mockNo 1
const mockCountWord = () => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"][MOCK_ORDER.length] || String(MOCK_ORDER.length);
let mockCache = null;
function mockPaperList(n){ if (n === NEW_MOCK) return NEW_LIST.slice(); if (n === NEW_MOCK2) return NEW_LIST2.slice(); if (n === NEW_MOCK3) return NEW_LIST3.slice(); if (!mockCache) mockCache = mockPapers(Q); return (mockCache[n - 1] || []).slice(); }
// Every finished attempt at Mock n (0: the earlier random mocks), oldest first, with its score.
const scoreCache = new Map();
function attemptScore(r){
  if (scoreCache.has(r.created)) return scoreCache.get(r.created);
  const s = unpackMock(r); let got = 0, max = 0, p1 = [0, 0], p2 = [0, 0];
  if (s) s.list.forEach(qi => { const x = qScore(s, qi), t = isRank(Q[qi]) ? p1 : p2; got += x.got; max += x.max; t[0] += x.got; t[1] += x.max; });
  const v = {got, max, p: pct(got, max), p1, p2, used: s ? Math.min(s.el, s.limit) : 0, n: s ? s.list.length : 0}; scoreCache.set(r.created, v); return v;
}
function mockAttempts(n){ return (S.mocks || []).filter(m => (m.mockNo || 0) === n).map(r => Object.assign({r}, attemptScore(r))); }
// Where Mock n stands: the attempt in the quiz slot (if unfinished), finished attempts and the best one.
function mockStatus(n){
  const c = S.sets.custom, live = !!c && isMock(c) && c.mockNo === n && !c.marked, atts = mockAttempts(n);
  const best = atts.reduce((b, a) => !b || a.p > b.p ? a : b, null);
  return {live, started: live && c.started, atts, best, word: live ? (c.started ? "In progress" : "Ready to start") : atts.length ? "Completed" : "Not started"};
}
// The mock the home-page button starts: the one in progress, else the first not yet taken (0 if all have been taken).
function nextMock(){
  const c = S.sets.custom; if (c && isMock(c) && !c.marked && c.mockNo) return c.mockNo;
  for (const n of MOCK_ORDER) if (!mockAttempts(n).length) return n;
  return 0;
}
const dayLabel = t => new Date(t).toLocaleDateString("en-GB", {day: "numeric", month: "short"});
function mockCardsHtml(){
  let h = "";
  for (const n of MOCK_ORDER) {
    const st = mockStatus(n), list = mockPaperList(n), seen = list.filter(i => S.att[i]).length, last = st.atts[st.atts.length - 1];
    const cls = st.live ? "live" : st.atts.length ? "done" : "new", go = st.live ? (st.started ? "Resume" : "Start") : st.atts.length ? "Retake" : "Start";
    h += `<button type="button" class="bcard mcard${n === NEWEST_MOCK ? " mnewcard" : ""}" data-act="build" data-kind="mock" data-arg="${n}"><b>${mockLabel(n)} <span class="mst ${cls}">${st.word}</span>${n === NEWEST_MOCK ? ` <span class="mnew">Brand new questions</span>` : ""}</b>` +
      `<span>${st.started ? `${S.sets.custom.list.filter(i => complete(S.sets.custom, i)).length} of ${list.length} answered · ${fmt(Math.floor(left(S.sets.custom)))} left` : st.atts.length ? `Best <b class="mbest">${st.best.p}%</b> · ${st.atts.length} attempt${st.atts.length === 1 ? "" : "s"} · last ${dayLabel(last.r.created)}` : `${list.length} questions · ${fmt(MOCK_SECS).replace(/:00$/, "")} minutes`}</span>` +
      `<span class="muted" title="Questions in this mock you have already answered somewhere on the site">${seen ? `${seen} of ${list.length} seen before` : "All new to you"}</span><span class="mgo">${go} →</span></button>`;
  }
  return h;
}
function builderHtml(){
  const weak = weakList().length, mist = mistakesList().length, c = S.sets.custom;
  const themeCounts = {}; PRACTICE.forEach(i => themeCounts[Q[i].g] = (themeCounts[Q[i].g] || 0) + 1);
  let h = `<h2 class="bh">Build a quiz</h2><p class="muted">${c ? `Starting a new quiz replaces “${esc(c.name)}”. Your scores so far are kept in Progress.` : "Pick a format. Your scores are saved in Progress."}</p><div class="bgrid">`;
  h += `<button type="button" class="bcard" data-act="build" data-kind="quick"><b>Quick 10</b><span>10 random questions from all papers, unseen ones first. Practice mode.</span></button>`;
  h += `<button type="button" class="bcard" data-act="build" data-kind="weak"${weak ? "" : " disabled"}><b>Weak spots</b><span>${weak ? `Up to 20 of the ${weak} questions you last scored under 70% on, lowest first.` : "Nothing yet: questions you score under 70% on will appear here."}</span></button>`;
  h += `<button type="button" class="bcard" data-act="build" data-kind="mistakes"${mist ? "" : " disabled"}><b>Practise my mistakes</b><span>${mist ? `${mist} mistake${mist === 1 ? "" : "s"} waiting (questions where your latest attempt lost marks). Oldest mistakes first, so what you got wrong long ago comes back before what you got wrong today. ${ROLL} at a time, topped up as you go; stop whenever you like.` : "Nothing yet: questions where you lose marks will appear here."}</span></button>`;
  const nr = reviewList().length;
  h += `<button type="button" class="bcard" data-act="build" data-kind="review"${nr ? "" : " disabled"}><b>Spaced review</b><span>${nr ? `${nr} question${nr === 1 ? "" : "s"} due. You got ${nr === 1 ? "it" : "them"} right after a mistake or a guess; this checks ${nr === 1 ? "it has" : "they have"} stuck. Up to ${REVIEW_MAX} at a time.` : `Nothing due: questions you put right come back here after ${REVIEW_DAYS[0]}, ${REVIEW_DAYS[1]} and ${REVIEW_DAYS[2]} days.`}</span></button>`;
  const nf = flagList().length;
  h += `<button type="button" class="bcard" data-act="build" data-kind="flagged"${nf ? "" : " disabled"}><b>Flagged questions</b><span>${nf ? `The ${nf} question${nf === 1 ? "" : "s"} you’ve flagged to come back to. Practice mode.` : "Nothing flagged yet: use the flag on any question to collect it here."}</span></button>`;
  h += `</div><div class="callout mxpoint"><div class="wrow"><span><b>Timed mocks are in the Mock exams tab:</b> ${mockCountWord()} fixed ${MOCK_RANK + MOCK_BEST}-question papers in ${MOCK_SECS / 60} minutes.</span><button type="button" class="btn small" data-act="view" data-v="mocks">Open Mock exams</button></div></div>`;
  h += `<h3 class="bsub">Focus on an area</h3><div class="chips wrap">` + Object.keys(DOMAINS).map(d => `<button type="button" class="chipbtn" data-act="build" data-kind="area" data-arg="${d}">${DOMAINS[d]}</button>`).join("") + `</div>`;
  h += `<h3 class="bsub">Focus on a theme</h3><div class="chips wrap">` + Object.keys(THEMES).map(g => `<button type="button" class="chipbtn" data-act="build" data-kind="theme" data-arg="${g}">${THEMES[g]} <small>${themeCounts[g] || 0}</small></button>`).join("") + `</div>`;
  h += `<div class="actions"><button type="button" class="btn" data-act="cancel-build">Cancel</button></div>`;
  return h;
}
// A finished mock is saved (packed) in S.mocks as soon as it is marked, and kept for ever, so its answers and review are
// never lost when something else takes the quiz slot. Safe to call again: an attempt is stored once.
function archiveMock(){
  const c = S.sets.custom; if (!c || !isMock(c) || !c.marked) return;
  S.mocks = S.mocks || []; addMocks(S.mocks, [packMock(c)]);
}
// A history row made before results were linked to their saved mock has no mock id: match it to the saved mock that was finished then
// (created up to 4 hours before the row, same number of questions, not already claimed by another row).
function histMockId(x, claimed){
  if (x.c) return x.c;
  if (!/mock/i.test(String(x.name)) && x.total !== 56) return 0;
  const pool = [S.sets.custom, ...(S.mocks || [])].filter(m => m && isMock(m) && m.marked && !claimed.has(m.created) && m.created <= x.t && x.t - m.created <= 4 * 3600000 && (!x.total || (m.list || []).length === x.total))
    .sort((a, b) => b.created - a.created);
  if (!pool.length) return 0; claimed.add(pool[0].created); return pool[0].created;
}
// A Completed-sets row's name: a numbered mock's comes from mockLabel(), as the name saved with the row may be out of date.
function histName(x, mc){ const m = mc && [S.sets.custom, ...(S.mocks || [])].find(y => y && y.kind === "mock" && y.created === mc); return m && m.mockNo ? mockLabel(m.mockNo) : x.name; }
const mockKept = c => !!c && ((S.sets.custom && S.sets.custom.created === c && S.sets.custom.marked) || (S.mocks || []).some(m => m.created === c));
function buildQuiz(kind, arg){
  const c0 = S.sets.custom;
  const no = kind === "mock" ? (MOCK_ORDER.includes(Math.floor(+arg)) ? Math.floor(+arg) : nextMock() || MOCK_ORDER[0]) : 0; // arg is the internal mockNo
  if (no && c0 && isMock(c0) && !c0.marked && c0.mockNo === no) { // this mock is already under way (or ready): carry on with it
    S.setId = "custom"; S.view = "practice"; ui.building = false; ui.warn = false; ui.summary = false;
    save(); location.hash = "practice"; if (window.Exam && Exam.open()) return; render(); scrollToCard(); return;
  }
  if (kind === "mistakes" && rolling(c0)) { // a mistakes round already going: carry on with it (it tops itself up) rather than replace it
    if (c0.cur >= c0.list.length - 1 && revealed(c0, c0.list[c0.cur]) && topUp(c0)) c0.cur++; // topUp keeps the place on this question
    S.setId = "custom"; S.view = "practice"; ui.building = false; ui.warn = false; ui.summary = false; timerOn = false; autoPausedSet = null;
    save(); location.hash = "practice"; render(); scrollToCard(); return;
  }
  if (c0 && !c0.marked && !c0.logged) {
    const done = c0.list.filter(i => started(c0, i)).length;
    if ((done || (isMock(c0) && c0.started)) && !confirm(`Start a new quiz? Your unfinished “${quizName(c0)}” (${done} of ${c0.list.length} answered) will be replaced. Questions you’ve already checked stay in Progress.`)) return;
  }
  const all = PRACTICE; // practice quizzes never pick a mock-only question
  let list = [], name = "", mode = "practice";
  if (kind === "quick") { list = pickFresh(all, 10); name = "Quick 10"; }
  else if (kind === "mock") { list = mockPaperList(no); name = mockLabel(no); mode = "exam"; } // a fixed paper (mockPapers, or the brand-new one): Part One = its ranking items, Part Two = its best-three; a retake is a fresh attempt. The name shown always comes from mockLabel(mockNo)
  else if (kind === "flagged") { list = flagList(); name = "Flagged questions"; }
  else if (kind === "weak") { list = weakList().slice(0, 20); name = "Weak spots"; }
  else if (kind === "mistakes") { list = nextBatch(mistakesList(), [], ROLL); name = "My mistakes"; } // rolling: tops up as you go
  else if (kind === "review") { list = reviewList().slice(0, REVIEW_MAX); name = "Spaced review"; }
  else if (kind === "sure") { list = sureList().slice(0, 20); name = "Sure but wrong"; }
  else if (kind === "area") { list = shuffle(pickFresh(all.filter(i => Q[i].d === arg), 12)); name = DOMAINS[arg]; }
  else if (kind === "theme") { list = shuffle(all.filter(i => Q[i].g === arg)); name = THEMES[arg]; }
  if (!list.length) return;
  archiveMock();
  S.sets.custom = newSet(Object.assign({name, kind, list, mode, created: Math.max(Date.now(), ...(S.mocks || []).map(m => m.created + 1))}, kind === "mock" ? {limit: MOCK_SECS, started: false, mockNo: no} : {})); // created is the attempt's id: never the same as a kept attempt
  S.setId = "custom"; S.view = "practice"; ui.building = false; ui.warn = false; ui.summary = false; ui.warned = {}; timerOn = false; autoPausedSet = null;
  save(); location.hash = "practice"; render(); scrollToCard();
  if (kind === "mock" && window.Exam) Exam.open(); // exam overlay (exam.js) takes over for a new timed mock
}

// ---------- side panel ----------
function renderPanel(){ keepFocus(renderPanelRaw); }
function renderPanelRaw(){
  const set = curSet(), list = curList(), name = setName(S.setId);
  let got = 0, max = 0, nrev = 0, nans = 0;
  const dom = {I:[0,0], P:[0,0], E:[0,0], T:[0,0]};
  list.forEach(qi => {
    if (complete(set, qi)) nans++;
    if (revealed(set, qi)) { const s = qScore(set, qi); got += s.got; max += s.max; dom[Q[qi].d][0] += s.got; dom[Q[qi].d][1] += s.max; nrev++; }
  });
  const mock = isMock(set);
  let h = mock
    ? `<div><p class="plabel">Mode · ${esc(name)}</p><p class="muted">${set.marked ? "Marked. Review each question’s key and reasoning." : "Exam conditions: no feedback until the mock is marked."}</p><div class="row">${set.marked && !ui.summary ? `<button type="button" class="btn small" data-act="summary">View summary</button>` : ""}<button type="button" class="btn small" data-act="view" data-v="mocks">Mock exams</button></div></div>`
    : `<div><p class="plabel">Mode · ${esc(name)}</p><div class="seg" role="group" aria-label="Mode">
    <button type="button" data-act="mode" data-mode="practice" aria-pressed="${set.mode === "practice"}"${set.marked ? " disabled" : ""}>Practice</button>
    <button type="button" data-act="mode" data-mode="exam" aria-pressed="${set.mode === "exam"}"${set.marked ? " disabled" : ""}>Exam</button></div>
    <p class="muted">${set.mode === "practice" ? "See the key and reasoning after each question." : "No feedback until you mark the whole set."}</p>${set.kind === "mistakes" && set.marked && !ui.summary ? `<button type="button" class="btn small" data-act="summary">View summary</button>` : ""}</div>`;
  h += `<div><p class="plabel">Score</p>`;
  const nleft = rolling(set) ? rollLeft() : -1, waiting = nleft >= 0 ? ` · ${nleft} mistake${nleft === 1 ? "" : "s"} left` : ""; // a rolling quiz has no fixed length
  if (nrev) h += `<div class="big">${got}<small> / ${max} · ${pct(got, max)}%</small></div><p class="muted">${nleft >= 0 ? `${nrev} marked${waiting}` : `${nrev} of ${list.length} marked · ${nans} answered`}</p>`;
  else h += `<div class="big">—</div><p class="muted">${nleft >= 0 ? `${nans} answered${waiting}.` : `${nans} of ${list.length} answered.`} ${set.mode === "practice" ? "Check an answer to see your score." : "Mark the set to see your score."}</p>`;
  h += `</div>`;
  if (nrev) {
    h += '<div class="doms">' + Object.keys(DOMAINS).map(d => { const [g, m] = dom[d]; return `<div class="dom"><span>${DOMAINS[d]}</span><span>${m ? pct(g, m) + "%" : "–"}</span><div class="bar"><i style="width:${pct(g, m)}%"></i></div></div>`; }).join("") + '</div>';
  }
  if (set.mode === "exam" && !set.marked) {
    const blanks = list.length - nans, nfl = list.filter(flagged).length;
    const what = [blanks ? `${blanks} question${blanks === 1 ? " is" : "s are"} not fully answered and will score only what’s filled in.` : "", nfl ? `${nfl} ${nfl === 1 ? "is" : "are"} still flagged.` : ""].filter(Boolean).join(" ");
    if (mock && !set.started) {}
    else if (ui.confirmMark) h += `<div class="confirm"><span>${what || "Everything is answered."} ${mock ? "Finish the mock now?" : "Mark anyway?"}</span><div class="row"><button type="button" class="btn small primary" data-act="mark-yes">${mock ? "Finish and mark" : "Mark " + esc(name)}</button><button type="button" class="btn small" data-act="mark-no">Keep going</button></div></div>`;
    else h += `<button type="button" class="btn primary" data-act="mark">${mock ? "Finish and mark mock" : "Mark " + esc(name)}</button>`;
  }
  const target = Math.round(list.length * PACE), paceK = Math.min(list.length, Math.floor(set.el / PACE) + 1);
  if (mock) {
    if (set.started) h += `<div class="divider"></div><div><p class="plabel">${set.marked ? "Time used" : "Time left"} · of ${fmt(set.limit)}</p><div class="clock"><span class="t" id="clock">${fmt(Math.floor(set.marked ? Math.min(set.el, set.limit) : left(set)))}</span>${set.marked ? "" : `<button type="button" class="btn small" data-act="timer">${timerOn ? "Pause" : "Resume"}</button>`}</div>${set.marked ? "" : `<p class="muted" id="pace">At live-test pace you’d be on question ${paceK} of ${list.length}.</p>`}</div>`;
  } else {
    h += `<div class="divider"></div><div><p class="plabel">Timer · target ${fmt(target)}</p><div class="clock"><span class="t" id="clock">${fmt(set.el)}</span><button type="button" class="btn small" data-act="timer">${timerOn ? "Pause" : (set.el ? "Resume" : "Start")}</button></div>${timerOn || autoPausedSet === S.setId ? `<p class="muted">${autoPausedSet === S.setId ? "Paused while you read the answer. It restarts on the next question." : "Pauses when you check an answer and restarts on the next question."}</p>` : ""}<p class="muted" id="pace">At live-test pace you’d be on question ${paceK} of this set.</p></div>`;
  }
  const fl = list.map((qi, k) => [qi, k]).filter(([qi]) => flagged(qi));
  h += `<div><p class="plabel">Flagged · ${fl.length}</p>` + (fl.length
    ? `<div class="flaglist">${fl.map(([qi, k]) => `<button type="button" class="fchip${k === set.cur ? " cur" : ""}" data-act="go" data-k="${k}" aria-label="Go to flagged question ${k + 1}">${k + 1}</button>`).join("")}</div><button type="button" class="btn small" data-act="next-flag">Next flagged</button>`
    : `<p class="muted">Flag a question (or press F) to come back to it. Flags stay until you remove them.</p>`) + `</div>`;
  h += `<button type="button" class="tourlink kbhint" data-act="keys">Keyboard shortcuts</button>`;
  h += storageOk
    ? `<p class="saved">✓ Progress saved on this device. It stays when you come back in this browser.</p>`
    : `<p class="saved warn">This browser isn’t saving progress (it may be a private window). Use a normal window, or copy a progress code in Settings.</p>`;
  const panel = document.getElementById("panel"), sig = `${S.setId}:${nrev}:${got}`;
  panel.innerHTML = h;
  if (panel.dataset.sig !== sig && !calm()) { panel.classList.remove("anim"); void panel.offsetWidth; panel.classList.add("anim"); }
  panel.dataset.sig = sig;
}

// ---------- progress (the Results page, renamed) ----------
// Pure helpers for the Progress page: no page state, tested by tools/test-progress.mjs.
// Whole days from day to the exam date, both "YYYY-MM-DD" (0 on the day, negative once it has passed); null without a date.
function daysLeft(exam, day){
  const t = x => /^\d{4}-\d{2}-\d{2}$/.test(x || "") ? Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) : NaN;
  const n = Math.round((t(exam) - t(day)) / 864e5); return Number.isFinite(n) ? n : null;
}
// Today's target, simple enough to explain on the page. o: mocksLeft (numbered mocks not yet taken), since (whole days since
// the last mock taken before today; Infinity if none), mistakes (waiting), unseen (practice questions never answered).
// The days up to the eve of the exam share out what is left: the untaken mocks evenly spaced (a mock day is the mock plus
// mistakes), and the mistakes and the unseen questions each spread evenly, rounded up to fives, 5 to 30 a day. The eve is
// a light day (up to 10 mistakes); exam day has none. null without a date or once it has passed.
function dailyGoal(left, o){
  if (left == null || left < 0) return null;
  const g = {mock: false, mistakes: 0, fresh: 0}; if (left === 0) return g;
  if (left === 1) { g.mistakes = Math.min(o.mistakes || 0, 10); return g; }
  const days = left - 1, share = n => n > 0 ? Math.min(n, Math.max(5, Math.min(30, Math.ceil(n / days / 5) * 5))) : 0;
  g.mock = o.mocksLeft > 0 && o.since >= Math.max(1, Math.floor(days / o.mocksLeft));
  g.mistakes = share(o.mistakes || 0);
  if (!g.mock) g.fresh = share(o.unseen || 0);
  return g;
}
// The goal in one line: "12 days left: 1 mock + 15 mistakes today".
function goalText(left, g){
  if (left == null) return "";
  if (left < 0) return "Your exam date has passed.";
  if (left === 0) return "It’s exam day: no practice today. Good luck!";
  const s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts = [g.mock ? "1 mock" : "", g.mistakes ? s(g.mistakes, "mistake") : "", g.fresh ? s(g.fresh, "new question") : ""].filter(Boolean);
  if (left === 1) return `1 day left: ${parts.length ? "just " + parts.join(" + ") + ", then rest" : "rest and skim your playbooks"}.`;
  return `${s(left, "day")} left: ${parts.length ? parts.join(" + ") + " today" : "retake your weakest mock or do a Quick 10 today"}.`;
}
// Accuracy per theme from your latest attempt at each question: {theme: {g, m, n answered, total}}. ok(i) says which
// questions count (practice ones, or a mock-only one once answered, as everywhere else).
function themeAccuracy(att, bank, themes, ok){
  const out = {}; Object.keys(themes).forEach(t => out[t] = {g: 0, m: 0, n: 0, total: 0});
  bank.forEach((q, i) => { const x = out[q.g]; if (!x || !ok(i)) return; x.total++; const l = att[i], a = l && l.length ? l[l.length - 1] : null; if (a && a.m) { x.g += a.g; x.m += a.m; x.n++; } });
  return out;
}
// The theme with the lowest share of marks among those with at least min answered (the first such in theme order on a tie); null if none.
function weakestTheme(acc, min = 3){ let w = null; for (const t of Object.keys(acc)) { const x = acc[t]; if (x.n >= min && x.m && (!w || x.g / x.m < acc[w].g / acc[w].m)) w = t; } return w; }
// Share of people (whole %, rounded down) whose first attempt scored below p. dist[v] = people who scored v%. null if nobody.
function percentile(dist, p){
  if (!Array.isArray(dist)) return null; let n = 0, below = 0;
  dist.forEach((c, v) => { c = Number(c) > 0 ? Number(c) : 0; n += c; if (v < p) below += c; });
  return n ? Math.floor(below / n * 100) : null;
}
// Practice papers are compared the same way as the mocks, as number PAPER_BASE + n (Paper 3 is 103; mocks are 1 to 99).
const PAPER_BASE = 100;
// Your first complete attempt at a set (every question answered), as a whole percentage, from the Completed sets history; null if none.
// Only complete first attempts are compared, so a partly done or repeated paper is never ranked.
function firstFull(hist, name, total){ const h = (hist || []).find(x => x && x.name === name && x.total === total && x.n === total && x.m > 0); return h ? Math.round(h.g / h.m * 100) : null; }
// How everyone scored on each numbered mock (GET /api/mock-stats), fetched once a visit; offline it is simply left out.
const peers = {};
function loadPeers(no){
  const x = peers[no]; if (x && (x.state !== "off" || Date.now() - x.at < 60000)) return;
  peers[no] = {state: "loading"};
  fetch(API + "/api/mock-stats?no=" + no).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    peers[no] = d && Number.isInteger(d.n) ? {state: "ok", data: d, fresh: true} : {state: "off", at: Date.now()};
    if (S.view === "results") keepFocus(renderResults);
  });
}
// "Better than X% of people" for score p on mock (or paper) number no; "" while loading or offline.
function peerLine(no, p){
  loadPeers(no); const st = peers[no], d = st && st.state === "ok" ? st.data : null, pc = d && d.dist ? percentile(d.dist, p) : null;
  return !d ? "" : pc != null ? `Better than <b>${pc}%</b> of people` : `Not enough results yet to compare`;
}
let goalMemo = null; // today's target stays put as you work through it (worked out once per day and exam date)
function todayGoal(){ // {left, done, mocksToday, g: today's target or null, met}
  const day = today(), left = daysLeft(S.exam, day), done = S.days[day] ? S.days[day].n : 0;
  const mockDay = r => dkey(new Date(r.created)), mocksToday = (S.mocks || []).filter(r => mockDay(r) === day).length;
  if (left == null || left < 0) return {left, done, mocksToday, g: null, met: false};
  const key = day + "|" + S.exam;
  if (!goalMemo || goalMemo.key !== key) {
    const before = (S.mocks || []).filter(r => r.mockNo && mockDay(r) < day), last = before.length ? Math.max(...before.map(r => r.created)) : 0;
    goalMemo = {key, g: dailyGoal(left, {mocksLeft: MOCK_ORDER.filter(n => !before.some(r => r.mockNo === n)).length, since: last ? daysLeft(day, mockDay({created: last})) : Infinity,
      mistakes: mistakesList().length, unseen: PRACTICE.filter(i => !S.att[i]).length})};
  }
  const g = goalMemo.g;
  return {left, done, mocksToday, g, met: left > 0 && done >= g.mistakes + g.fresh && (!g.mock || mocksToday > 0)};
}
// The one thing to do next, for the "Up next" card on the Practice page. Pure: f holds the facts homeStep() collects.
// Returns {t: title, b: a line of detail, act, kind, arg, qi, go: button text ("" = no button)}.
function nextStep(f){
  const s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, build = (t, b, go, kind, arg) => ({t, b, go, act: "build", kind, arg});
  const goal = () => { const t = goalText(f.left, f.g).replace(/^[^:]*: /, ""); return t.charAt(0).toUpperCase() + t.slice(1); }; // the card shows the countdown itself
  if (!f.answered) return {t: "Start with your first question", b: "Answer it, press Check answer, then read why each option belongs where it does.", go: "Start", act: "carry-on", qi: f.first};
  if (f.left === 0) return {t: goalText(0, f.g), b: "", go: ""};
  if (f.due) return build(`${s(f.due, "question")} due for review`, "You put these right a while ago. Getting them right again is what makes them stick.", "Start review", "review");
  if (f.g && f.met) return build("Today’s target is done", "Anything more today is a bonus.", "Quick 10", "quick");
  if (f.g && f.g.mock && f.mock && !f.mocksToday) return build(goal(), "It’s a mock day: 56 questions in 105 minutes.", `Start ${f.mockName}`, "mock", f.mock);
  if (f.g && f.g.mistakes && f.mistakes) return build(goal(), `${f.done} answered so far today.`, "Practise my mistakes", "mistakes");
  if (f.g && f.g.fresh) return build(goal(), `${f.done} answered so far today.`, "Quick 10", "quick");
  if (f.mistakes >= ROLL) return build(`${s(f.mistakes, "mistake")} to put right`, `Oldest first, ${ROLL} at a time. Stop whenever you like.`, "Practise my mistakes", "mistakes");
  if (f.paper) return {t: `Carry on with ${f.paper}`, b: `${f.paperDone} of 32 answered.`, go: "Carry on", act: "carry-on", qi: f.paperNext};
  if (f.mock) return build(`Ready for ${f.mockName}?`, "56 questions in 105 minutes, marked like the real test.", `Start ${f.mockName}`, "mock", f.mock);
  return build("Keep it fresh", "Ten questions from across the papers.", "Quick 10", "quick");
}
function homeStep(){
  const tg = todayGoal(), mk = nextMock(), ids = PAPER_IDS.slice().sort((x, y) => (y === S.setId) - (x === S.setId));
  const open = id => listOf(id).filter(i => !complete(S.sets[id], i)), pid = ids.find(id => { const n = open(id).length; return n > 0 && n < 32; });
  return {...nextStep({answered: Object.keys(S.att).length, first: listOf(ids[0])[0], due: reviewList().length, mistakes: mistakesList().length, ...tg, mock: mk, mockName: mk ? mockLabel(mk) : "",
    paper: pid ? PAPERS[pid].name : "", paperDone: pid ? 32 - open(pid).length : 0, paperNext: pid ? open(pid)[0] : 0}), left: tg.left};
}
function todayHtml(){
  const {left, done, mocksToday, g, met} = todayGoal(), day = today();
  let h = `<div class="pgoal"><p class="xhead">Today</p>`;
  if (g) {
    h += `<p class="pgline">${esc(goalText(left, g))}</p>`;
    if (left > 0) h += `<p class="muted">So far today: ${done} question${done === 1 ? "" : "s"} answered${mocksToday ? ` · ${mocksToday} mock${mocksToday === 1 ? "" : "s"} done` : ""}${met ? " · <b>goal met ✓</b>" : ""}</p>`;
    const nx = nextMock(), btns = [g.mock && nx && !mocksToday ? `<button type="button" class="btn small primary" data-act="build" data-kind="mock" data-arg="${nx}">Start ${esc(mockLabel(nx))}</button>` : "",
      g.mistakes && mistakesList().length ? `<button type="button" class="btn small${g.mock ? "" : " primary"}" data-act="build" data-kind="mistakes">Practise my mistakes</button>` : "",
      g.fresh ? `<button type="button" class="btn small" data-act="build" data-kind="quick">Quick 10</button>` : ""].filter(Boolean);
    if (btns.length && !met) h += `<div class="row">${btns.join("")}</div>`;
  } else {
    const nm = mistakesList().length;
    h += `<p class="pgline">${left == null ? "Set your SJT date for a daily target and countdown." : esc(goalText(left, null))}</p>`;
    if (nm) h += `<div class="wrow"><span class="muted">${nm} mistake${nm === 1 ? "" : "s"} waiting (questions where your latest attempt lost marks), oldest first.</span><button type="button" class="btn small" data-act="build" data-kind="mistakes">Practise my mistakes</button></div>`;
  }
  h += `<div class="pgdate"><label for="examdate">Your SJT date</label><input type="date" id="examdate" value="${esc(S.exam)}" min="${day}">${S.exam ? `<button type="button" class="btn small" data-act="exam-clear">Clear</button>` : ""}</div>`;
  if (left != null && left > 1) h += `<details class="pghow"><summary>How is this worked out?</summary><p class="muted">The days before the eve of your exam share out what’s left: mocks you haven’t taken are spaced evenly (a mock day is the mock plus mistakes), and your mistakes and never-answered questions are spread evenly, in fives, 5 to 30 a day. The day before the exam is a light day. The streak counts days in a row with at least one answer.</p></details>`;
  return h + `</div>`;
}
function themesHtml(acc){
  const ts = Object.keys(THEMES), w = weakestTheme(acc), r = t => acc[t].m ? acc[t].g / acc[t].m : 2;
  let h = `<h3 class="bsub">By theme</h3><div class="doms pgthemes">` + ts.slice().sort((a, b) => r(a) - r(b)).map(t => { const x = acc[t];
    return `<div class="dom${t === w ? " weak" : ""}"><span><a href="#guide-${t}">${THEMES[t]}</a> <small class="muted">${x.n}/${x.total}</small>${t === w ? ` <b class="pgbadge">Weakest</b>` : ""}</span><span>${x.n ? pct(x.g, x.m) + "%" : "–"}</span><div class="bar" role="img" aria-label="${THEMES[t]}: ${x.n ? pct(x.g, x.m) + "% over " + x.n + " answered" : "not answered yet"}"><i style="width:${pct(x.g, x.m)}%"></i></div></div>`; }).join("") + `</div>`;
  h += w ? `<div class="row pgdrill"><button type="button" class="btn primary" data-act="build" data-kind="theme" data-arg="${w}">Drill my weakest theme: ${THEMES[w]}</button><a class="btn" href="#guide-${w}">Read its playbook</a></div>`
    : `<p class="muted">Answer at least 3 questions in a theme to find your weakest.</p>`;
  return h;
}
// Your first attempt at each numbered mock against everyone's first attempts (first, so retakes don't flatter anyone).
function sureStatsHtml(){
  const x = sureStats(S.att), n = x[1].n + x[2].n + x[3].n, w = sureList().length; if (n < 5) return "";
  let h = `<h3 class="bsub">How sure you were</h3><div class="doms pgthemes">` + [3, 2, 1].map(c => { const y = x[c]; return `<div class="dom"><span>${SURE[c]} <small class="muted">${y.n} question${y.n === 1 ? "" : "s"}</small></span><span>${y.n ? pct(y.g, y.m) + "%" : "–"}</span><div class="bar"><i style="width:${pct(y.g, y.m)}%"></i></div></div>`; }).join("") + `</div>`;
  return h + (w ? `<div class="wrow"><span>You felt sure of <b>${w}</b> question${w === 1 ? "" : "s"} but scored under ${SURE_WRONG * 100}%. Start with ${w === 1 ? "it" : "these"}: a wrong idea you trust is the costliest kind.</span><button type="button" class="btn small" data-act="build" data-kind="sure">Practise ${w === 1 ? "it" : "them"}</button></div>` : "");
}
function peersHtml(){
  const taken = MOCK_ORDER.map(n => ({n, a: mockAttempts(n)})).filter(x => x.a.length);
  let h = `<h3 class="bsub">Mock exams</h3>`;
  if (!taken.length) return h + `<div class="wrow"><span class="muted">Finish a mock to see how your score compares with everyone who sat it.</span><button type="button" class="btn small" data-act="view" data-v="mocks">Open Mock exams</button></div>`;
  h += `<ul class="pgmocks">` + taken.map(({n, a}) => {
    const first = a[0], best = a.reduce((b, x) => x.p > b.p ? x : b, first), vs = peerLine(n, first.p);
    return `<li><span><b>${mockLabel(n)}</b> · first attempt <span class="pill ${band(first.got, first.max || 1)}">${first.p}%</span>${a.length > 1 ? ` · best ${best.p}%` : ""}</span>${vs ? `<span class="muted${peers[n].fresh ? " pg-new" : ""}">${vs}</span>` : peers[n].state === "loading" ? `<span class="muted" aria-hidden="true">&nbsp;</span>` : ""}</li>`; }).join("") + `</ul>`;
  taken.forEach(({n}) => { delete peers[n].fresh; }); // the line fades in once, when it arrives (it holds its space while loading)
  return h + `<div class="row"><button type="button" class="btn small" data-act="view" data-v="mocks">Open Mock exams</button></div>`;
}
function renderResults(){
  const el = document.getElementById("view-results");
  const answered = Q.map((_, i) => i).filter(i => lastAtt(i)), nNew = answered.filter(mockOnly).length; // nNew: brand-new mock questions answered, shown beside the practice total
  let g = 0, m = 0; answered.forEach(i => { const a = lastAtt(i); g += a.g; m += a.m; });
  const st = streaks(), left = daysLeft(S.exam, today());
  let h = `<div class="card"><h2 class="bh" tabindex="-1">Progress</h2><div class="tiles pgtiles">
    <div class="tile"><span class="tl">Exam in</span><span class="tv">${left == null ? "–" : left < 0 ? "Passed" : left === 0 ? "Today" : `${left}<small> day${left === 1 ? "" : "s"}</small>`}</span></div>
    <div class="tile"><span class="tl">Answered</span><span class="tv">${answered.length - nNew}<small> / ${PRACTICE.length}${nNew ? ` · +${nNew} brand-new` : ""}</small></span></div>
    <div class="tile"><span class="tl">Average score</span><span class="tv">${answered.length ? pct(g, m) + "%" : "–"}</span></div>
    <div class="tile"><span class="tl">Day streak</span><span class="tv">${st.cur}<small> · best ${st.best}</small></span></div></div>`;
  h += todayHtml();
  if (!answered.length) {
    el.innerHTML = h + `<p>You haven’t marked any questions yet. Check an answer in practice mode, or mark a set in exam mode, and your progress builds up here.</p><div class="actions"><button type="button" class="btn primary" data-act="view" data-v="practice">Start practising</button></div></div>`;
    return;
  }
  const byD = {}, byG = themeAccuracy(S.att, Q, THEMES, forPractice); // a mock-only question counts once answered
  Object.keys(DOMAINS).forEach(d => byD[d] = {g:0, m:0, n:0, total:0});
  Q.forEach((q, i) => { if (!forPractice(i)) return; byD[q.d].total++; const a = lastAtt(i); if (a) { byD[q.d].g += a.g; byD[q.d].m += a.m; byD[q.d].n++; } });
  const themesSorted = Object.keys(THEMES).filter(t => byG[t].n).sort((x, y) => byG[x].g / byG[x].m - byG[y].g / byG[y].m);
  h += themesHtml(byG) + sureStatsHtml() + peersHtml();
  if (window.StudyPlan) h += `<details class="rdet" data-k="studyplan"${ui.rdet.studyplan ? " open" : ""}><summary>Study plan</summary><div class="rdet-b">${StudyPlan.html()}</div></details>`;
  h += "<!--rs-->" + activityHtml();
  h += `<h3 class="bsub">Progress over time</h3>` + progressChart();
  h += `<h3 class="bsub">By area</h3><div class="doms wide">` + Object.keys(DOMAINS).map(d => { const x = byD[d]; return `<div class="dom"><span>${DOMAINS[d]} <small class="muted">${x.n}/${x.total}</small></span><span>${x.n ? pct(x.g, x.m) + "%" : "–"}</span><div class="bar"><i style="width:${pct(x.g, x.m)}%"></i></div></div>`; }).join("") + `</div>`;
  { // time per question, from practice sessions where the timer was running
    const timed = Q.map((_, i) => i).map(i => { const atts = !heldQ(i) && S.att[i] || []; for (let k = atts.length - 1; k >= 0; k--) if (atts[k].s > 0) return {i, s: atts[k].s, g: atts[k].g, m: atts[k].m}; return null; }).filter(Boolean);
    if (timed.length) {
      const avg = list => list.length ? Math.round(list.reduce((t, x) => t + x.s, 0) / list.length) : 0, byT = t => timed.filter(x => Q[x.i].t === t);
      const mm = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      const types = [["Ranking", byT("rank")], ["Considerations", byT("consider")], ["Best three", byT("best3")]].filter(([, l]) => l.length);
      const slow = timed.slice().sort((x, y) => y.s - x.s).slice(0, 5);
      h += `<h3 class="bsub">Time per question</h3><p class="muted">From practice questions answered with the timer running. The live test allows about ${mm(Math.round(PACE))} each.</p>`;
      h += `<div class="mtiles"><div><span>Average</span><b>${mm(avg(timed))}</b><small>over ${timed.length} timed question${timed.length === 1 ? "" : "s"}</small></div>` + types.map(([n, l]) => `<div><span>${n}</span><b>${mm(avg(l))}</b><small>${l.length} question${l.length === 1 ? "" : "s"}</small></div>`).join("") + `</div>`;
      h += `<p class="plabel">Slowest questions</p>` + slow.map(x => `<div class="wrow"><span><b>Q${x.i + 1}</b> · ${esc(THEMES[Q[x.i].g] || "")}</span><span>${mm(x.s)} · ${pct(x.g, x.m)}%</span>${mockOnly(x.i) ? "" : `<button type="button" class="btn small" data-act="open-q" data-qi="${x.i}">Open</button>`}</div>`).join(""); // a brand-new mock question has no paper to open it in
    }
  }
  h += `<h3 class="bsub">All themes</h3><div class="tscroll"><table class="rtable rt-theme"><thead><tr><th>Theme</th><th>Answered</th><th>Average</th><th></th></tr></thead><tbody>`;
  const themeOrder = themesSorted.concat(Object.keys(THEMES).filter(t => !byG[t].n));
  themeOrder.forEach(t => { const x = byG[t]; h += `<tr><td><a href="#guide-${t}">${THEMES[t]}</a></td><td>${x.n}/${x.total}</td><td>${x.n ? `<span class="pill ${band(x.g, x.m)}">${pct(x.g, x.m)}%</span>` : "–"}</td><td><button type="button" class="btn small" data-act="build" data-kind="theme" data-arg="${t}">Practise</button></td></tr>`; });
  h += `</tbody></table></div>`;
  h += `<h3 class="bsub">By paper</h3><div class="doms wide">` + PAPER_IDS.map(id => { const P = PAPERS[id]; let pg = 0, pm = 0, n = 0; range(P.from, P.to).forEach(i => { const a = lastAtt(i); if (a) { pg += a.g; pm += a.m; n++; } }); const ff = firstFull(S.hist, P.name, P.to - P.from), vs = ff == null ? "" : peerLine(PAPER_BASE + +id.slice(1), ff); // compared on your first complete attempt only
    return `<div class="dom"><span>${P.name} <small class="muted">${n}/32</small></span><span>${n ? pct(pg, pm) + "%" : "–"}</span><div class="bar"><i style="width:${pct(pg, pm)}%"></i></div>${ff == null ? "" : `<small class="muted pgvs">First full attempt ${ff}%${vs ? " · " + vs : ""}</small>`}</div>`; }).join("") + `</div>`;
  const hist = S.hist.filter(x => !Object.values(PAPERS).some(P => P.hold && P.name === x.name)); // a held paper's rows are kept but not shown
  if (hist.length) {
    h += `<h3 class="bsub">Completed sets</h3><div class="tscroll"><table class="rtable rt-hist"><thead><tr><th>Date</th><th>Set</th><th>Mode</th><th>Score</th></tr></thead><tbody>`;
    const claimed = new Set(hist.filter(x => x.c).map(x => x.c));
    hist.slice().reverse().forEach(x => { const mc = histMockId(x, claimed); h += `<tr><td>${new Date(x.t).toLocaleDateString("en-GB", {day:"numeric", month:"short"})}</td><td>${esc(histName(x, mc))}${mc && mockKept(mc) ? ` <button type="button" class="btn small" data-act="mock-open" data-c="${mc}">Review</button>` : ""}</td><td>${x.mode === "exam" ? "Exam" : "Practice"}</td><td>${x.g} / ${x.m} · ${pct(x.g, x.m)}%</td></tr>`; });
    h += `</tbody></table></div>`;
  }
  const html = tidyResults(h) + `</div>`;
  try { el.innerHTML = html; } catch (e) { setTimeout(() => { el.innerHTML = html; }, 0); } // Chrome throws if a focused field's blur moves nodes mid-replace; try again outside that event
}
// ---------- the Mock exams tab ----------
// Where the learner picks Mock 1 to 5 (status, attempts seen before, Start / Resume / Retake), takes it (the exam
// overlay, as before) and reviews earlier attempts: "Previous mocks" lists every finished attempt, newest first, from
// S.mocks, so each stays reviewable however long ago it was taken (earlier random mocks included).
function renderMocks(){
  const el = document.getElementById("view-mocks"); if (!el) return;
  const c = S.sets.custom, all = (S.mocks || []).map(r => Object.assign({r}, attemptScore(r))), best = {}, nth = {}, count = {};
  all.forEach(a => { const n = a.r.mockNo || 0; count[n] = (count[n] || 0) + 1; nth[a.r.created] = count[n]; if (n && (!best[n] || a.p > best[n].p)) best[n] = a; });
  let h = `<div class="card"><h2 class="bh" tabindex="-1">Mock exams</h2><p class="muted">${mockCountWord().replace(/^./, ch => ch.toUpperCase())} fixed papers of ${MOCK_RANK + MOCK_BEST} questions in ${MOCK_SECS / 60} minutes, timed and marked like the live test: Part One has ${MOCK_RANK} ranking questions, Part Two ${MOCK_BEST} best-three. No question appears in more than one mock${NEW_LIST.length ? `. ${newMockNames()} ${NEW_MOCKS_ON.length > 1 ? "are" : "is"} made entirely of brand-new questions that are not in any practice paper; ${mockLabel(1)} to ${mockLabel(MOCK_COUNT)} each have the same spread of areas, themes and papers, so they are about equally hard.` : ", and each mock has the same spread of areas, themes and papers, so they are about equally hard."} Retake any mock as often as you like; every attempt is kept below.</p>`;
  if (c && isMock(c) && !c.marked && !c.mockNo) h += `<div class="callout"><div class="wrow"><span>You have an unfinished earlier random mock (${c.list.filter(i => complete(c, i)).length} of ${c.list.length} answered).</span><button type="button" class="btn small primary" data-act="mock-quick">Resume it</button></div></div>`;
  h += `<div class="bgrid mgrid">${mockCardsHtml()}</div>`;
  h += `<h3 class="bsub" id="prev-mocks">Previous mocks${all.length ? ` · ${all.length}` : ""}</h3>`;
  if (!all.length) h += `<p class="muted">Nothing yet. When you finish a mock, it appears here with its score, and you can review every question with the key, your marks and the reasoning.</p>`;
  else h += `<ol class="mxatts">` + all.slice().reverse().map(a => { const n = a.r.mockNo || 0, isBest = n && count[n] > 1 && best[n] === a, name = mockLabel(n);
    return `<li class="mxa${isBest ? " best" : ""}"><span class="mxl"><b>${name}</b>${n ? ` · attempt ${nth[a.r.created]}` : ""} · ${dayLabel(a.r.created)}</span>` +
      `<span class="mxs"><span class="pill ${band(a.got, a.max || 1)}">${a.p}%</span>${isBest ? ` <b class="mxbadge">Best</b>` : ""}</span>` +
      `<span class="mxd">${a.got} / ${a.max} marks · Part One ${pct(...a.p1)}% · Part Two ${pct(...a.p2)}% · ${fmt(Math.floor(a.used))} used</span>` +
      `<button type="button" class="btn small" data-act="mock-open" data-c="${a.r.created}" aria-label="Review ${name}${n ? `, attempt ${nth[a.r.created]}` : ""}, ${dayLabel(a.r.created)}">Review</button></li>`; }).join("") + `</ol>`;
  el.innerHTML = h + `</div>`;
}
// The Progress page keeps the key numbers on top (your numbers, today's target, themes, mocks) and tucks everything else into
// collapsible sections, so it reads as a short page. Each section starts with an <h3 class="bsub"> heading; open/closed is remembered.
function tidyResults(h){
  const [head, tail] = h.split("<!--rs-->"); if (tail == null) return h;
  const parts = tail.split('<h3 class="bsub">').filter(Boolean).map(p => { const i = p.indexOf("</h3>"); return {title: p.slice(0, i), body: p.slice(i + 5)}; });
  const keep = [], order = ["Progress over time", "By area", "Activity", "Time per question", "All themes", "By paper", "Completed sets"];
  const shown = keep.map(t => parts.find(x => x.title === t)).filter(Boolean), folded = order.map(t => parts.find(x => x.title === t)).filter(Boolean);
  const k = t => t.toLowerCase().replace(/[^a-z]+/g, "");
  return head + shown.map(x => `<h3 class="bsub">${x.title}</h3>${x.body}`).join("") +
    folded.map(x => `<details class="rdet" data-k="${k(x.title)}"${ui.rdet[k(x.title)] ? " open" : ""}><summary>${x.title}</summary><div class="rdet-b">${x.body}</div></details>`).join("");
}
document.addEventListener("toggle", e => { const d = e.target; if (d && d.classList && d.classList.contains("rdet")) ui.rdet[d.dataset.k] = d.open; }, true);
// ---------- activity ----------
const dkey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function streaks(){
  const has = k => S.days[k] && S.days[k].n;
  const d = new Date(); if (!has(dkey(d))) d.setDate(d.getDate() - 1);
  let cur = 0; while (has(dkey(d))) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  Object.keys(S.days).filter(has).sort().forEach(k => { const t = new Date(k + "T12:00:00"); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; });
  return {cur, best, days: Object.keys(S.days).filter(has).length};
}
function activityHtml(){
  const st = streaks(), WEEKS = 20, end = new Date(); end.setHours(12, 0, 0, 0);
  const start = new Date(end); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - (WEEKS - 1) * 7);
  let week7 = 0; for (let i = 0; i < 7; i++) { const d = new Date(end); d.setDate(d.getDate() - i); const x = S.days[dkey(d)]; if (x) week7 += x.n; }
  const lvl = n => !n ? 0 : n < 5 ? 1 : n < 12 ? 2 : n < 25 ? 3 : 4;
  const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  let cells = "", months = "", lastM = -1;
  for (let w = 0; w < WEEKS; w++) {
    const wd = new Date(start); wd.setDate(wd.getDate() + w * 7);
    months += `<span style="grid-column:${w + 1}">${wd.getMonth() !== lastM ? MON[wd.getMonth()] : ""}</span>`; lastM = wd.getMonth();
    for (let i = 0; i < 7; i++) {
      const d = new Date(wd); d.setDate(d.getDate() + i);
      if (d > end) { cells += `<i class="hc out" style="grid-column:${w + 1};grid-row:${i + 1}"></i>`; continue; }
      const x = S.days[dkey(d)], n = x ? x.n : 0, lab = d.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"});
      cells += `<i class="hc l${lvl(n)}${dkey(d) === dkey(end) ? " today" : ""}" style="grid-column:${w + 1};grid-row:${i + 1}" data-tip="${lab}: ${n ? `${n} question${n === 1 ? "" : "s"} · ${pct(x.g, x.m)}%` : "no practice"}"></i>`;
    }
  }
  return `<h3 class="bsub">Activity</h3><div class="acts"><div class="streak${st.cur ? " lit" : ""}"><b>${st.cur}</b><span>day streak${st.cur ? " 🔥" : ""}</span></div>` +
    `<div><b>${st.best}</b><span>best streak</span></div><div><b>${st.days}</b><span>days practised</span></div><div><b>${week7}</b><span>questions this week</span></div></div>` +
    `<div class="acal" role="img" aria-label="Practice calendar for the last ${WEEKS} weeks, ${st.days} days practised"><div class="hmonths">${months}</div><div class="hdays"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div><div class="hgrid">${cells}</div></div>` +
    `<p class="hkey muted">Less <i class="hc l0"></i><i class="hc l1"></i><i class="hc l2"></i><i class="hc l3"></i><i class="hc l4"></i> More</p>`;
}
function progressChart(){
  const days = Object.keys(S.days).sort().slice(-30);
  if (days.length < 2) {
    const d = days[0] && S.days[days[0]];
    return `<p class="muted">${d ? `${days[0] === today() ? "Today" : new Date(days[0] + "T12:00:00").toLocaleDateString("en-GB", {day: "numeric", month: "short"})}: ${pct(d.g, d.m)}% across ${d.n} question${d.n === 1 ? "" : "s"}. ` : ""}Practise on another day to see a trend line.</p>`;
  }
  const W = 640, H = 200, pl = 36, pr = 12, pt = 12, pb = 28, iw = W - pl - pr, ih = H - pt - pb;
  const x = i => pl + (days.length === 1 ? iw / 2 : i * iw / (days.length - 1)), y = v => pt + ih - v / 100 * ih;
  const pts = days.map((d, i) => [x(i), y(pct(S.days[d].g, S.days[d].m)), d]);
  let s = `<div class="chartbox"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily average score over time">`;
  [0, 25, 50, 75, 100].forEach(v => { s += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${pl - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}%</text>`; });
  s += `<polygon class="area" points="${pl},${y(0)} ${pts.map(p => p[0] + "," + p[1]).join(" ")} ${pts[pts.length - 1][0]},${y(0)}"/>`;
  s += `<polyline class="ln" points="${pts.map(p => p[0] + "," + p[1]).join(" ")}"/>`;
  pts.forEach((p, i) => { const d = S.days[p[2]]; s += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 5 : 3.5}" class="${i === pts.length - 1 ? "pt last" : "pt"}" data-tip="${new Date(p[2] + "T12:00:00").toLocaleDateString("en-GB", {day: "numeric", month: "short"})}: ${pct(d.g, d.m)}% over ${d.n} questions"></circle>`; });
  const lab = i => { const [yy, mm, dd] = days[i].split("-"); return `${+dd} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+mm - 1]}`; };
  s += `<text x="${x(0)}" y="${H - 8}" class="ax" text-anchor="start">${lab(0)}</text><text x="${x(days.length - 1)}" y="${H - 8}" class="ax" text-anchor="end">${lab(days.length - 1)}</text>`;
  return s + `</svg></div><p class="muted">Daily average score across the questions you marked each day.</p>`;
}

// ---------- guide ----------
function renderGuide(){
  const el = document.getElementById("view-guide");
  if (el.dataset.ready) return;
  let toc = GUIDE.map(g => `<a href="#guide-${g.id}">${g.title}</a>`).join("") + `<a href="#guide-standards">GDC Standards</a><a href="#guide-guidance">Other guidance</a><a href="#guide-themes">Theme playbooks</a>`;
  let h = `<div class="card guide"><h2 class="bh">Pattern guide</h2><p class="muted">The logic behind the keys, drawn from the official DFT practice papers, GDC guidance and hundreds of practice items.</p><p class="muted">New here? <button type="button" class="tourlink" data-act="tour">Take the tour</button> for a one-minute look round the site.</p><div class="gwrap"><nav class="toc gside" aria-label="Guide contents">${toc}</nav><div class="gbody">`;
  GUIDE.forEach(g => { h += `<section class="gsec" id="guide-${g.id}"><h3>${g.title}</h3>${g.html}</section>`; });
  h += standardsHtml();
  h += `<section class="gsec" id="guide-themes"><h3>Theme playbooks</h3><p>Every question belongs to one of these themes. The “Pattern” box after each question links to its playbook.</p><nav class="toc">${Object.keys(THEMES).map(t => `<a href="#guide-${t}">${THEMES[t]}</a>`).join("")}</nav></section>`;
  Object.keys(THEMES).forEach(t => {
    const p = PLAYBOOKS[t], n = PRACTICE.filter(i => Q[i].g === t).length;
    h += `<section class="gsec play" id="guide-${t}"><h3>${THEMES[t]}</h3><div class="gcols"><div><h4 class="hi">Usually ranks high</h4><ul>${p.high.map(x => `<li>${x}</li>`).join("")}</ul></div><div><h4 class="lo">Usually ranks low</h4><ul>${p.low.map(x => `<li>${x}</li>`).join("")}</ul></div></div><p class="gnote"><b>Nuance:</b> ${p.note}</p><button type="button" class="btn small primary" data-act="build" data-kind="theme" data-arg="${t}">Practise ${n} ${THEMES[t].toLowerCase()} questions</button></section>`;
  });
  el.innerHTML = h + `</div></div></div>`;
  el.dataset.ready = "1";
}

// The GDC Standards for the Dental Team (summarised) and the other guidance the justifications cite.
function standardsHtml(){
  const STD = window.STANDARDS || {}, keys = Object.keys(STD);
  if (!keys.length) return "";
  const tops = keys.filter(k => !k.includes("."));
  let h = `<section class="gsec stdsec" id="guide-standards"><h3>GDC Standards for the Dental Team</h3><p>The nine principles every registrant must follow, with each numbered standard summarised in plain English. Justifications cite these numbers, for example <b>Std 4.2.1</b>, and link straight here. The full official wording is on the GDC site, linked under each principle.</p>` +
    `<label class="stdfind"><span class="sr-only">Find a standard</span><input type="search" id="stdfind" placeholder="Find a standard, e.g. consent, records, 8.2" autocomplete="off"></label>` +
    `<nav class="toc stdnav" aria-label="Principles">${tops.map(t => `<a href="#guide-std-${t}">${t}. ${STD[t]}</a>`).join("")}</nav>`;
  tops.forEach(t => {
    h += `<div class="stdp" id="guide-std-${t}"><h4><span class="sn">${t}</span>${STD[t]}</h4><div class="stdlist">`;
    keys.filter(k => k.startsWith(t + ".")).forEach(k => {
      const depth = k.split(".").length;
      h += `<div class="std d${depth}" id="${stdId(k)}"><span class="sn">${k}</span><span class="st">${STD[k]}</span></div>`;
    });
    h += `</div><a class="stdsrc" href="https://standards.gdc-uk.org/pages/principle${t}/principle${t}" target="_blank" rel="noopener">Principle ${t} in full on the GDC site ↗</a></div>`;
  });
  h += `<p class="muted stdnone" hidden>No standards match that search.</p></section>`;
  h += `<section class="gsec stdsec" id="guide-guidance"><h3>Other guidance cited</h3><p>Justifications also cite these. Each is summarised in our own words; follow the link for the official version.</p>` +
    (window.GUIDANCE || []).map(g => `<div class="gdoc" id="guide-g-${g.id}"><h4>${g.name}</h4><ul>${g.points.map(x => `<li>${x}</li>`).join("")}</ul><a class="stdsrc" href="${g.url}" target="_blank" rel="noopener">Official source ↗</a></div>`).join("") + `</section>`;
  return h;
}
document.addEventListener("input", e => {
  if (e.target.id !== "stdfind") return;
  const q = e.target.value.trim().toLowerCase(); let any = false;
  document.querySelectorAll("#guide-standards .stdp").forEach(p => {
    let shown = 0;
    p.querySelectorAll(".std").forEach(r => { const hit = !q || r.textContent.toLowerCase().includes(q); r.hidden = !hit; if (hit) shown++; });
    const headHit = q && p.querySelector("h4").textContent.toLowerCase().includes(q);
    if (headHit) { p.querySelectorAll(".std").forEach(r => r.hidden = false); shown = 1; }
    p.hidden = !shown; if (shown) any = true;
  });
  document.querySelector("#guide-standards .stdnav").hidden = !!q;
  document.querySelector("#guide-standards .stdnone").hidden = any;
});

// ---------- settings ----------
function renderSettings(){ keepFocus(renderSettingsRaw); }
function renderSettingsRaw(){
  const el = document.getElementById("view-settings");
  const standalone = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
  let h = `<div class="card"><h2 class="bh">Settings</h2>`;
  h += `<section class="sset"><h3>How your progress is saved</h3><p class="muted">Your answers, scores and settings are saved automatically in this browser, with a backup copy, so they’re still here when you come back. There’s no account, and nothing leaves your device apart from the anonymous sharing described under Community stats below. Progress can be lost if you clear your browsing data, use a private window, or (in Safari) don’t visit for 7 days. Adding the site to your home screen avoids the Safari limit. To carry on across devices automatically, use <b>Sync</b> in the top bar: pick a username and PIN, and your progress saves to the site’s server and loads on any device with the same pair.</p></section>`;
  h += `<section class="sset"><h3>Welcome tour</h3><p class="muted">A one-minute look round the main screens: where to practise, the mock exams, your progress and Sync.</p><div class="row"><button type="button" class="btn small" data-act="tour">Take the tour</button></div></section>`;
  const snaps = snapshots();
  if (snaps.length) h += `<section class="sset"><h3>Copies replaced by Sync</h3><p class="muted">When you chose to replace one copy of your progress with another, the replaced copy was kept here for ${KEEP_DAYS} days in case it was the wrong choice. Restoring one makes it this device’s progress (and, with Sync on, your other devices’); the progress it replaces is kept here too.</p><ul>` +
    snaps.slice().reverse().map(x => `<li>${snapLabel(x)}: ${snapCount(x)} questions answered, replaced ${ago(x.at)} <button type="button" class="btn small" data-act="snap-restore" data-k="${x.at}">Restore this copy</button></li>`).join("") + `</ul></section>`;
  h += `<section class="sset"><h3>Move your progress to another device</h3><p class="muted">Copy a progress code here, then paste it into Settings on your other device. It replaces the progress there.</p><div class="row"><button type="button" class="btn small primary" data-act="copy-code">Create progress code</button></div>`;
  if (ui.code) h += `<label class="lbl" for="code-out">Your progress code</label><textarea class="code" id="code-out" rows="3" readonly>${ui.code}</textarea>`;
  h += `<label class="lbl" for="code-in">Paste a progress code</label><textarea class="code" id="code-in" rows="3" placeholder="SJT1.…"></textarea>`;
  if (ui.confirmLoad) h += `<div class="confirm"><span>Replace all progress on this device with the pasted code?</span><div class="row"><button type="button" class="btn small danger" data-act="load-yes">Replace progress</button><button type="button" class="btn small" data-act="load-no">Cancel</button></div></div>`;
  else h += `<div class="row"><button type="button" class="btn small" data-act="load-code">Load code</button></div>`;
  if (ui.codeMsg) h += `<p class="muted" role="status">${esc(ui.codeMsg)}</p>`;
  h += `</section>`;
  h += `<section class="sset"><h3>Install on your phone</h3>`;
  if (standalone) h += `<p class="muted">You’re using the installed app. It works offline once it has loaded.</p>`;
  else {
    h += `<p class="muted">Add the site to your home screen for full-screen practice that works offline.</p><ul class="muted"><li><b>iPhone (Safari):</b> tap Share, then “Add to Home Screen”.</li><li><b>Android (Chrome):</b> open the menu, then “Install app” or “Add to Home screen”.</li></ul>`;
    if (installPrompt) h += `<div class="row"><button type="button" class="btn small primary" data-act="install">Install now</button></div>`;
  }
  h += `</section>`;
  h += `<section class="sset"><h3>Clear everything</h3><p class="muted">Removes all answers, results and history from this browser.${SY ? " This device is also unlinked from Sync first, so the progress saved under your username (and on your other devices) isn’t touched." : ""}</p>`;
  if (ui.confirmWipe) h += `<div class="confirm"><span>This can’t be undone. Clear everything?</span><div class="row"><button type="button" class="btn small danger" data-act="wipe-yes">Clear everything</button><button type="button" class="btn small" data-act="wipe-no">Cancel</button></div></div>`;
  else h += `<button type="button" class="btn small danger" data-act="wipe">Clear everything</button>`;
  h += `</section><section class="sset"><h3>About</h3><p class="muted">${PRACTICE.length} original practice questions${NEW_LIST.length ? `, plus ${NEW_LIST.length + NEW_LIST2.length + NEW_LIST3.length} brand-new questions in ${newMockNames()},` : ""} written for this site, modelled on the official 2016 and 2021 DFT practice papers and on GDC and defence organisation guidance. Unofficial, and not affiliated with NHS England, COPDEND, HEIW or NIMDTA. <a href="https://github.com/sajeev2112/dft-sjt-mock" target="_blank" rel="noopener">Source on GitHub</a>.</p></section>`;
  h += `<section class="sset"><h3>Community stats</h3><label class="toggle"><input type="checkbox" id="share" ${S.share ? "checked" : ""}> <span>Share anonymous answers and usage</span></label><p class="muted">On by default. The site sends your first attempt at each question, a count of your visits, and a report when something goes wrong. An error report holds technical details only: the site version, which screen was open, your browser type (such as “Chrome 130 / Android”) and screen size, and codes for the last few buttons you pressed. It never includes your answers, the question, anything you type, or your Sync username or PIN. None of it includes your name, email or IP address; answers are linked only to a random code stored in this browser. Answers power the community stats. Visit counts and error reports are only seen by the site owner, to keep the site running. Turning this off stops all sending; data already sent stays in the totals.</p></section></div>`;
  el.innerHTML = h;
}

// ---------- progress codes ----------
const b64u = bytes => { let s = ""; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = str => { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function pipe(bytes, stream){ return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
async function makeCode(){
  const data = S;
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (window.CompressionStream) { try { return "SJT1." + b64u(await pipe(bytes, new CompressionStream("deflate-raw"))); } catch(e) {} }
  return "SJT0." + b64u(bytes);
}
async function readCode(code){
  code = code.trim();
  const [tag, body] = [code.slice(0, 5), code.slice(5)];
  let bytes = unb64u(body);
  if (tag === "SJT1." && !window.DecompressionStream) throw new Error("This browser is too old to read compressed progress codes. Update it, or make the code on a device using the same browser.");
  if (tag === "SJT1.") bytes = await pipe(bytes, new DecompressionStream("deflate-raw"));
  else if (tag !== "SJT0.") throw new Error("tag");
  const o = JSON.parse(new TextDecoder().decode(bytes));
  if (!o || !o.sets || !o.cid) throw new Error("shape");
  if (o.v === 4) return carryOver(o); // a code made before the question rewrite: keep history, not answers
  if (o.v !== 5) throw new Error("version");
  return normalise(o);
}

// ---------- navigation ----------
function scrollToCard(){ const c = document.getElementById("card"); if (c) c.scrollIntoView({block:"nearest"}); }
function toCardTop(){ document.getElementById("card")?.scrollIntoView({block: "start", behavior: calm() ? "auto" : "smooth"}); }
function focusCard(){ const el = document.querySelector("#card .qnum, #card .bh"); if (el) el.focus({preventScroll: true}); }
function announce(msg){ const el = document.getElementById("status"); if (!el) return; el.textContent = ""; setTimeout(() => { el.textContent = msg; }, 30); }
// Practice timer: it pauses by itself when you check an answer and restarts when you move on to a question you haven't checked.
function resumeAfterCheck(set, qi){
  if (autoPausedSet === S.setId && !timerOn && !isMock(set) && !set.marked && !revealed(set, qi)) { timerOn = true; autoPausedSet = null; announce("Timer running."); }
}
function go(k){
  const set = curSet(), list = curList();
  set.cur = Math.max(0, Math.min(list.length - 1, k));
  ui.warn = false; ui.confirmMark = false; ui.confirmReset = false; ui.fbOpen = null; ui.building = false; ui.summary = false; // going to a question always leaves a mock or round summary
  resumeAfterCheck(set, list[set.cur]);
  persistAsIs(); render(); scrollToCard(); // moving between questions isn't a change to your answers
}
function fromHash(){
  let h; try { h = decodeURIComponent(location.hash.slice(1)); } catch(e) { h = location.hash.slice(1); }
  if (h.startsWith("guide")) {
    S.view = "guide"; render();
    const target = document.getElementById(h === "guide" ? "view-guide" : h);
    if (target) {
      const f = document.getElementById("stdfind"); if (f && f.value && h.startsWith("guide-std")) { f.value = ""; f.dispatchEvent(new Event("input", {bubbles: true})); }
      // jump straight there (a long smooth scroll can land short while the page is still laying out), then correct once it settles
      const go = () => target.scrollIntoView({behavior: "instant", block: h.startsWith("guide-std-") && h.split("-").length > 3 ? "center" : "start"});
      setTimeout(() => { go(); setTimeout(go, 120); if (/^guide-(std|g)-/.test(h)) { target.classList.remove("hit"); void target.offsetWidth; target.classList.add("hit"); if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1"); target.focus({preventScroll: true}); } }, 0);
    }
    renderCiteBack();
    return;
  }
  if (h === "progress") h = "results"; // the Progress page is the old Results view, so #results links still land on it
  if (!h || ["practice", "mocks", "results", "settings"].includes(h)) {
    S.view = h || "practice"; persistAsIs(); render();
    const o = ui.citeFrom; ui.citeFrom = null;
    if (S.view === "practice" && o != null && o >= 0) setTimeout(() => { const x = document.querySelectorAll("#card .xitem")[o]; if (x) { x.scrollIntoView({block: "center"}); (x.querySelector("a.cite") || x).focus({preventScroll: true}); } }, 0);
    else window.scrollTo(0, 0);
    renderCiteBack(); return;
  }
  render(); // unknown #anchor: still draw the page
}
window.addEventListener("hashchange", fromHash);
window.addEventListener("hashchange", () => crumb("nav:" + location.hash.slice(1, 20)));
document.addEventListener("visibilitychange", () => crumb(document.visibilityState));
// Opening a citation from a justification remembers where you were, so the guide can offer a way back.
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("#card a.cite"); if (!a) return;
  const item = a.closest(".xitem"); ui.citeFrom = item ? [...document.querySelectorAll("#card .xitem")].indexOf(item) : -1;
});
function renderCiteBack(){
  let b = document.getElementById("citeback");
  const show = S.view === "guide" && ui.citeFrom != null;
  if (!show) { if (b) b.hidden = true; if (S.view !== "guide") ui.citeFrom = null; return; }
  // placed before the guide (it floats on screen) so keyboard users reach it first
  if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "citeback"; b.className = "btn primary citeback"; b.dataset.act = "view"; b.dataset.v = "practice"; b.textContent = "← Back to the question"; document.getElementById("view-guide").before(b); }
  b.hidden = false;
}

// ---------- events ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const act = b.dataset.act, set = curSet();
  crumb(act + (b.dataset.kind ? ":" + b.dataset.kind : b.dataset.v ? ":" + b.dataset.v : b.dataset.mode ? ":" + b.dataset.mode : "")); // codes only, for error reports
  if (act.startsWith("sync-")) { syncAction(act); return; }
  const qi = S.view === "practice" && !ui.building ? curQi() : null;
  switch (act) {
    case "skip": if (S.view !== "practice") location.hash = "practice"; setTimeout(() => { scrollToCard(); focusCard(); }, 0); break;
    case "dismiss-notice": ui0.rewritten = false; render(); break;
    case "view": if (location.hash === "#" + b.dataset.v) fromHash(); else location.hash = b.dataset.v; break;
    case "tour": startTour(); break;
    case "set": S.setId = b.dataset.id; ui.building = false; ui.summary = false; ui.warn = false; ui.confirmMark = ui.confirmReset = false; timerOn = false; autoPausedSet = null; persistAsIs(); render(); document.querySelector(`#ptabs [data-id="${b.dataset.id}"]`)?.focus({preventScroll: true}); break;
    case "new": ui.building = !ui.building; render(); scrollToCard(); break;
    case "cancel-build": ui.building = false; render(); break;
    case "build": buildQuiz(b.dataset.kind, b.dataset.arg); break;
    case "mock-quick": {
      const c = S.sets.custom;
      if (c && isMock(c) && !c.marked) { S.setId = "custom"; S.view = "practice"; ui.building = false; ui.summary = false; save(); if (location.hash !== "#practice") location.hash = "practice"; if (window.Exam && Exam.open()) break; render(); scrollToCard(); } // exam overlay resumes the mock
      else { ui.building = false; if (location.hash === "#mocks") fromHash(); else location.hash = "mocks"; } // choose one in the Mock exams tab
      break;
    }
    case "mock-start": if (window.Exam && Exam.open()) break; // exam overlay (exam.js): its Ready To Begin dialog starts the clock
      set.started = true; set.el = 0; delete set.qt; timerOn = true; ui.warned = {}; save(); mockEvent("start", set, "plain"); render(); focusCard(); announce(`Mock started. You have ${Math.round(set.limit / 60)} minutes.`); break;
    case "summary": ui.summary = true; render(); scrollToCard(); break;
    case "exam-clear": S.exam = ""; save(); render(); document.getElementById("examdate")?.focus({preventScroll: true}); break;
    case "mock-open": {
      const created = +b.dataset.c, cur = S.sets.custom;
      const m = cur && cur.created === created && cur.marked ? cur : unpackMock((S.mocks || []).find(x => x.created === created));
      if (!m) break;
      if (m !== cur) { // the attempt stays saved in S.mocks; the quiz slot shows a copy of it for the review
        if (cur && !cur.marked && !cur.logged) { const done = cur.list.filter(i => started(cur, i)).length; if ((done || (isMock(cur) && cur.started)) && !confirm(`Open this mock? Your unfinished “${quizName(cur)}” (${done} of ${cur.list.length} answered) will be replaced.`)) break; }
        archiveMock(); S.sets.custom = m;
      }
      S.setId = "custom"; S.view = "practice"; ui.building = false; ui.summary = true; ui.warn = false; ui.confirmMark = ui.confirmReset = false; timerOn = false; autoPausedSet = null;
      save(); location.hash = "practice"; render(); scrollToCard(); break;
    }
    case "review": ui.summary = false; go(0); focusCard(); break;
    case "open-q": { const q = +b.dataset.qi, id = PAPER_IDS.find(i => q >= PAPERS[i].from && q < PAPERS[i].to); if (!id) break; S.setId = id; S.view = "practice"; ui.building = false; ui.summary = false; ui.warn = false; ui.confirmMark = ui.confirmReset = false; timerOn = false; autoPausedSet = null; S.sets[id].cur = q - PAPERS[id].from; persistAsIs(); render(); focusCard(); break; }
    case "review-q": ui.summary = false; go(+b.dataset.k); focusCard(); break;
    case "review-flagged": { ui.summary = false; const k = curList().findIndex(flagged); go(k < 0 ? 0 : k); focusCard(); break; }
    case "flag": toggleFlag(qi); break;
    case "carry-on": { const q = +b.dataset.qi, id = PAPER_IDS.find(i => q >= PAPERS[i].from && q < PAPERS[i].to); if (!id) break; if (S.setId !== id) { timerOn = false; autoPausedSet = null; } S.setId = id; go(q - PAPERS[id].from); toCardTop(); focusCard(); break; }
    case "sure": { const a = ansOf(set, qi), c = +b.dataset.c; if (a.c === c) delete a.c; else a.c = c; save(); render(true); document.getElementById("sure-" + c)?.focus({preventScroll: true}); break; }
    case "keys": showKeys(); break;
    case "next-flag": {
      const list = curList(), n = list.length;
      for (let d = 1; d <= n; d++) { const k = (set.cur + d) % n; if (flagged(list[k])) { go(k); focusCard(); break; } }
      break;
    }
    case "go": go(+b.dataset.k); focusCard(); break;
    case "prev": go(set.cur - 1); focusCard(); break;
    case "next":
      if (rolling(set) && set.cur >= curList().length - 1) { if (!topUp(set)) { finishRoll(); break; } save(); } // the end of a rolling quiz: bring in the next mistakes, or finish
      go(set.cur + 1); focusCard(); break;
    case "finish-roll": finishRoll(); break;
    case "mv": {
      const a = ansOf(set, qi), o = +b.dataset.o, d = +b.dataset.d, pos = a.ord.indexOf(o), np = pos + d;
      if (np < 0 || np > 4) return;
      const before = rankPositions();
      const wasSet = a.set; [a.ord[pos], a.ord[np]] = [a.ord[np], a.ord[pos]]; a.set = true; save(); render(set.mode === "practice" || wasSet); glide(before); announce(`Option ${L[o]} moved to position ${np + 1}.`);
      const f = document.getElementById(`mv-${qi}-${o}-${d < 0 ? "up" : "down"}`), alt = document.getElementById(`mv-${qi}-${o}-${d < 0 ? "down" : "up"}`);
      (f && !f.disabled ? f : alt)?.focus();
      break;
    }
    case "keep": ansOf(set, qi).set = true; save(); render(); (document.querySelector('#card [data-act="check"]:not(:disabled)') || document.querySelector('#card [data-act="next"]:not(:disabled)'))?.focus(); break;
    case "pick": {
      const a = ansOf(set, qi), o = +b.dataset.o, at = a.p.indexOf(o);
      if (at !== -1) { a.p.splice(at, 1); ui.warn = false; } else if (a.p.length < 3) { a.p.push(o); ui.warn = false; ui.popped = o; } else { ui.warn = true; announce("Only three can be chosen. Untick one first."); }
      save(); render(); document.getElementById(`pk-${qi}-${o}`)?.focus();
      break;
    }
    case "check":
      if (!complete(set, qi)) return;
      set.chk[qi] = true; addAttempt(S, set, qi);
      if (rolling(set) && set.cur === curList().length - 1) topUp(set); // the last one queued: bring in the next mistakes so Next carries on
      logSetIfDone(S.setId);
      if (timerOn && !isMock(set)) { timerOn = false; autoPausedSet = S.setId; announce("Timer paused while you read the answer."); }
      save(); render(); flush();
      { const sc = qScore(set, qi); announce(`${sc.got} out of ${sc.max} marks. The correct answer and the explanations follow.`); }
      document.querySelector("#card .scoreline")?.setAttribute("tabindex", "-1"); document.querySelector("#card .scoreline")?.focus({preventScroll: true});
      { const r = document.querySelector("#card .result"), y = r ? r.getBoundingClientRect().top : 0; // the answer replaces what you were looking at: bring your score into view
        if (r && (y < 60 || y > innerHeight * 0.6)) r.scrollIntoView({block: "start", behavior: calm() ? "auto" : "smooth"}); }
      break;
    case "retry": delete set.ans[qi]; delete set.chk[qi]; if (set.qs) delete set.qs[qi]; ui.fbOpen = null; ui.warn = false; resumeAfterCheck(set, qi); save(); render(); focusCard(); break;
    case "mode": if (isMock(set) || set.marked) break; if (b.dataset.mode !== set.mode) { set.mode = b.dataset.mode; ui.confirmMark = false; save(); render(); document.querySelector(`#panel [data-act="mode"][data-mode="${b.dataset.mode}"]`)?.focus(); } break;
    case "mark": { const n = curList().filter(i => complete(set, i)).length; if (n < curList().length) { ui.confirmMark = true; renderPanel(); } else markSet(); break; }
    case "mark-yes": markSet(); break;
    case "mark-no": ui.confirmMark = false; renderPanel(); break;
    case "timer": { const inBar = !!b.closest("#mockbar"); timerOn = !timerOn; autoPausedSet = null; if (isMock(set)) { renderCard(); announce(timerOn ? "Clock running." : "Clock paused."); } renderPanel(); document.querySelector(inBar ? '#mockbar [data-act="timer"]' : '#panel [data-act="timer"]')?.focus(); break; }
    case "reset": ui.confirmReset = true; keepFocus(renderGrid); break;
    case "reset-no": ui.confirmReset = false; keepFocus(renderGrid); break;
    case "reset-yes":
      if (isMock(set) && set.marked) { ui.confirmReset = false; renderGrid(); break; } // a finished mock is never cleared (Retake starts a fresh attempt)
      curList().forEach(i => { delete set.ans[i]; delete set.chk[i]; });
      set.marked = false; set.el = 0; set.cur = 0; set.logged = false; delete set.qt; ui.warned = {}; if (isMock(set)) set.started = false; timerOn = false; autoPausedSet = null; ui.confirmReset = false; ui.summary = false; save(); render();
      break;
    case "show-stats": {
      const focusStats = () => { const t = document.querySelector(`#stats-${qi} .xhead, #stats-${qi} p`); if (t) { t.setAttribute("tabindex", "-1"); t.focus({preventScroll: true}); } };
      stats[qi] = {state: "loading"};
      const box = document.getElementById("stats-" + qi); if (box) box.outerHTML = statsHtml(qi);
      focusStats(); flush().then(() => loadStats(qi, true)).then(focusStats);
      break;
    }
    case "disagree": ui.fbOpen = qi; refreshStats(qi); document.getElementById("fb-" + qi)?.focus(); break;
    case "cancel-fb": ui.fbOpen = null; refreshStats(qi); break;
    case "send-fb": {
      const comment = (document.getElementById("fb-" + qi) || {}).value || "";
      b.disabled = true;
      try {
        const r = await fetch(API + "/api/feedback", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({client:S.cid, q:qi + 1, comment})});
        if (!r.ok) throw new Error(r.status);
        S.fb[qi] = 1; ui.fbOpen = null; save(); if (stats[qi]) loadStats(qi, true); else refreshStats(qi);
      } catch(err) { b.disabled = false; b.textContent = "Couldn’t send. Try again"; }
      break;
    }
    case "copy-code": {
      ui.code = await makeCode(); ui.codeMsg = ""; renderSettings();
      const out = document.getElementById("code-out");
      try { await navigator.clipboard.writeText(ui.code); ui.codeMsg = "Code copied. Paste it into Settings on your other device."; }
      catch(err) { out?.select(); ui.codeMsg = "Select the code above and copy it."; }
      renderSettings(); break;
    }
    case "load-code": { const v = (document.getElementById("code-in") || {}).value || ""; if (!v.trim()) { ui.codeMsg = "Paste a code first."; renderSettings(); break; } ui.pending = v; ui.confirmLoad = true; ui.codeMsg = ""; renderSettings(); document.getElementById("code-in").value = v; break; }
    case "load-no": ui.confirmLoad = false; renderSettings(); break;
    case "load-yes":
      try { const n = await readCode(ui.pending || ""); // finished mocks on this device are kept
        addMocks(n.mocks, S.mocks); addMocks(n.mocks, slotMock(S)); S = n; S.view = "settings"; timerOn = false; autoPausedSet = null; save(true, false, true); ui.codeMsg = "Progress loaded."; flush(); }
      catch(err) { ui.codeMsg = /^This browser/.test(err && err.message) ? err.message : "That code couldn’t be read. Check you copied all of it."; }
      ui.confirmLoad = false; ui.pending = ""; render(); break;
    case "install": if (installPrompt) { installPrompt.prompt(); installPrompt = null; renderSettings(); } break;
    case "snap-restore": restoreSnapshot(+b.dataset.k); break;
    case "wipe": ui.confirmWipe = true; renderSettings(); break;
    case "wipe-no": ui.confirmWipe = false; renderSettings(); break;
    case "wipe-yes": { if (SY) { SY = null; saveLink(); syncUi.conflict = null; syncUi.status = ""; renderSyncButton(); } const cid = S.cid; S = fresh(); S.cid = cid; S.view = "settings"; ui.confirmWipe = false; timerOn = false; autoPausedSet = null; save(true, false, true); try { localStorage.removeItem(REPLACED); } catch(e) {} render(); break; }
  }
});
document.addEventListener("change", e => {
  if (e.target.id === "share") { S.share = e.target.checked; save(); if (S.share) flush(); }
  if (e.target.id === "examdate") { crumb("exam-date"); const v = e.target.value; if (!v || /^\d{4}-\d{2}-\d{2}$/.test(v)) { S.exam = v; save(); setTimeout(render, 0); } } // redrawn after this event: replacing a focused date field from inside its own change/blur can throw NotFoundError
});
function refreshStats(qi){ keepFocus(() => { const box = document.getElementById("stats-" + qi); if (box) box.outerHTML = statsHtml(qi); }); }
function markSet(){
  const set = curSet(), list = curList();
  const wasLive = mockLive(set), ranOut = wasLive && left(set) <= 0;
  set.marked = true; timerOn = false; autoPausedSet = null; ui.confirmMark = false;
  if (wasLive) mockEvent(ranOut ? "expired" : "finish", set);
  list.forEach(qi => { if (started(set, qi) && !set.chk[qi]) { set.chk[qi] = true; addAttempt(S, set, qi); } });
  if (isMock(set)) { ui.summary = true; set.cur = 0; }
  logSetIfDone(S.setId); archiveMock(); save(); render(); flush();
  if (isMock(set)) { scrollToCard(); focusCard(); }
}
function toggleFlag(qi){
  if (qi == null) return;
  const fromBig = !!(document.activeElement && document.activeElement.classList.contains("flagbig"));
  if (S.flags[qi]) delete S.flags[qi]; else S.flags[qi] = 1;
  save(); render();
  const b = document.querySelector(fromBig ? '#card .flagbig' : '#card .flagbtn');
  if (b) { b.focus({preventScroll: true}); if (!calm() && flagged(qi)) { b.classList.remove("waved"); void b.offsetWidth; b.classList.add("waved"); } }
  announce(flagged(qi) ? "Question flagged." : "Flag removed.");
}
// F flags the current question; ignored while typing.
document.addEventListener("keydown", e => {
  if (e.key !== "f" && e.key !== "F") return;
  const t = e.target && e.target.closest ? e.target : document.body;
  if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
  if (t !== document.body && !t.closest("#card")) return;
  if (S.view !== "practice" || ui.building) return;
  const set = curSet();
  if (isMock(set) && ((!set.started && !set.marked) || ui.summary)) return;
  e.preventDefault(); toggleFlag(curQi());
});
// The other shortcuts on a question: 1–8 choose an option (best-three), Enter checks or moves on, ← → change question, ? lists them.
// They press the button on screen, so they can do nothing the page doesn't offer.
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || S.view !== "practice" || ui.building || document.querySelector("dialog[open]")) return;
  const t = e.target && e.target.closest ? e.target : document.body, press = sel => { const b = document.querySelector("#card " + sel); if (!b || b.disabled) return; e.preventDefault(); b.click(); };
  if (t.closest("input, textarea, select, [contenteditable]") || (t !== document.body && !t.closest("#card"))) return;
  if (e.key === "?") { e.preventDefault(); showKeys(); return; }
  if (!document.querySelector("#card .qnum")) return; // a builder, intro or summary screen
  if (/^[1-8]$/.test(e.key)) { press(`.pick[data-o="${e.key - 1}"]`); focusCard(); } // off the option, so Enter checks the answer rather than clearing it
  else if (e.key === "ArrowLeft") press('[data-act="prev"]');
  else if (e.key === "ArrowRight") { if (curSet().cur < curList().length - 1) press('[data-act="next"]'); } // never finishes a round
  else if (e.key === "Enter" && !t.closest("button, a, summary")) press(document.querySelector('#card [data-act="check"]') ? '[data-act="check"]' : '[data-act="next"]');
});
function showKeys(){
  let d = document.getElementById("keys");
  if (!d) {
    d = document.createElement("dialog"); d.id = "keys"; d.className = "keys"; d.setAttribute("aria-labelledby", "keys-h");
    d.innerHTML = `<h2 id="keys-h" class="bh">Keyboard shortcuts</h2><dl>` + [["1 – 8", "Choose or clear an option (best-three questions)"], ["Enter", "Check your answer, then go to the next question"], ["← →", "Previous or next question"], ["F", "Flag or unflag the question"], ["?", "Show this list"]].map(([k, v]) => `<dt><kbd>${k}</kbd></dt><dd>${v}</dd>`).join("") +
      `</dl><p class="muted">To rank options, press Tab to reach an option’s arrows, then Space to move it.</p><form method="dialog"><button class="btn primary">Close</button></form>`;
    document.body.appendChild(d);
  }
  if (!d.open) d.showModal();
}

// ---------- timer ----------
// Paper timers count only while you're looking at them. A mock counts wall-clock time while the site is open
// (any tab, any view), so a background tab can't freeze it; each tick is capped so a sleeping laptop doesn't drain it.
let tick = 0, lastTick = Date.now(), carry = 0;
setInterval(() => {
  const now = Date.now(), dt = Math.min(120, Math.max(0, (now - lastTick) / 1000)); lastTick = now;
  if (!timerOn) return;
  const set = curSet(), list = curList(), live = mockLive(set);
  if (!live && (S.view !== "practice" || document.visibilityState !== "visible")) return;
  carry += live ? dt : 1;
  const whole = Math.floor(carry); if (!whole) return;
  carry -= whole; set.el += whole; tick += whole;
  if (live && S.view === "practice" && !ui.building && !ui.summary) { const qi = curQi(); set.qt = set.qt || {}; set.qt[qi] = (set.qt[qi] || 0) + whole; }
  if (!live && S.view === "practice" && !ui.building && !ui.summary) { const qi = curQi(); if (!revealed(set, qi)) { set.qs = set.qs || {}; set.qs[qi] = (set.qs[qi] || 0) + whole; } } // per-question time for Results
  const c = document.getElementById("clock"), p = document.getElementById("pace");
  if (live) {
    set.el = Math.min(set.limit, set.el);
    const t = left(set), bar = document.getElementById("mockbar"), mc = document.getElementById("mclock");
    if (mc) mc.textContent = fmt(Math.floor(t));
    if (c) c.textContent = fmt(Math.floor(t));
    if (bar) { bar.classList.toggle("low", t <= 900 && t > 300); bar.classList.toggle("crit", t <= 300); }
    for (const mins of [15, 5]) if (t <= mins * 60 && !ui.warned[mins]) { ui.warned[mins] = true; announce(`${mins} minutes left.`); if (bar && !calm()) { bar.classList.remove("ping"); void bar.offsetWidth; bar.classList.add("ping"); } }
    if (t <= 0) { save(); timeUp(); return; }
  } else if (c) c.textContent = fmt(set.el);
  if (p) p.textContent = `At live-test pace you’d be on question ${Math.min(list.length, Math.floor(set.el / PACE) + 1)} of ${live ? list.length : "this set"}.`;
  if (tick % 5 < whole) save(false, true); // the clock alone doesn't trigger a sync upload
}, 1000);

// ---------- cross-device sync (username + PIN, optional) ----------
// Progress is saved under a username and PIN so it can be continued on another device. There's no account.
// The link lives in its own localStorage key, so it's never uploaded with the progress itself.
const SYNC_STORE = "dft-sjt-sync";
let SY = (() => { try { return JSON.parse(localStorage.getItem(SYNC_STORE) || "null"); } catch(e) { return null; } })();
const syncUi = {open: false, status: "", error: "", busy: false, conflict: null, confirmDelete: false, pendingLink: null, note: null};
let syncTimer = null;
function saveLink(){ try { if (SY) localStorage.setItem(SYNC_STORE, JSON.stringify(SY)); else localStorage.removeItem(SYNC_STORE); } catch(e) {} }
// Other tabs on this device may have synced since this one loaded; take the newest record of what the server holds.
function freshLink(){
  try { const x = JSON.parse(localStorage.getItem(SYNC_STORE) || "null"); if (SY && x && x.name === SY.name) { SY.lastTs = Math.max(SY.lastTs || 0, x.lastTs || 0); SY.sentTs = Math.max(SY.sentTs || 0, x.sentTs || 0); } } catch(e) {}
}
// A server copy is this device's own if its timestamp matches what we last sent from here (the close-of-page save,
// whose reply never arrives) or the progress we currently hold. Adopting our own copy as "synced" avoids a false conflict.
function ownCopy(ts){ return !!SY && !!ts && (ts === S.ts || ts === SY.sentTs); }
function markSynced(ts){ SY.lastTs = ts; SY.at = Date.now(); saveLink(); }
window.addEventListener("storage", e => {
  if (e.key !== SYNC_STORE) return;
  try { const x = JSON.parse(e.newValue || "null"); if (!x) SY = null; else if (!SY || x.name !== SY.name) SY = x; else freshLink(); } catch(err) {}
  // another tab has already settled this conflict: don't offer its (now out-of-date) choices here as well
  if (syncUi.conflict && (!SY || (SY.lastTs || 0) >= syncUi.conflict.ts)) { syncUi.conflict = null; syncUi.status = SY ? "saved" : ""; renderSyncPanel(); }
  renderSyncButton();
});
async function syncCall(action, extra){
  const r = await fetch(API + "/api/sync", {method: "POST", headers: {"Content-Type": "application/json"}, cache: "no-store",
    body: JSON.stringify(Object.assign({action}, extra))});
  netFails.sync = 0;
  let body = {}; try { body = await r.json(); } catch(e) {}
  return {status: r.status, body};
}
const SYNC_ERRORS = {
  bad_name: "Usernames are 3–30 characters: letters, numbers, dots, dashes or underscores.",
  bad_pin: "The PIN must be 4 to 8 digits.",
  wrong_pin: "That username and PIN don’t match. If you’re saving for the first time, the username may already be taken.",
  not_found: "No saved progress with that username. Use “Save and link” to create it.",
  rate_limited: "Too many tries from this network. Please wait a while and try again.",
  bad_data: "Sync couldn’t save: your progress is too large for the Sync server. Everything is still saved on this device, and nothing has been deleted.",
  bad_request: "Sync couldn’t save: your progress is too large for the Sync server. Everything is still saved on this device, and nothing has been deleted.",
};
// For error reports: the server's reason code (such as rate_limited or bad_data) or the HTTP status, or "network" when the
// browser says it's online but the server couldn't be reached. Never the username, PIN or progress.
function syncFailed(res){ if (res) report("sync", {reason: /^[a-z_]{1,20}$/.test(res.body && res.body.error || "") ? res.body.error : "http " + res.status, st: res.status}); else if (navigator.onLine && (netFails.sync = (netFails.sync || 0) + 1) >= 2) report("sync", {reason: "network", st: 0}); }
function syncErr(res){ if (res.body.error === "locked") return `Too many wrong PINs for that username. Try again in ${res.body.retry_after} minute${res.body.retry_after === 1 ? "" : "s"}.`; return SYNC_ERRORS[res.body.error] || "Couldn’t reach the server. Check your connection and try again."; }
function adopt(data, ts){
  const view = S.view, setId = S.setId, n = normalise(JSON.parse(data));
  const kept = addMocks(n.mocks, S.mocks) + addMocks(n.mocks, slotMock(S)); // finished mocks are never lost, even when a whole copy is replaced
  S = n; S.view = view; S.ts = ts;
  if (S.sets[setId]) S.setId = setId; else { timerOn = false; autoPausedSet = null; }
  ui.summary = false; ui.confirmMark = ui.confirmReset = false; persistAsIs(true);
  SY.lastTs = ts; SY.at = Date.now(); saveLink();
  if (kept) save(); // the kept mocks are newer than the copy just taken: upload them too
  render();
}
// Before Sync replaces a whole copy of progress (a choice in the conflict panel), a safety copy of the one being replaced
// is kept in this browser: the last 2, for 14 days, restorable from the Sync panel or Settings.
const REPLACED = "dft-sjt-replaced", KEEP_DAYS = 14;
function snapshots(){
  try { const a = JSON.parse(localStorage.getItem(REPLACED) || "[]"); return Array.isArray(a) ? a.filter(x => x && typeof x.data === "string" && Date.now() - num(x.at, 1e14) < KEEP_DAYS * 864e5) : []; } catch(e) { return []; }
}
function keepSnapshot(data, from){
  if (typeof data !== "string" || data.length > 1e6) return 0;
  const at = Date.now(), list = snapshots().filter(x => x.at !== at).concat({at, from, data}).slice(-2);
  try { localStorage.setItem(REPLACED, JSON.stringify(list)); return at; } catch(e) { return 0; }
}
// Restoring a safety copy makes it this device's progress (and, with Sync on, the synced copy). The progress it replaces
// becomes a safety copy itself, so a restore can be undone too.
function restoreSnapshot(at){
  const list = snapshots(), i = list.findIndex(x => x.at === at); if (i < 0) return false;
  let n; try { n = normalise(JSON.parse(list[i].data)); } catch(e) { return false; }
  list.splice(i, 1); list.push({at: Date.now(), from: "restore", data: JSON.stringify(S)});
  try { localStorage.setItem(REPLACED, JSON.stringify(list.slice(-2))); } catch(e) {}
  const custom = S.sets.custom && S.sets.custom.created;
  takeCopy(n); if (!S.sets.custom || S.sets.custom.created !== custom) { timerOn = false; autoPausedSet = null; }
  ui.summary = false; ui.confirmMark = ui.confirmReset = false;
  save(true, false, true); render(); announce("Copy restored.");
  return true;
}
const snapLabel = x => ({this: "This device’s progress", other: "The other device’s progress", restore: "Progress replaced by a restore"})[x.from] || "Progress";
// Questions answered in a copy: checked at least once, or answered in a quiz or mock that's still in progress.
function answeredSet(s){
  const out = new Set(Object.keys(s.att || {}).map(Number));
  for (const set of Object.values(s.sets || {})) if (set) for (const k of Object.keys(set.ans || {})) if (isQi(+k) && started(set, +k)) out.add(+k);
  return out;
}
function snapCount(x){ try { return answeredSet(normalise(JSON.parse(x.data))).size; } catch(e) { return 0; } }
// Upload a few seconds after a change, but at most about once every 30 seconds (was 45 until Nov 2026; the Worker's sync limit is 30 a minute per IP); leaving the page sends the latest copy.
let lastPushAt = 0;
function scheduleSync(){
  renderSyncButton();
  if (!SY || syncUi.conflict) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(pushSync, Math.max(4000, lastPushAt + 30000 - Date.now()));
}
let pushing = null, pushAgain = false;
async function pushSync(force){
  // never two saves in flight from this device: a second would look like another device's newer copy
  if (pushing) { pushAgain = true; return pushing; }
  pushing = pushSyncNow(force);
  try { await pushing; } finally { pushing = null; if (pushAgain) { pushAgain = false; scheduleSync(); } }
}
async function pushSyncNow(force){
  freshLink(); lastPushAt = Date.now(); catchUp(true); // never upload an older copy than another tab here has saved
  if (!SY || (!force && S.ts <= (SY.lastTs || 0))) return;
  clearTimeout(syncTimer);
  syncUi.status = "saving"; renderSyncButton();
  try {
    const res = await syncCall("save", {name: SY.name, pin: SY.pin, data: JSON.stringify(S), ts: S.ts, base: SY.lastTs || 0, force: !!force});
    if (res.status === 200) { SY.lastTs = res.body.ts; SY.at = Date.now(); saveLink(); syncUi.status = "saved"; syncUi.error = ""; syncUi.conflict = null; }
    else if (res.status === 409) await resolveRemoteNewer();
    else if (res.status === 401 || res.status === 404) { syncUi.error = res.status === 404 ? "Your saved progress was deleted on another device, so this device has stopped syncing." : "The PIN for this username has changed, so this device has stopped syncing."; SY = null; saveLink(); syncUi.status = ""; }
    else { syncUi.status = "offline"; syncUi.error = syncErr(res); syncFailed(res); }
  } catch(e) { syncUi.status = "offline"; syncUi.error = syncErr({body: {}}); syncFailed(null); }
  renderSyncButton(); if (syncUi.open) renderSyncPanel();
}
// The server copy is newer than our last sync: take it if this device hasn't changed since, otherwise ask.
async function resolveRemoteNewer(){
  const res = await syncCall("load", {name: SY.name, pin: SY.pin});
  if (res.status !== 200) { syncUi.status = "offline"; syncUi.error = syncErr(res); syncFailed(res); return; }
  if (ownCopy(res.body.ts)) { markSynced(res.body.ts); syncUi.status = "saved"; if (S.ts > res.body.ts) await pushSync(); return; }
  if (S.ts <= (SY.lastTs || 0)) { adopt(res.body.data, res.body.ts); syncUi.status = "saved"; announce("Loaded your latest progress from another device."); }
  else { syncUi.conflict = {data: res.body.data, ts: res.body.ts, updated: res.body.updated}; syncUi.status = "conflict"; syncUi.open = true; }
}
async function syncOnStart(){
  if (!SY) return;
  freshLink();
  try {
    const res = await syncCall("load", {name: SY.name, pin: SY.pin});
    if (res.status === 200) {
      if (res.body.ts > (SY.lastTs || 0) && ownCopy(res.body.ts)) { markSynced(res.body.ts); syncUi.status = "saved"; if (S.ts > res.body.ts) await pushSync(); }
      else if (res.body.ts > (SY.lastTs || 0)) { if (S.ts <= (SY.lastTs || 0)) { adopt(res.body.data, res.body.ts); syncUi.status = "saved"; } else { syncUi.conflict = {data: res.body.data, ts: res.body.ts, updated: res.body.updated}; syncUi.status = "conflict"; syncUi.open = true; } }
      else if (S.ts > (SY.lastTs || 0)) await pushSync();
      else syncUi.status = "saved";
    } else if (res.status === 401 || res.status === 404) { syncUi.error = "Your saved progress was deleted or its PIN changed, so this device has stopped syncing. Your progress here is kept."; SY = null; saveLink(); }
    else { syncUi.status = "offline"; syncUi.error = syncErr(res); syncFailed(res); }
  } catch(e) { syncUi.status = "offline"; syncUi.error = syncErr({body: {}}); syncFailed(null); }
  renderSyncButton(); if (syncUi.open || syncUi.conflict) renderSyncPanel();
}
window.addEventListener("pagehide", () => {
  if (!SY || syncUi.conflict || S.ts <= (SY.lastTs || 0) || storedTs() > S.ts) return; // an older copy than another tab saved is never uploaded
  const body = JSON.stringify({action: "save", name: SY.name, pin: SY.pin, data: JSON.stringify(S), ts: S.ts, base: SY.lastTs || 0});
  try { if (navigator.sendBeacon(API + "/api/sync", new Blob([body], {type: "text/plain"}))) { SY.sentTs = S.ts; saveLink(); } } catch(e) {}
});
window.addEventListener("online", () => { if (SY) pushSync(); });
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString("en-GB", {day: "numeric", month: "short"}); };
// What the Sync button shows: off, conflict, saving, failed (couldn't reach the server), pending (changes waiting to upload) or synced.
function syncState(){
  if (!SY) return "off";
  if (syncUi.conflict) return "conflict";
  if (syncUi.status === "saving") return "saving";
  if (syncUi.status === "offline") return "failed";
  return S.ts > (SY.lastTs || 0) ? "pending" : "synced";
}
let prevSyncState = "";
const narrow = window.matchMedia ? matchMedia("(max-width:640px)") : {matches: false};
if (narrow.addEventListener) narrow.addEventListener("change", () => renderSyncButton());
function renderSyncButton(){
  const b = document.getElementById("syncbtn"); if (!b) return;
  const state = syncState();
  // Routine successes stay quiet; screen readers hear about it only when syncing recovers after a failure.
  if (prevSyncState === "failed" && state === "synced") announce("Sync is working again.");
  prevSyncState = state;
  b.dataset.state = state; b.setAttribute("aria-expanded", String(syncUi.open));
  // On a phone the label is the status, so a long username is never cut off; the name is in the tooltip and the panel.
  const word = {synced: "Synced", saving: "Saving…", pending: "Waiting", failed: "Not synced", conflict: "Needs a look"}[state];
  b.querySelector(".slabel").textContent = !SY ? "Sync" : state === "saving" ? "Saving…" : state === "failed" ? "Not synced" : narrow.matches ? word : SY.name;
  const when = SY && SY.at ? ago(SY.at) : "";
  b.title = {off: "Save and continue on another device", synced: `Synced as ${SY && SY.name}${when ? " · " + when : ""}`, saving: "Saving your progress…", pending: `Changes are waiting to sync (${SY && SY.name})`,
    failed: syncUi.error ? "Not synced: " + syncUi.error : "Not synced: couldn’t reach the server. It will keep trying. Open to try again.", conflict: "Sync needs your attention"}[state];
}
function renderSyncPanel(){
  const v = id => (document.getElementById(id) || {}).value, n = v("sync-name"), p = v("sync-pin");
  keepFocus(renderSyncPanelRaw);
  const put = (id, x) => { const el = document.getElementById(id); if (el && x && !el.value) el.value = x; };
  put("sync-name", n); put("sync-pin", p);
}
function renderSyncPanelRaw(){
  const p = document.getElementById("syncpanel"); if (!p) return;
  p.hidden = !syncUi.open;
  if (!syncUi.open) return;
  let h = `<div class="sphead"><h2>Continue on another device</h2><button type="button" class="btn small" data-act="sync-close" aria-label="Close">Close</button></div>`;
  if (syncUi.error) h += `<p class="err" role="alert">${esc(syncUi.error)}</p>`;
  if (SY && syncUi.conflict) {
    const c = syncUi.conflict; let r = null; try { r = normalise(JSON.parse(c.data)); } catch(e) {}
    const here = answeredSet(S), there = r ? answeredSet(r) : new Set(), only = (x, y) => [...x].filter(q => !y.has(q)).length;
    const line = (n, k, when) => `${n} question${n === 1 ? "" : "s"} answered${k ? ` (${k} not in the other copy)` : ""}, last changed ${when}`;
    h += `<p>Your progress changed on this device <b>and</b> on another device since they last synced.</p>
      <ul class="cmp"><li><b>This device:</b> ${line(here.size, only(here, there), ago(S.ts))}</li><li><b>Other device:</b> ${line(there.size, only(there, here), ago((r && r.ts) || c.updated))}</li></ul>
      <p><b>Combine both</b> keeps every answer from both copies. If a question was answered on both, the more recently checked answer is kept.</p>
      <div class="row"><button type="button" class="btn primary" data-act="sync-combine">Combine both</button></div>
      <p class="muted">Or replace one copy completely. A safety copy of the replaced progress is kept on this device for ${KEEP_DAYS} days (Settings).</p>
      <div class="row"><button type="button" class="btn small" data-act="sync-use-remote">Replace this device’s progress with the other device’s</button><button type="button" class="btn small" data-act="sync-keep-local">Replace the other device’s progress with this device’s</button></div>`;
  } else if (SY) {
    if (syncUi.note) h += `<p class="snote" role="status">${esc(syncUi.note.msg)}${syncUi.note.at ? ` <button type="button" class="btn small" data-act="sync-undo">Undo</button>` : ""}</p>`;
    const stt = syncState(), line = {synced: `✓ Synced${SY.at ? " " + ago(SY.at) : ""}`, saving: "Saving…", pending: "Changes waiting to sync…", failed: "✕ Not synced. It will keep trying."}[stt];
    h += `<p class="sstate" data-s="${stt}" role="status">${line}</p>
      <p>Syncing as <b>${esc(SY.name)}</b>. Your progress saves automatically a few seconds after each change, and the newest copy loads when you open the site on any device.</p>
      <div class="row"><button type="button" class="btn small primary" data-act="sync-now"${syncUi.busy ? " disabled" : ""}>${stt === "failed" ? "Try again" : "Sync now"}</button><button type="button" class="btn small" data-act="sync-unlink">Stop syncing on this device</button><button type="button" class="btn small danger" data-act="sync-delete">Delete saved progress</button></div>`;
    if (syncUi.confirmDelete) h += `<div class="confirm"><span>Delete the progress saved under “${esc(SY.name)}” from the server? This device keeps its own copy.</span><div class="row"><button type="button" class="btn small danger" data-act="sync-delete-yes">Delete it</button><button type="button" class="btn small" data-act="sync-delete-no">Cancel</button></div></div>`;
  } else if (syncUi.pendingLink) {
    h += `<p>“${esc(syncUi.pendingLink.name)}” already has saved progress. Load it onto this device, or replace it with this device’s progress?</p>
      <div class="row"><button type="button" class="btn primary" data-act="sync-link-load">Load the saved progress</button><button type="button" class="btn" data-act="sync-link-replace">Replace it with this device’s</button><button type="button" class="btn" data-act="sync-link-cancel">Cancel</button></div>`;
  } else {
    h += `<p>Pick a username and a 4–8 digit PIN, then use the same pair on any device to carry on where you left off. There’s no email or account.</p>
      <form class="syncform" id="syncform"><div class="sf"><label for="sync-name">Username</label><input id="sync-name" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required></div>
      <div class="sf"><label for="sync-pin">PIN</label><input id="sync-pin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="current-password" required></div>
      <div class="row"><button type="submit" class="btn primary" data-mode="save"${syncUi.busy ? " disabled" : ""}>Save and link this device</button><button type="submit" class="btn" data-mode="load"${syncUi.busy ? " disabled" : ""}>Load my progress</button></div></form>
      <p class="muted">Your username and progress are stored on the site’s server. Choose a name that doesn’t identify you if you prefer. You can delete it at any time.</p>`;
  }
  p.innerHTML = h;
}
async function linkDevice(mode, name, pin){
  syncUi.busy = true; syncUi.error = ""; renderSyncPanel();
  try {
    if (mode === "load") {
      const res = await syncCall("load", {name, pin});
      if (res.status === 200 && answeredCount(S) && res.body.data !== JSON.stringify(S) && !confirm("Load the progress saved under this username? It replaces the progress on this device.")) { syncUi.busy = false; renderSyncPanel(); return; }
      if (res.status === 200) { SY = {name: name.trim().toLowerCase(), pin, lastTs: 0}; adopt(res.body.data, res.body.ts); syncUi.status = "saved"; announce("Progress loaded."); }
      else syncUi.error = syncErr(res);
    } else {
      const res = await syncCall("save", {name, pin, data: JSON.stringify(S), ts: S.ts, base: 0});
      if (res.status === 200) { SY = {name: name.trim().toLowerCase(), pin, lastTs: res.body.ts, at: Date.now()}; saveLink(); syncUi.status = "saved"; announce("This device is now syncing."); }
      else if (res.status === 409) syncUi.pendingLink = {name, pin};
      else syncUi.error = syncErr(res);
    }
  } catch(e) { syncUi.error = "Couldn’t reach the server. Check your connection and try again."; }
  syncUi.busy = false; renderSyncButton(); renderSyncPanel();
}
document.addEventListener("submit", e => {
  if (e.target.id !== "syncform") return;
  e.preventDefault();
  const mode = (e.submitter && e.submitter.dataset.mode) || "save";
  linkDevice(mode, document.getElementById("sync-name").value, document.getElementById("sync-pin").value);
});
async function syncAction(act){
  switch (act) {
    case "sync-open": syncUi.open = !syncUi.open; syncUi.confirmDelete = false; syncUi.error = ""; syncUi.note = null; renderSyncButton(); renderSyncPanel(); if (syncUi.open) document.getElementById(SY ? "syncpanel" : "sync-name")?.focus(); break;
    case "sync-close": syncUi.open = false; syncUi.error = ""; syncUi.note = null; renderSyncButton(); renderSyncPanel(); document.getElementById("syncbtn")?.focus(); break;
    case "sync-now": // send this device’s changes if it has any, otherwise fetch the latest copy
      syncUi.busy = true; renderSyncPanel();
      if (!SY) { syncUi.busy = false; renderSyncPanel(); break; }
      if (S.ts > (SY.lastTs || 0)) await pushSync(); else await syncOnStart();
      syncUi.busy = false; renderSyncPanel(); break;
    case "sync-unlink": SY = null; saveLink(); syncUi.status = ""; syncUi.conflict = null; renderSyncButton(); renderSyncPanel(); announce("This device has stopped syncing. Its progress is kept."); break;
    case "sync-delete": syncUi.confirmDelete = true; renderSyncPanel(); break;
    case "sync-delete-no": syncUi.confirmDelete = false; renderSyncPanel(); break;
    case "sync-delete-yes": {
      if (!SY) { syncUi.confirmDelete = false; renderSyncPanel(); break; }
      const res = await syncCall("delete", {name: SY.name, pin: SY.pin}).catch(() => ({status: 0, body: {}}));
      if (res.status === 200 || res.status === 404) { SY = null; saveLink(); syncUi.confirmDelete = false; syncUi.status = ""; announce("Saved progress deleted from the server."); }
      else syncUi.error = syncErr(res);
      renderSyncButton(); renderSyncPanel(); break;
    }
    case "sync-combine": { // union of both copies, then saved here and uploaded on top of the other device's copy
      const c = syncUi.conflict; if (!c) break;
      let o = null; try { o = JSON.parse(c.data); } catch(e) {}
      syncUi.conflict = null; SY.lastTs = c.ts; saveLink();
      takeCopy(mergeState(S, o)); save(true); render();
      syncUi.note = {msg: `Combined: both copies’ answers are kept (${answeredSet(S).size} questions answered).`};
      announce("Both copies combined."); await pushSync(); break;
    }
    case "sync-use-remote": {
      const c = syncUi.conflict; if (!c) break;
      const at = keepSnapshot(JSON.stringify(S), "this");
      if (!at && !confirm("A safety copy of this device’s progress couldn’t be saved, so this can’t be undone. Replace it anyway?")) break;
      syncUi.conflict = null; const was = S.ts || 0; adopt(c.data, c.ts);
      if (S.ts <= was) save(true, false, true); // newer than the copy other open tabs hold, so they take it too
      syncUi.status = "saved"; syncUi.note = {msg: `This device now has the other device’s progress. Its own copy is kept for ${KEEP_DAYS} days.`, at};
      renderSyncButton(); renderSyncPanel(); break;
    }
    case "sync-keep-local": { // uploads on top of the copy shown; if another device has saved again since, the panel asks again
      const c = syncUi.conflict; if (!c) break;
      const at = keepSnapshot(c.data, "other");
      if (!at && !confirm("A safety copy of the other device’s progress couldn’t be saved, so this can’t be undone. Replace it anyway?")) break;
      try { const o = normalise(JSON.parse(c.data)); addMocks(S.mocks, o.mocks); addMocks(S.mocks, slotMock(o)); } catch(e) {} // the other device's finished mocks are kept
      syncUi.conflict = null; SY.lastTs = c.ts; saveLink(); S.ts = Math.max(S.ts || 0, c.ts); save(true);
      syncUi.note = {msg: `Your other devices will get this device’s progress. Their copy is kept here for ${KEEP_DAYS} days.`, at};
      await pushSync(); break;
    }
    case "sync-undo": { const n = syncUi.note; if (n && n.at && restoreSnapshot(n.at)) syncUi.note = {msg: "Restored the copy that was replaced."}; renderSyncPanel(); break; }
    case "sync-link-load": { if (!syncUi.pendingLink) break; const {name, pin} = syncUi.pendingLink; syncUi.pendingLink = null; await linkDevice("load", name, pin); break; }
    case "sync-link-replace": {
      if (!syncUi.pendingLink) break;
      const {name, pin} = syncUi.pendingLink; syncUi.pendingLink = null;
      SY = {name: name.trim().toLowerCase(), pin, lastTs: 0}; saveLink(); await pushSync(true); break;
    }
    case "sync-link-cancel": syncUi.pendingLink = null; renderSyncPanel(); break;
  }
}

// ---------- error reports ----------
// Problems visitors hit are sent to the site owner (POST /api/error) with enough context to fix them and no personal data:
// the app version, which screen and kind of set was open, a coarse browser family ("Chrome 130 / Android", never the full
// browser string), screen size, a short trail of recent button codes, and our own script lines from the stack. Never
// answers, question text, anything typed, Sync names or PINs. Sent only with anonymous sharing on, at most 5 per page load,
// each distinct problem once. The helpers between TELEMETRY:start and :end are pure (tools/test-telemetry.mjs).
// TELEMETRY:start
const OUR_JS = /\/(app|questions|guide|exam|design|explain|studyplan|phrases|standards|tags|sw)\.js/;
// "Chrome 130 / Android": the browser family, its major version and the operating system, nothing else.
function uaFamily(ua){
  ua = String(ua || "");
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /CrOS/.test(ua) ? "ChromeOS" : /Windows/.test(ua) ? "Windows" : /Macintosh|Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other";
  const kinds = [[/EdgA?\/(\d+)|EdgiOS\/(\d+)/, "Edge"], [/SamsungBrowser\/(\d+)/, "Samsung"], [/OPR\/(\d+)|OPiOS\/(\d+)/, "Opera"], [/Firefox\/(\d+)|FxiOS\/(\d+)/, "Firefox"],
    [/CriOS\/(\d+)|Chrome\/(\d+)/, "Chrome"], [/Version\/(\d+)[\d.]*(?: Mobile\/\w+)? Safari\//, "Safari"]];
  for (const [re, name] of kinds) { const m = ua.match(re); if (m) return `${name} ${m[1] || m[2]} / ${os}`; }
  return "Other / " + os;
}
// Text that might hold something personal is cut out: e-mail addresses, runs of 4+ digits (a PIN; script line numbers such
// as app.js:1279 stay), long double-quoted text (a browser quoting what it failed to read), web addresses beyond their file
// name, and any run of 6 words that also appears in the question bank (bank: its text in lower case, words only).
function scrub(s, max, bank){
  s = String(s == null ? "" : s).replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\b(?:https?|blob|file):\/\/[^\s'"`)]*/gi, u => (u.split(/[?#]/)[0].split("/").pop() || "url"))
    .replace(/[^\s@'"`]+@[^\s@'"`]+\.[a-z]{2,}/gi, "[email]")
    .replace(/[^\s'"`]*[^\s@'"`]@[^\s'"`]*|@[^\s@'"`][^\s'"`]*/g, "[email]") // a half-quoted address (JSON.parse errors echo the start of the text)
    .replace(/(\.js(?::\d+){0,2})|\d{4,}/g, (m, js) => js ? m : "#")
    .replace(/["“”`][^"“”`]{6,}(?:["“”`]|$)/g, "\"…\"")
    .replace(/\s+/g, " ").trim();
  if (bank) {
    const w = s.split(" "), cut = new Array(w.length).fill(false), norm = x => x.toLowerCase().replace(/[^a-z]+/g, " ").trim();
    for (let i = 0; i + 6 <= w.length; i++) { const p = norm(w.slice(i, i + 6).join(" ")); if (p.split(" ").length >= 6 && bank.includes(" " + p + " ")) cut.fill(true, i, i + 6); }
    s = w.map((x, i) => cut[i] ? (cut[i - 1] ? null : "…") : x).filter(x => x != null).join(" ");
  }
  return s.slice(0, max || 200);
}
// Up to 6 stack frames: function name and file:line:col for our own scripts, "(other)" for anyone else's.
function trimStack(st){
  const out = [];
  for (const line of String(st || "").split("\n")) {
    if (out.length >= 6) break;
    const loc = line.match(/\/([\w-]+\.js)(?:\?[^:\s)]*)?:(\d+):(\d+)/);
    if (!loc || !OUR_JS.test("/" + loc[1])) { if (/:\d+:\d+/.test(line) && out[out.length - 1] !== "(other)") out.push("(other)"); continue; }
    const fn = (line.match(/^\s*at\s+(?:async\s+)?([\w$.]+)\s+\(/) || line.match(/^\s*([\w$.]+)@/) || [])[1];
    out.push((fn ? fn.slice(0, 40) + " " : "") + `${loc[1]}:${loc[2]}:${loc[3]}`);
  }
  return out;
}
// At most max reports a page load, each kind+message once, and fewer of the noisier kinds.
function makeGate(max, perKind){
  const seen = new Set(), kinds = {}; let n = 0;
  return (kind, key) => {
    if (n >= max || seen.has(kind + "|" + key) || (kinds[kind] || 0) >= (perKind[kind] || max)) return false;
    seen.add(kind + "|" + key); kinds[kind] = (kinds[kind] || 0) + 1; n++; return true;
  };
}
// The last few button and screen codes, in memory only (never saved): [code, seconds ago, times in a row].
function makeCrumbs(size){
  const a = [];
  return {
    add(code, now){
      code = String(code || "").toLowerCase().replace(/[^a-z0-9:-]/g, "").slice(0, 24); if (!code) return;
      const last = a[a.length - 1];
      if (last && last[0] === code) { last[1] = now; last[2]++; return; }
      a.push([code, now, 1]); if (a.length > size) a.shift();
    },
    list(now){ return a.map(([c, t, n]) => n > 1 ? [c, Math.max(0, Math.round((now - t) / 1000)), n] : [c, Math.max(0, Math.round((now - t) / 1000))]); }
  };
}
// The report itself: a short message for grouping, and a detail object of codes, numbers and true/false only.
function telemetryPayload(kind, info, ctx, crumbs, bank){
  const code = (v, n) => String(v == null ? "" : v).replace(/[^A-Za-z0-9 #:./_-]/g, "").slice(0, n || 24);
  const i = info || {}, c = ctx || {}, d = {via: code(i.via || kind)};
  const where = i.file ? `${code(String(i.file).split(/[?#]/)[0].split("/").pop(), 30)}:${+i.line || 0}` : "";
  let msg;
  if (kind === "error" || kind === "rejection") {
    const text = scrub(String(i.message || "").replace(/^Uncaught (?:exception: )?/, ""), 200, bank);
    msg = (kind === "rejection" ? "Unhandled: " : "") + (i.name && !text.startsWith(i.name) ? code(i.name, 40) + ": " : "") + text + (where ? " @ " + where : "");
  } else if (kind === "api") msg = `API ${code(i.ep, 20)} ${+i.st || "network"}`;
  else if (kind === "slow") msg = `Page busy for over ${i.ms >= 5000 ? 5 : i.ms >= 2000 ? 2 : 1} s`;
  else msg = `${{sw: "Service worker", storage: "Saving in this browser", sync: "Sync"}[kind] || "Problem"} failed: ${code(i.reason || i.name || "unknown", 40)}`;
  if (i.name) d.name = code(i.name, 40);
  if (where) d.loc = where + (i.col ? ":" + (+i.col || 0) : "");
  const stack = trimStack(i.stack); if (stack.length) d.stack = stack;
  if (i.ep) d.ep = code(i.ep, 20); if (i.st != null) d.st = +i.st || 0; if (i.ms) d.ms = Math.round(i.ms / 100) * 100; if (i.reason) d.reason = code(i.reason, 40);
  for (const k of ["v", "view", "set", "mode", "ptr", "lang"]) if (c[k]) d[k] = code(c[k], 16);
  if (c.br) d.br = code(c.br, 40);
  if (c.hash != null) d.hash = /^#?[a-z0-9.-]{0,30}$/i.test(c.hash) ? String(c.hash).slice(0, 31) : "#other";
  for (const k of ["app", "online", "store", "calm"]) if (typeof c[k] === "boolean") d[k] = c[k];
  for (const k of ["vw", "vh", "up"]) if (Number.isFinite(c[k])) d[k] = Math.max(0, Math.min(1e6, Math.round(c[k])));
  if (Array.isArray(c.open) && c.open.length) d.open = c.open.slice(0, 8).map(x => code(x, 16));
  if (crumbs && crumbs.length) d.crumbs = crumbs.slice(-10);
  return {kind, msg: msg.slice(0, 300), detail: d};
}
// TELEMETRY:end
const crumbs = makeCrumbs(10), telGate = makeGate(5, {api: 2, slow: 1, sw: 1, storage: 1, sync: 2});
let telBusy = false, telBank = null; const telRaw = new Set();
function crumb(code){ try { crumbs.add(code, Date.now()); } catch(e) {} }
window.dftCrumb = crumb; // the exam screen (exam.js) adds its own button codes
// What was on screen. Each part on its own, so a page that failed half-way through starting still reports the rest.
function telemetryContext(){
  const c = {}, mm = q => { try { return !!(window.matchMedia && matchMedia(q).matches); } catch(e) { return false; } };
  const put = f => { try { f(); } catch(e) {} };
  put(() => { c.v = BUILD; });
  put(() => { c.view = S.view; const set = S.sets[S.setId]; c.set = S.setId === "custom" && set ? (isMock(set) ? "mock" : set.kind || "quiz") : "paper"; c.mode = set && set.mode; });
  put(() => { c.hash = location.hash; c.online = navigator.onLine; c.lang = navigator.language; c.br = uaFamily(navigator.userAgent); });
  put(() => { c.app = mm("(display-mode: standalone)") || navigator.standalone === true; c.calm = calm(); c.ptr = mm("(pointer: coarse)") ? "coarse" : mm("(pointer: fine)") ? "fine" : "none"; });
  put(() => { c.vw = window.innerWidth; c.vh = window.innerHeight; c.up = performance.now() / 1000; });
  put(() => { c.store = storageOk; });
  const open = c.open = [];
  put(() => { if (document.getElementById("update-bar")) open.push("update"); if (document.querySelector(".tour")) open.push("tour"); if (document.querySelector(".confirm")) open.push("confirm"); });
  put(() => { if (syncUi.open) open.push("sync"); if (syncUi.conflict) open.push("conflict"); });
  put(() => { if (window.Exam && Exam.isOpen()) open.push("exam"); if (ui.building) open.push("builder"); });
  return c;
}
// Never throws and never reports itself: the send uses the browser's own fetch, so a failed report is not "a failed API call".
const rawFetch = window.fetch ? window.fetch.bind(window) : null;
function report(kind, info){
  try {
    if (telBusy || !rawFetch || location.protocol === "file:" || !S.share) return;
    const raw = kind + "|" + String(info && (info.message || info.reason || info.ep) || "").slice(0, 120) + "|" + (info && info.line || "");
    if (telRaw.has(raw) || telRaw.size >= 20) return; // a repeating error (say, in a loop) costs nothing after the first time
    telRaw.add(raw); telBusy = true;
    try {
      if (telBank == null && (kind === "error" || kind === "rejection")) { telBank = ""; try { telBank = " " + JSON.stringify(Q).toLowerCase().replace(/[^a-z]+/g, " ") + " "; } catch(e) {} }
      const p = telemetryPayload(kind, info, telemetryContext(), crumbs.list(Date.now()), telBank);
      if (!telGate(kind, p.msg)) return;
      const body = JSON.stringify(p);
      if (body.length <= 6000) rawFetch(API + "/api/error", {method: "POST", headers: {"Content-Type": "application/json"}, body, keepalive: true}).catch(() => {});
    } finally { telBusy = false; }
  } catch(e) {}
}
window.addEventListener("error", e => { try {
  const er = e.error, ours = !!e.filename && OUR_JS.test(e.filename);
  // ignore extensions and third-party scripts; an error the browser files under the page itself counts if its stack runs through our code
  if (!ours && !(er && OUR_JS.test(String(er.stack || "")) && !foreignRejection(er))) return;
  const at = ours ? [0, e.filename, e.lineno, e.colno] : [...String(er.stack).matchAll(/\/([\w-]+\.js)(?:\?[^:\s)]*)?:(\d+):(\d+)/g)].find(m => OUR_JS.test("/" + m[1])) || [];
  report("error", {via: "error", name: er && er.name, message: e.message, stack: er && er.stack, file: at[1], line: at[2], col: at[3]});
} catch(err) {} });
// A rejection thrown by a visitor's own browser extension (for example a Safari web extension failing with SFErrorDomain) is not a site bug.
function foreignRejection(r){
  const text = String(r && (r.message || r) || ""), st = String(r && r.stack || "");
  if (/sendNativeMessage|SFErrorDomain|(?:chrome|moz|safari|safari-web)-extension:/i.test(text + " " + st)) return true;
  return !!st && !/\/(app|questions|guide|exam|design|explain|studyplan|sw)\.js/.test(st); // has a stack, but none of it is our code
}
window.addEventListener("unhandledrejection", e => { try {
  const r = e.reason; if (r && r.name === "TypeError" && /fetch|network|load failed/i.test(r.message)) return; // offline, not a bug
  if (foreignRejection(r)) return;
  const at = String(r && r.stack || "").match(/\/([\w-]+\.js)(?:\?[^:\s)]*)?:(\d+):(\d+)/) || [];
  report("rejection", {via: "rejection", name: r && r.name, message: r && r.message || r, stack: r && r.stack, file: at[1], line: at[2], col: at[3]});
} catch(err) {} });
const netFails = {}; // consecutive network failures per endpoint, so a single blip is not reported
// Failed calls to the site's own API: the endpoint and status only (never what was sent or received). Sync reports its own
// failures by reason, and expected refusals (wrong PIN 401, conflict 409, locked 423, rate limit 429) are not problems.
if (rawFetch) window.fetch = function(input){
  const p = rawFetch.apply(window, arguments);
  try {
    const ep = (String(typeof input === "string" ? input : input && input.url || "").match(/\/api\/([a-z-]+)/) || [])[1];
    if (ep && ep !== "error" && ep !== "sync") p.then(r => { netFails[ep] = 0; if (r.status >= 500 || [400, 403, 404, 405, 413].includes(r.status)) report("api", {ep, st: r.status}); },
      er => { if (navigator.onLine && !(er && er.name === "AbortError") && (netFails[ep] = (netFails[ep] || 0) + 1) >= 3) report("api", {ep, st: 0}); }); // one dropped request (a Mac waking, Wi-Fi to mobile) is retried by the queues; only repeats are a problem
  } catch(e) {}
  return p;
};
// A task that froze the page for over a second (where the browser can tell us; Chrome and Edge).
try { if (window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).includes("longtask"))
  new PerformanceObserver(l => { for (const t of l.getEntries()) if (t.duration > 1000) report("slow", {ms: t.duration}); }).observe({type: "longtask"}); } catch(e) {}

// ---------- private usage stats ----------
// ---------- moving to dentalsjt.me ----------
// Browsers keep saved progress separately for each address, so it has to be carried across. At an old address: with nothing
// saved (or once moved) the visitor goes straight to the new one; with saved progress a bar offers to move it. The progress travels
// in the part of the address after "#", which is never sent to a server, and the old copy is left alone (add ?stay to see it).
const HOME = "https://dentalsjt.me/", OLD_SITES = {w: WORKER + "/", g: "https://sajeev2112.github.io/dft-sjt-mock/"};
const OLD_HOME = Object.keys(OLD_SITES).find(k => new URL(OLD_SITES[k]).hostname === location.hostname) || ""; // "w", "g", or "" when this isn't an old address
// Progress arriving from an old address: #move=<w or g>.<progress code>. Taken out of the address bar at once.
const MOVE_IN = /^#move=([wg])\.(SJT[01]\.[\w-]+)$/.exec(location.hash);
if (MOVE_IN) history.replaceState(null, "", location.pathname + location.search);
const MOVED_KEY = "dft-moved";
function hasWork(s){ return !!(answeredCount(s) || s.mocks.length || s.exam || Object.keys(s.flags).length || Object.values(s.sets).some(x => x && Object.keys(x.ans).length)); }
function moveStep(f){ return !f.old || f.stay || !f.online ? "stay" : f.app || (f.work && !f.moved) ? "ask" : "go"; }
function moveFacts(){
  let moved = false; try { moved = localStorage.getItem(MOVED_KEY) === "1"; } catch(e) {}
  const app = !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  return {old: !!OLD_HOME, stay: /[?&]stay\b/.test(location.search), online: navigator.onLine, app, work: hasWork(S) || !!SY, moved};
}
function moveBar(text, buttons){
  document.querySelectorAll("#move-bar, #update-bar").forEach(x => x.remove());
  const bar = document.createElement("div"); bar.id = "move-bar"; bar.setAttribute("role", "status");
  bar.innerHTML = `<span>${esc(text)}</span>`;
  buttons.forEach(([label, act], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (!i) b.className = "primary"; b.onclick = () => { bar.remove(); act && act(); }; bar.appendChild(b); });
  document.body.appendChild(bar);
}
async function offerMove(){
  await idbFirst; await new Promise(r => setTimeout(r, 0)); // a backup copy may have been restored just now
  const f = moveFacts(), step = moveStep(f);
  if (f.stay) { try { localStorage.removeItem(MOVED_KEY); } catch(e) {} }
  if (step === "go") location.replace(HOME + location.hash);
  if (step === "ask") moveBar("This site has moved to dentalsjt.me." + (f.work ? " Your saved progress can come with you." : ""), [["Move now", async () => {
    crumb("move-out"); keepUnsaved();
    const code = f.work ? "#move=" + OLD_HOME + "." + await makeCode() : "";
    try { localStorage.setItem(MOVED_KEY, "1"); } catch(e) {}
    location.href = HOME + code;
  }], ["Later"]]);
}
async function takeMove(from, code){
  let n;
  try { n = await readCode(code); }
  catch(e) { moveBar("Your progress didn’t come across. It’s still saved at the old address.", [["Go back to it", () => { location.href = OLD_SITES[from] + "?stay"; }], ["Close"]]); return; }
  await idbFirst; await new Promise(r => setTimeout(r, 0));
  const finish = copy => {
    crumb("move-in"); S = copy; S.view = "practice"; timerOn = false; autoPausedSet = null; save(true, false, true);
    try { localStorage.setItem(TOUR_KEY, "1"); } catch(e) {} // they already know the site
    render(); flush();
    moveBar("Your progress is here. Use dentalsjt.me from now on. If you use Sync, sign in to it again.", [["OK"]]);
  };
  if (!hasWork(S)) finish(n);
  else moveBar("Add the progress from the old address to what’s already saved here?", [["Add it", () => finish(mergeState(S, n))], ["No thanks"]]); // asked, because anyone could make such a link
}
// One anonymous visit per page load (random browser code only); respects the anonymous-sharing setting.
function countVisit(){
  if (moveStep(moveFacts()) === "go") return; // about to be sent to the new address, which counts it
  // A reload the site started itself to install an update is not a new visit.
  try { if (sessionStorage.getItem("dft-update-reload")) { sessionStorage.removeItem("dft-update-reload"); return; } } catch (e) {}
  if (!S.share || location.protocol === "file:" || /^(localhost|127\.)/.test(location.hostname)) return;
  const app = !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  fetch(API + "/api/visit", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({client:S.cid, app}), keepalive:true}).catch(() => {});
}

// ---------- start ----------
window.addEventListener("online", flush);
window.addEventListener("online", flushMockEvents);
// The site reloads itself to install an update only where that can't interrupt anything: never in Practice (a question is
// always open there, answered or not), the exam screen or a running mock, and never with a clock running, a form, a
// confirmation, a drag, the Sync panel or a study plan being written. Takes plain facts so tools/test-update.mjs can check it.
function updateMayReload(f){ return ["mocks", "results", "guide", "settings"].includes(f.view) && !f.exam && !f.mock && !f.timer && !f.building && !f.typing && !f.feedback && !f.dialog; }
const BUILD = "61982077f1"; // this page's build version, set by tools/build.js
// What's on screen right now, for updateMayReload and the welcome tour (an open tour counts as a dialog).
const quietFacts = () => { const c = S.sets.custom; return {view: S.view, exam: !!(window.Exam && Exam.isOpen()), mock: !!c && mockLive(c) && !c.left, timer: timerOn, building: ui.building,
  typing: busyTyping() || !!(document.getElementById("code-in") || {}).value || !!ui.code, feedback: ui.fbOpen != null, dialog: !!syncUi.conflict || !!document.querySelector(".dragging, .confirm, .sp-go:disabled, .tour")}; };

// ---------- welcome tour ----------
// A short look round the real screens, shown once to everyone (new and existing visitors), and again from Settings or the
// Guide. "Seen" is kept only in this browser (never in synced progress); without storage it never starts by itself. It moves
// between tabs without touching the address bar, so it adds no history, can't set off an update reload and saves nothing.
const TOUR_KEY = "dft-tour";
const tourTab = v => [`.views [data-v="${v}"]`, `.nd-tabbar [data-v="${v}"]`]; // top tabs, or the bottom bar on a phone
const TOUR = [
  {v: "practice", at: tourTab("practice"), t: "Welcome! Start in Practice", b: "Ten papers of practice questions, plus quick quizzes by area or theme. Answer a question, press Check answer, and you’ll see the key and the reasoning."},
  {v: "practice", at: [".nd-revmis:not([hidden])", "#newquiz"], t: "My mistakes", b: "Questions you lose marks on collect in My mistakes, a rolling quiz with the oldest first. After a wrong answer, Explain my mistake (Beta) gives a short AI explanation of where it went wrong."},
  {v: "mocks", at: tourTab("mocks"), t: "Mock exams", b: "Fixed, timed 56-question papers marked like the real test. Every attempt you finish is kept here."},
  {v: "results", at: [".pgoal"], t: "Progress and your exam countdown", b: "Your scores by theme and how your mocks compare with everyone else’s. Add your SJT date here for a countdown and a daily target."},
  {v: "guide", at: tourTab("guide"), t: "Guide", b: "How the answers are keyed, a playbook for each theme, and the GDC Standards in plain English."},
  {v: "settings", at: tourTab("settings"), t: "Settings", b: "Move your progress to another device, install the app, choose a colour, or take this tour again."},
  {v: null, at: ["#syncbtn"], t: "Sync", b: "Pick a username and PIN to carry your progress between your phone and laptop. No email needed."}
];
// true / false, or null when this browser won't store anything (then the tour only opens when asked for).
function tourSeen(){ try { return localStorage.getItem(TOUR_KEY) === "1"; } catch(e) { return null; } }
// Starts by itself only if not seen, never over the update banner, and only on a quiet screen: one where an update may
// reload, or Practice with nothing under way (no quiz, no exam-mode paper, no half-answered question).
function tourMayStart(f){ return f.seen === false && !f.update && (updateMayReload(f) || f.view === "practice" && f.idle && updateMayReload({...f, view: "results"})); }
function tourFacts(){ const set = curSet(), qi = curQi(); return {...quietFacts(), seen: tourSeen(), update: !!document.querySelector("#update-bar, #move-bar"), idle: S.setId !== "custom" && set.mode !== "exam" && (!started(set, qi) || revealed(set, qi))}; }
let tour = null; // {i, from: where you were, el: the overlay}
function startTour(){
  if (tour) return;
  tour = {i: 0, from: {view: S.view, y: window.scrollY, cite: ui.citeFrom, focus: document.activeElement}};
  document.querySelectorAll(".nd-tip").forEach(t => t.remove()); // the Sync tip bubble: the tour covers Sync
  const el = tour.el = document.createElement("div"); el.className = "tour";
  el.innerHTML = `<div class="tour-ring" aria-hidden="true"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-b" tabindex="-1">` +
    `<div aria-live="polite"><p class="tour-n"></p><h2 class="tour-t" id="tour-t"></h2><p class="tour-b" id="tour-b"></p></div>` +
    `<div class="tour-btns"><button type="button" class="btn small tour-skip">Skip tour</button><span><button type="button" class="btn small tour-back">Back</button><button type="button" class="btn small primary tour-next">Next</button></span></div></div>`;
  el.querySelector(".tour-skip").onclick = () => endTour();
  el.querySelector(".tour-back").onclick = () => tourStep(tour.i - 1);
  el.querySelector(".tour-next").onclick = () => tour.i < TOUR.length - 1 ? tourStep(tour.i + 1) : endTour();
  el.addEventListener("keydown", e => {
    const k = e.key, card = el.querySelector(".tour-card");
    if (k === "Escape") endTour();
    else if (k === "ArrowRight") el.querySelector(".tour-next").click();
    else if (k === "ArrowLeft") tourStep(tour.i - 1);
    else if (k === "Tab") { // focus stays in the card
      const b = [...card.querySelectorAll("button:not([hidden])")], i = b.indexOf(document.activeElement);
      b[i < 0 ? 0 : (i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    }
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  [...document.body.children].forEach(c => { if (!c.inert && c.tagName !== "SCRIPT") { c.inert = true; c.dataset.tourInert = "1"; } }); // the page behind can't be reached
  document.body.appendChild(el);
  window.addEventListener("resize", tourPlace); window.addEventListener("scroll", tourPlace, {passive: true});
  tourStep(0);
}
function tourStep(i){
  if (!tour || i < 0 || i >= TOUR.length) return;
  const s = TOUR[tour.i = i], el = tour.el; crumb("tour:" + i);
  if (s.v && s.v !== S.view) { S.view = s.v; render(); window.scrollTo({top: 0, behavior: "instant"}); }
  el.querySelector(".tour-n").textContent = `Step ${i + 1} of ${TOUR.length}`;
  el.querySelector(".tour-t").textContent = s.t; el.querySelector(".tour-b").textContent = s.b;
  el.querySelector(".tour-back").hidden = !i;
  el.querySelector(".tour-next").textContent = i === TOUR.length - 1 ? "Done" : "Next";
  const t = tourTarget(s); if (t && getComputedStyle(t).position !== "fixed" && !t.closest(".top")) t.scrollIntoView({block: "center", behavior: "instant"});
  tourPlace(); setTimeout(tourPlace, 350); // again once a new tab has slid into place
  el.querySelector(".tour-next").focus({preventScroll: true});
}
// The first of a step's elements that's showing (the top tabs on a computer, the bottom bar on a phone).
function tourTarget(s){ for (const q of s.at) { const t = document.querySelector(q); if (t && t.getClientRects().length) return t; } return null; }
// Rings the element and puts the card below it, or above it if there's no room, kept 16px inside the screen.
function tourPlace(){
  if (!tour) return;
  const ring = tour.el.querySelector(".tour-ring"), card = tour.el.querySelector(".tour-card"), t = tourTarget(TOUR[tour.i]);
  const vw = document.documentElement.clientWidth, vh = window.innerHeight, w = card.offsetWidth, h = card.offsetHeight;
  ring.hidden = !t;
  if (!t) { card.style.left = (vw - w) / 2 + "px"; card.style.top = Math.max(16, (vh - h) / 2) + "px"; return; }
  const r = t.getBoundingClientRect(), p = 6, top = Math.max(r.top - p, 4), bottom = Math.min(r.bottom + p, vh - 4);
  Object.assign(ring.style, {left: r.left - p + "px", top: top + "px", width: r.width + 2 * p + "px", height: Math.max(0, bottom - top) + "px"});
  const below = bottom + 12, above = top - 12 - h;
  card.style.top = (below + h <= vh - 16 ? below : above >= 16 ? above : Math.max(16, vh - h - 16)) + "px";
  card.style.left = Math.min(Math.max(16, r.left + r.width / 2 - w / 2), vw - w - 16) + "px";
}
// Finished or skipped: never auto-start again, and put you back where you were.
function endTour(){
  if (!tour) return;
  const f = tour.from; tour.el.remove(); tour = null; crumb("tour-end");
  try { localStorage.setItem(TOUR_KEY, "1"); } catch(e) {}
  window.removeEventListener("resize", tourPlace); window.removeEventListener("scroll", tourPlace);
  document.querySelectorAll("[data-tour-inert]").forEach(c => { c.inert = false; delete c.dataset.tourInert; });
  if (S.view !== f.view) { S.view = f.view; ui.citeFrom = f.cite; persistAsIs(); render(); renderCiteBack(); } // as a tab press would, without a new history entry
  window.scrollTo({top: f.y, behavior: "instant"});
  const back = f.focus && f.focus.isConnected && f.focus !== document.body ? f.focus : document.querySelector(`[data-act="tour"]`);
  if (back && back.getClientRects().length) back.focus({preventScroll: true});
}
// First visit after this release: let the page settle, then wait for a quiet, visible screen.
if (tourSeen() === false) {
  const wait = setInterval(() => {
    if (tour || tourSeen() !== false) { clearInterval(wait); return; }
    if (document.visibilityState === "visible" && tourMayStart(tourFacts())) { clearInterval(wait); startTour(); }
  }, 2500);
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  // A new version installs in the background. On a quiet screen (Results, Guide, Settings) the page reloads once so
  // visitors see it straight away; anywhere else a banner lets them choose, and the update is applied the next time they
  // open a quiet screen. The reload never marks progress as changed, so Sync can't mistake it for new answers.
  let reloading = false, swReg = null, lastCheck = Date.now(), updateWaiting = false, newest = "", dismissed = "";
  const markUpdateReload = () => { try { sessionStorage.setItem("dft-update-reload", "1"); } catch (e) {} };
  const reloadNow = () => { crumb("update-reload"); reloading = true; markUpdateReload(); keepUnsaved(); location.reload(); };
  const reloadIfQuiet = () => { if (updateWaiting && !reloading && updateMayReload(quietFacts())) { reloadNow(); return true; } return false; };
  const showUpdateBar = () => {
    if (document.querySelector("#update-bar, #move-bar")) return;
    crumb("update-bar");
    const bar = document.createElement("div");
    bar.id = "update-bar"; bar.setAttribute("role", "status");
    bar.innerHTML = '<span>A new version of the site is ready. Your answers are saved.</span><button type="button" class="primary">Refresh now</button><button type="button" class="ghost" aria-label="Dismiss">Later</button>';
    bar.querySelector(".primary").addEventListener("click", reloadNow);
    bar.querySelector(".ghost").addEventListener("click", () => { dismissed = newest; bar.remove(); });
    document.body.appendChild(bar);
  };
  window.addEventListener("hashchange", () => setTimeout(reloadIfQuiet, 0)); // after the new view has been drawn
  navigator.serviceWorker.register("sw.js").then(reg => { swReg = reg; }).catch(e => report("sw", {reason: "register " + (e && e.name || "error")}));
  // Compare this page's build with the version the server publishes (version.json, written by the build). Only a real difference
  // is announced: the same number means nothing to say. Checked every few minutes while the page is open, when the visitor comes back
  // to it, and when the connection returns.
  const checkForUpdate = async force => {
    if (reloading || !navigator.onLine || (!force && Date.now() - lastCheck < 120000)) return;
    lastCheck = Date.now();
    try {
      const r = await fetch("version.json?t=" + Date.now(), {cache: "no-store"});
      if (!r.ok) return;
      const v = String((await r.json()).v || "");
      if (!/^[a-f0-9]{10}$/.test(v) || !/^[a-f0-9]{10}$/.test(BUILD) || v === BUILD) return;
      newest = v; updateWaiting = true; crumb("update-found");
      if (swReg) swReg.update().catch(e => { if (!(e && e.name === "TypeError")) report("sw", {reason: "update " + (e && e.name || "error")}); }); // let the offline copy catch up too
      if (!reloadIfQuiet() && dismissed !== v) showUpdateBar();
    } catch (e) { /* offline or a hiccup: try again at the next check */ }
  };
  setTimeout(() => checkForUpdate(true), 15000);
  setInterval(() => { if (document.visibilityState === "visible") checkForUpdate(); }, 300000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  window.addEventListener("online", () => checkForUpdate());
}
applyPlace(true); // this tab's own view, set, question and clock, if it was reloaded
if (location.hash) fromHash(); else render();
flush();
countVisit();
flushMockEvents();
renderSyncButton();
syncOnStart();
if (MOVE_IN) takeMove(MOVE_IN[1], MOVE_IN[2]); else if (OLD_HOME) offerMove();
(async () => {
  const backup = await idbFirst;
  if (backup) {
    try {
      const b = normalise(JSON.parse(backup));
      // the freshest copy wins, compared with what the page holds now (Sync may already have loaded a newer one)
      if (b.ts > (S.ts || 0)) { const view = S.view; addMocks(b.mocks, S.mocks); addMocks(b.mocks, slotMock(S)); S = b; applyPlace(false); S.view = view; persistAsIs(); scheduleSync(); render(); }
    } catch(e) {}
  } else if (answeredCount(S)) idbPut(JSON.stringify(S));
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch(e) {}
  if (S.view === "practice") renderPanel();
})();
