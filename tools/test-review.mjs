// Tests spaced review, the "How sure are you?" record, the Up next card and the answer screen's order (run: node tools/test-review.mjs).
// Pulls the real functions out of docs/app.js.
import fs from "node:fs";
import vm from "node:vm";
const src = fs.readFileSync(new URL("../docs/app.js", import.meta.url), "utf8");
let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error("not found in app.js: " + from); return src.slice(a, b); };
const J = x => JSON.stringify(x);
const DAY = 864e5, NOW = Date.UTC(2026, 11, 24, 12), ago = d => NOW - d * DAY;
const at = (g, d, c) => c ? {g, m: 20, t: ago(d), c} : {g, m: 20, t: ago(d)};

const P = vm.runInNewContext(cut("const REVIEW_DAYS", "function reviewList(") + cut("const SURE_WRONG", "function sureList(") + ";({reviewDue, sureStats, REVIEW_DAYS})");
const due = l => P.reviewDue({7: l}, NOW).length === 1;

// ---------- spaced review ----------
check("a question still wrong is left to My mistakes", !due([at(10, 30)]) && !due([at(20, 30), at(12, 10)]));
check("always right and never a guess: nothing to review", !due([at(20, 30)]) && !due([at(20, 90), at(20, 60)]));
check("put right after a mistake: due after 2 days, not before", !due([at(10, 5), at(20, 1.9)]) && due([at(10, 5), at(20, 2)]));
check("right a second time: 7 days", !due([at(10, 20), at(20, 10), at(20, 6.9)]) && due([at(10, 20), at(20, 10), at(20, 7)]));
check("right a third time: 21 days", !due([at(10, 60), at(20, 50), at(20, 40), at(20, 20.9)]) && due([at(10, 60), at(20, 50), at(20, 40), at(20, 21)]));
check("right a fourth time: learned", !due([at(10, 90), at(20, 80), at(20, 70), at(20, 60), at(20, 50)]));
check("repeats on one day count once", due([at(10, 5), at(20, 3.02), at(20, 3.01), at(20, 3)]));
check("a lucky guess comes back after 2 days", due([at(20, 2, 1)]) && !due([at(20, 1, 1)]) && !due([at(20, 30, 3)]));
check("a guess doesn't count towards learned", due([at(10, 60), at(20, 50), at(20, 40), at(20, 3, 1)]));
check("most overdue first, then question number", J(P.reviewDue({3: [at(10, 9), at(20, 3)], 1: [at(10, 9), at(20, 8)], 2: [at(10, 9), at(20, 3)]}, NOW)) === "[1,2,3]");
check("junk and no attempts are ignored", J(P.reviewDue({0: [], 1: null, 2: [null], 3: "x"}, NOW)) === "[]" && J(P.reviewDue(undefined, NOW)) === "[]");

