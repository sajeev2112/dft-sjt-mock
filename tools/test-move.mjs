// Tests the move to dentalsjt.me and the static pages (run: node tools/test-move.mjs).
// Pulls the real functions out of docs/app.js.
import fs from "node:fs";
import vm from "node:vm";
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const src = read("docs/app.js");
let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error("not found in app.js: " + from); return src.slice(a, b); };

// ---------- who is sent on, who is asked ----------
const {moveStep, hasWork} = vm.runInNewContext(cut("function answeredCount(", "\n") + cut("function hasWork(", "function moveFacts(") + ";({moveStep, hasWork})");
const f = o => moveStep({old: true, stay: false, online: true, app: false, work: false, moved: false, ...o});
check("the new address does nothing", f({old: false}) === "stay" && f({old: false, work: true}) === "stay");
check("nothing saved: straight to the new address", f({}) === "go");
check("saved progress: asked first", f({work: true}) === "ask");
check("already moved: straight on", f({work: true, moved: true}) === "go");
check("?stay and offline stay put", f({stay: true}) === "stay" && f({stay: true, work: true, moved: true}) === "stay" && f({online: false}) === "stay");
check("the installed app is asked, never sent", f({app: true}) === "ask" && f({app: true, work: true, moved: true}) === "ask");
const S = o => ({att: {}, mocks: [], exam: "", flags: {}, sets: {p1: {ans: {}}, custom: null}, ...o});
check("a fresh copy has no work", !hasWork(S()));
check("any answer, flag, mock or date counts as work", hasWork(S({att: {1: [{}]}})) && hasWork(S({flags: {2: 1}})) && hasWork(S({mocks: ["x"]})) && hasWork(S({exam: "2027-11-04"})) && hasWork(S({sets: {p1: {ans: {3: {}}}, custom: null}})));

// ---------- the incoming link ----------
const re = vm.runInNewContext(/const MOVE_IN = (\/.*\/)\.exec/.exec(src)[1]);
check("only a well-formed code is taken", re.test("#move=w.SJT1.aZ09-_") && re.test("#move=g.SJT0.abc") && !re.test("#move=x.SJT1.abc") && !re.test("#move=w.SJT1.<b>") && !re.test("#move=w.") && !re.test("#mocks"));

// ---------- static pages ----------
const HOME = "https://dentalsjt.me/", pages = ["topics", "pattern-guide", "playbooks", "format-and-scoring", "key-dates", "sample-questions"], map = read("docs/sitemap.xml");
for (const p of pages) {
  const h = read(`docs/${p}.html`);
  check(p + ": canonical and sitemap use the new address", h.includes(`<link rel="canonical" href="${HOME}${p}">`) && map.includes(`<loc>${HOME}${p}</loc>`));
  const links = [...h.matchAll(/href="([^":#]*)(?:#[^"]*)?"/g)].map(m => m[1]).filter(Boolean);
  check(p + ": every internal link exists", links.length > 5 && links.every(l => l === "./" || fs.existsSync(new URL("../docs/" + l + (/\.\w+$/.test(l) ? "" : ".html"), import.meta.url))));
}
check("home page canonical and robots.txt", read("docs/index.html").includes(`<link rel="canonical" href="${HOME}">`) && read("docs/robots.txt").includes(`Sitemap: ${HOME}sitemap.xml`));
const sq = read("docs/sample-questions.html");
check("six sample questions, each with an answer", (sq.match(/<details>/g) || []).length === 6 && (sq.match(/Order, best first: [A-E](, [A-E]){4}</g) || []).length === 4 && (sq.match(/Best three: [A-H](, [A-H]){2}</g) || []).length === 2);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