// ---------- confidence ----------
{ const r = P.sureStats({1: [at(10, 1, 3)], 2: [at(20, 1, 3)], 3: [at(4, 1, 3)], 4: [at(20, 1, 1)], 5: [at(8, 1)], 6: [at(5, 3, 3), at(20, 1, 2)], 7: [at(16, 1, 3)]});
  check("confidence totals use the latest attempt and skip unrated ones", r[3].n === 4 && r[3].g === 50 && r[2].n === 1 && r[1].n === 1);
  check("sure but wrong: under 80%, lowest first", J(r.wrong) === "[3,1]"); }
{ const X = {crypto: {randomUUID: () => "abcdefgh-1234"}, console, localStorage: {getItem: () => null}, location: {protocol: "http:", hostname: "localhost"}}; X.window = X; vm.createContext(X);
  vm.runInContext(fs.readFileSync(new URL("../docs/questions.js", import.meta.url), "utf8"), X);
  vm.runInContext(cut('"use strict";', "const ui0") + ";globalThis.X = {normalise, mergeState, fresh};", X);
  const r = X.Q ? X.Q : vm.runInContext("Q", X), rk = r.findIndex(q => q.t !== "best3"), b3 = r.findIndex(q => q.t === "best3" && q.n <= 32);
  const st = () => { const s = X.X.fresh(); s.ts = 5; s.sets.p1.ans[rk] = {ord: [0, 1, 2, 3, 4], set: true, c: 3}; s.sets.p1.ans[b3] = {p: [1, 2, 3], c: 9}; s.att[rk] = [{g: 10, m: 20, t: 5, c: 3}, {g: 10, m: 20, t: 6, c: "3"}]; return JSON.parse(J(s)); };
  const n = X.X.normalise(st());
  check("confidence survives a reload; a bad value is dropped", n.sets.p1.ans[rk].c === 3 && !("c" in n.sets.p1.ans[b3]) && n.att[rk][0].c === 3 && !("c" in n.att[rk][1]));
  const m = X.X.mergeState(st(), X.X.fresh());
  check("and combining two copies", m.sets.p1.ans[rk].c === 3 && m.att[rk][0].c === 3);

  // ---------- the order explanations are read in ----------
  vm.runInContext(cut("const isRank = q => q.t", "const localNum") + cut("function explainOrder(q, a){", "// Above each explanation") + ";globalThis.E = {explainOrder, L};", vm.createContext(Object.assign(X.Y = {}, {L: vm.runInContext("typeof L === 'undefined' ? 'ABCDEFGH' : L", X)})));
  const E = X.Y.E, all = r.every(q => { const o = E.explainOrder(q, null); return o.length === q.o.length && new Set(o).size === o.length; });
  check("every option of every question is explained exactly once", all);
  check("a ranking is explained in the key's order", E.explainOrder(r[rk], null).map(i => "ABCDE"[i]).join("") === r[rk].k);
  const wrong = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => !r[b3].k.includes("ABCDEFGH"[i])), o = E.explainOrder(r[b3], {p: [wrong[4]]});
  check("best-three: the key's three, then your wrong pick", o.slice(0, 3).every(i => r[b3].k.includes("ABCDEFGH"[i])) && o[3] === wrong[4]); }

// ---------- Up next ----------
{ const N = vm.runInNewContext("const ROLL = 5;" + cut("function goalText(left, g){", "// Accuracy per theme") + cut("function nextStep(f){", "function homeStep(){") + ";nextStep");
  const f = x => N({answered: 40, first: 0, due: 0, mistakes: 0, left: null, g: null, met: false, done: 0, mocksToday: 0, mock: 0, mockName: "", paper: "", ...x}), g = {mock: false, mistakes: 10, fresh: 5};
  check("a new visitor starts with the first question", f({answered: 0, due: 3, first: 0}).act === "carry-on" && f({answered: 0}).qi === 0);
  check("exam day: no practice offered", f({left: 0, g, due: 5}).go === "");
  check("reviews due come first", f({due: 2, mistakes: 30, left: 9, g}).kind === "review" && /^2 questions due/.test(f({due: 2}).t) && /^1 question due/.test(f({due: 1}).t));
  check("then today's target, without repeating the countdown", f({left: 9, g, mistakes: 30}).kind === "mistakes" && f({left: 9, g, mistakes: 30}).t === "10 mistakes + 5 new questions today.");
  check("a mock day starts the mock until one is done", f({left: 9, g: {...g, mock: true}, mock: 6, mockName: "Mock 1", mistakes: 9}).kind === "mock" && f({left: 9, g: {...g, mock: true}, mock: 6, mocksToday: 1, mistakes: 9}).kind === "mistakes");
  check("target met", f({left: 9, g, met: true, mistakes: 30}).kind === "quick");
  check("no date: mistakes, then the unfinished paper, then a mock, then a quick quiz", f({mistakes: 5, paper: "Paper 1"}).kind === "mistakes" && f({mistakes: 4, paper: "Paper 1", paperNext: 9}).qi === 9 && f({mock: 6, mockName: "Mock 1"}).kind === "mock" && f({}).kind === "quick");
  check("every step has a title, and a button unless it is exam day", [f({answered: 0}), f({due: 1}), f({left: 1, g: {mistakes: 0, fresh: 0}, met: true}), f({left: 5, g: {mistakes: 0, fresh: 0}, met: true}), f({})].every(x => x.t && x.go)); }

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
