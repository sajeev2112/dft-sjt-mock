// Run after editing docs/questions.js:  node tools/build.js
// Validates every question and key, syncs the question-type list into the Worker,
// and stamps the service worker with a content hash so offline caches refresh.
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

const ctx = {};
vm.runInNewContext(read("docs/questions.js") + ";this.Q=Q;this.THEMES=THEMES;this.DOMAINS=DOMAINS;", ctx);
const {Q, THEMES, DOMAINS} = ctx;
const errors = [];
Q.forEach((q, i) => {
  const id = `Q${i + 1}`;
  if (!["rank", "consider", "best3"].includes(q.t)) errors.push(`${id}: bad type`);
  if (!DOMAINS[q.d]) errors.push(`${id}: bad domain`);
  if (!THEMES[q.g]) errors.push(`${id}: bad theme`);
  const n = q.t === "best3" ? 8 : 5;
  if (!Array.isArray(q.o) || q.o.length !== n) errors.push(`${id}: needs ${n} options`);
  else q.o.forEach((o, j) => { if (!o[0] || !o[1]) errors.push(`${id}: option ${j + 1} missing text or justification`); });
  if (q.t === "best3") { if (!/^[A-H]{3}$/.test(q.k) || new Set(q.k).size !== 3) errors.push(`${id}: bad best-three key ${q.k}`); }
  else if (q.k.split("").sort().join("") !== "ABCDE") errors.push(`${id}: bad ranking key ${q.k}`);
  if (!q.s || !q.tk || !q.a) errors.push(`${id}: missing scenario, takeaway or archetype`);
});
// Action-type tag for every option (tools/tags.json, written once by a tagging pass), used by the Study plan to spot habits such as
// "ranks passing it to a senior too high". Each question's signature must still match its option texts, so editing an option
// forces a re-tag instead of silently misaligning the letters.
const TAG_LABELS = {a:"talking to the person directly", b:"passing it to a senior or manager", c:"reporting formally or to an outside body",
  d:"supporting or reassuring someone", e:"gathering facts first", f:"acting on the clinical or safety risk straight away", g:"documenting",
  h:"asking for advice or guidance", i:"delaying or waiting", j:"avoiding the issue or protecting yourself", k:"asking someone else to deal with it",
  l:"fixing the system or reflecting", m:"dealing with it publicly or in a group", n:"bending the rules or going along with it"};
const sigOf = q => crypto.createHash("sha1").update(q.o.map(o => o[0]).join("\u0001")).digest("hex").slice(0, 8);
let tagData = {tags: [], sig: []};
try { tagData = JSON.parse(read("tools/tags.json")); } catch (e) { errors.push("tools/tags.json is missing or unreadable"); }
if (tagData.tags.length !== Q.length) errors.push(`tools/tags.json has ${tagData.tags.length} entries for ${Q.length} questions`);
else Q.forEach((q, i) => {
  const t = tagData.tags[i];
  if (typeof t !== "string" || t.length !== q.o.length || [...t].some(c => !TAG_LABELS[c])) errors.push(`Q${i + 1}: bad option tags "${t}"`);
  else if (tagData.sig[i] !== sigOf(q)) errors.push(`Q${i + 1}: options changed since they were tagged; re-tag it in tools/tags.json (new signature ${sigOf(q)})`);
});
// mockOnly:start (tools/test-newmock.mjs runs this function on its own)
// Mock-only questions (mk: 1 = Mock 1, mk: 2 = Mock 2, mk: 3 = Mock 3) make up the brand-new mocks and nothing else. Each mock's block must be
// exactly 56 (37 ranking-type and 19 best-three, like the live test), one unbroken block after a whole number of practice
// papers (the papers are counted over the practice questions only), with Mock 1's block (Q289-344) before Mock 2's (Q377-432) before Mock 3's (Q433-488).
// Practice papers (Paper 10 on) are appended between and after the blocks, so no question number ever changes.
function checkMockOnly(Q){
  const out = [];
  Q.forEach((q, i) => { if ("mk" in q && q.mk !== 1 && q.mk !== 2 && q.mk !== 3) out.push(`Q${i + 1}: mk must be 1, 2 or 3 (mock-only, Mock 1, 2 or 3) or left out, not ${JSON.stringify(q.mk)}`); });
  let total = 0, prevEnd = -1;
  for (const m of [1, 2, 3]) {
    const mk = Q.map((q, i) => i).filter(i => Q[i].mk === m); total += mk.length;
    if (!mk.length) { if (Q.some(q => q.mk > m)) out.push(`Mock ${Q.find(q => q.mk > m).mk}'s questions (mk: ${Q.find(q => q.mk > m).mk}) need Mock ${m}'s (mk: ${m}) first`); continue; }
    const rank = mk.filter(i => Q[i].t !== "best3").length, best = mk.length - rank;
    if (mk.length !== 56 || rank !== 37 || best !== 19) out.push(`Mock ${m}'s mock-only questions (mk: ${m}): found ${mk.length} (${rank} ranking-type, ${best} best-three); each brand-new mock needs exactly 56: 37 ranking-type (rank or consider) and 19 best-three`);
    const firstMk = mk[0], lastMk = mk[mk.length - 1], practiceBefore = Q.slice(0, firstMk).filter(q => !q.mk).length;
    if (lastMk - firstMk + 1 !== mk.length) out.push(`Mock ${m}'s questions must be one unbroken block: Q${firstMk + 1} to Q${lastMk + 1} also holds other questions`);
    if (practiceBefore % 32) out.push(`Mock ${m}'s questions must start after a whole practice paper: ${practiceBefore} practice questions come before Q${firstMk + 1}`);
    if (firstMk < prevEnd) out.push(`Mock ${m}'s questions must come after Mock ${m - 1}'s`);
    prevEnd = lastMk;
  }
  if (total && total % 56) out.push(`Mock-only questions: found ${total}; expected a multiple of 56 (56 per brand-new mock)`);
  return out;
}
// mockOnly:end
errors.push(...checkMockOnly(Q));
// Each paper tab in docs/app.js (PAPERS: id, from, to) must hold exactly the 32 questions of that paper, and every practice
// question must be in one: Paper 10 starts at Q345, after the mock-only block, so its range is not next to Paper 9's.
// A paper marked hold:true is checked the same way but kept off the site, so the published totals leave it out (HELD).
const HELD = new Set();
{
  const P = {}; for (const m of read("docs/app.js").matchAll(/^\s*p(\d+):\{name:"[^"]*", from:(\d+), to:(\d+)(, hold:true)?/gm)) { P[m[1]] = [+m[2], +m[3]]; if (m[4]) HELD.add(+m[1]); }
  const covered = new Set();
  Object.entries(P).forEach(([n, [from, to]]) => { if (to - from !== 32) errors.push(`PAPERS p${n}: needs 32 questions, has ${to - from}`);
    for (let i = from; i < to; i++) { covered.add(i); if (Q[i] && Q[i].p !== +n) errors.push(`PAPERS p${n} covers Q${i + 1}, which is ${Q[i].mk ? "mock-only" : "in Paper " + Q[i].p}`); } });
  Q.forEach((q, i) => { if (!q.mk && !covered.has(i)) errors.push(`Q${i + 1} (Paper ${q.p}) is in no paper tab: add it to PAPERS in docs/app.js`); });
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }

// Difficulty audit (warnings only): the answer shouldn’t be guessable from length or giveaway wording.
const GIVEAWAY = /\b(lie|lying|pretend|ignore|shout|tell (?:her|him|them) off|refuse to discuss|in front of (?:the )?(?:patient|patients|everyone)|threaten|humiliat|make fun|say nothing)\b/i;
const warnings = [];
Q.forEach((q, i) => {
  const len = j => q.o[j][0].length, keyed = q.t === "best3" ? q.k.split("").map(c => "ABCDEFGH".indexOf(c)) : [q.k[0], q.k[1]].map(c => "ABCDE".indexOf(c));
  const rest = q.o.map((_, j) => j).filter(j => !keyed.includes(j));
  const avg = a => a.reduce((s, j) => s + len(j), 0) / a.length;
  const ratio = avg(keyed) / avg(rest);
  if (ratio > 1.3) warnings.push(`Q${i + 1}: keyed options are ${Math.round((ratio - 1) * 100)}% longer than the rest`);
  q.o.forEach(([t], j) => { if (GIVEAWAY.test(t)) warnings.push(`Q${i + 1} option ${"ABCDEFGH"[j]}: giveaway wording “${t.match(GIVEAWAY)[0]}”`); });
});
if (warnings.length) console.warn(`${warnings.length} difficulty warning(s):\n  ` + warnings.join("\n  "));
// Stem-support check (warnings only): options that rely on something the scenario never mentions (see tools/stem-support.js).
// Fix the stem, or after review add the question to tools/stem-support-allow.json.
{
  const {stemSupport, describe} = require("./stem-support.js");
  let allow = {};
  try { allow = JSON.parse(read("tools/stem-support-allow.json")); } catch (e) { console.warn("tools/stem-support-allow.json is missing or unreadable; checking without it"); }
  const found = stemSupport(Q, allow);
  if (found.length) console.warn(`${found.length} stem-support warning(s) (fix the stem or review and add to tools/stem-support-allow.json):\n  ` + found.map(describe).join("\n  "));
}

// Questions as the site displays them (options shuffled, keys in displayed letters), for "Explain my mistake".
const bank = Q.map(q => ({t: q.t, s: q.s.replace(/<[^>]+>/g, ""), o: q.o.map(o => [o[0], o[1]]), k: q.k, tk: q.tk}));
fs.writeFileSync(path.join(root, "src/explain-bank.js"), "// Generated by tools/build.js from docs/questions.js. Do not edit.\nexport default " + JSON.stringify(bank) + ";\n");


// Generated tag data: docs/tags.js for the browser, src/study-data.js for the Worker (which validates what the browser sends).
fs.writeFileSync(path.join(root, "docs/tags.js"), "// Generated by tools/build.js from tools/tags.json. Do not edit.\n// OPT_TAGS[i] has one action-type code per displayed option of question i+1.\nconst TAG_LABELS = " + JSON.stringify(TAG_LABELS) + ";\nconst OPT_TAGS = " + JSON.stringify(tagData.tags) + ";\n");
// Playbook text for the AI (so it can say what to read) and the code that picks which sections to point at.
const gctx = {}; vm.runInNewContext(read("docs/guide.js") + ";this.GUIDE=GUIDE;this.PLAYBOOKS=PLAYBOOKS;", gctx);
const plain = h => h.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
const GENERAL = ["priorities", "ladder", "traits", "traps", "technique", "checklist"];
const SECTIONS = {};
gctx.GUIDE.filter(g => GENERAL.includes(g.id)).forEach(g => { SECTIONS[g.id] = {title: g.title, text: plain(g.html).slice(0, 1100)}; });
Object.keys(THEMES).forEach(t => { const p = gctx.PLAYBOOKS[t]; if (!p) errors.push("no playbook for theme " + t);
  else SECTIONS[t] = {title: THEMES[t] + " playbook", text: "Usually ranks high: " + p.high.join("; ") + ". Usually ranks low: " + p.low.join("; ") + ". Nuance: " + p.note}; });
// Which general guide section explains each kind of action (see TAG_LABELS)
const TAG_READ = {a: "ladder", b: "ladder", c: "ladder", d: "traits", e: "priorities", f: "priorities", g: "traits", h: "ladder", i: "priorities", j: "traps", k: "ladder", l: "traits", m: "traps", n: "traps"};
Object.values(TAG_READ).forEach(id => { if (!SECTIONS[id]) errors.push("guide section missing: " + id); });
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }

// ---- Static, crawlable pages (no JavaScript needed): topic list, pattern guide, playbooks, plus sitemap.xml and llms.txt.
// The teaching material, plus six sample questions from Paper 1 (tools/pages.js). No other question text, options or keys.
{
  const BASE = "https://dentalsjt.me/", slug = f => f.replace(/\.html$/, ""), today = new Date().toISOString().slice(0, 10);
  const esc = t => String(t).replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const PQ = Q.filter(q => !q.mk && !HELD.has(q.p)); // the practice bank: the published pages count practice questions only (the brand-new mocks' are not in any paper; a held paper is left out)
  const countBy = f => { const c = {}; PQ.forEach(q => { c[f(q)] = (c[f(q)] || 0) + 1; }); return c; };
  const byTheme = countBy(q => q.g), byDomain = countBy(q => q.d), byType = countBy(q => q.t);
  const PAGES = [
    {file: "topics.html", nav: "Topics", title: "Topics covered", desc: `The 12 themes and 4 skill areas covered by the ${PQ.length} practice questions for the Dental Foundation Training situational judgement test (SJT).`},
    {file: "pattern-guide.html", nav: "Pattern guide", title: "Pattern guide: how DFT SJT answers are keyed", desc: "How the Dental Foundation Training SJT works and the patterns behind its answers: the priority order, the escalation ladder, what top and bottom options look like, traps and technique."},
    {file: "playbooks.html", nav: "Playbooks", title: "Theme playbooks", desc: "For each of the 12 DFT SJT themes: what usually ranks high, what usually ranks low, and the nuance that changes the order."},
    {file: "format-and-scoring.html", nav: "Format and scoring", title: "DFT SJT format and scoring", desc: "How the Dental Foundation Training SJT works: 56 questions in 105 minutes, how ranking and choose-three questions are marked, pilot questions and ties."},
    {file: "key-dates.html", nav: "Key dates", title: "DFT SJT key dates", desc: "Dental Foundation Training recruitment dates: applications, the SJT window, preferencing, offers and when you get your SJT score."},
    {file: "sample-questions.html", nav: "Sample questions", title: "Free DFT SJT sample questions with answers", desc: "Six free practice questions for the Dental Foundation Training SJT, covering ranking and choose-three formats, each with the answer and a reason for every option."}
  ];
  const css = `:root{--bg:#f6f8f7;--card:#fff;--ink:#14201e;--ink2:#41534f;--line:#d6dfdc;--accent:#0e6a62}@media(prefers-color-scheme:dark){:root{--bg:#0e1413;--card:#151d1c;--ink:#e8efed;--ink2:#a7b8b4;--line:#27332f;--accent:#6fcfc0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Georgia,"Times New Roman",serif}main,header,footer{max-width:820px;margin:0 auto;padding:0 20px}header{padding-top:28px}
nav{display:flex;flex-wrap:wrap;gap:6px 18px;font:15px/1.4 system-ui,sans-serif;margin:10px 0 0}nav a{color:var(--accent);text-decoration:none}nav a[aria-current]{font-weight:700;text-decoration:underline}
h1{font-size:2rem;line-height:1.2;margin:.6em 0 .3em}h2{font-size:1.35rem;margin:1.8em 0 .4em}h3,h4{margin:1.2em 0 .3em}.eyebrow{font:600 12px/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2)}
.lead{font-size:1.1rem;color:var(--ink2)}a{color:var(--accent)}table{border-collapse:collapse;width:100%;font:15px/1.5 system-ui,sans-serif;margin:1em 0}th,td{border-bottom:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}th{color:var(--ink2);font-weight:600}tbody th[scope=row]{width:28%;color:var(--ink)}
.cta{display:inline-block;margin:1.4em 0;padding:11px 18px;background:var(--accent);color:#fff;border-radius:10px;font:600 16px/1 system-ui,sans-serif;text-decoration:none}@media(prefers-color-scheme:dark){.cta{color:#0e1413}}
.ladder{list-style:none;padding:0}.ladder li{display:flex;gap:12px;margin:.5em 0}.ladder li>span{flex:0 0 auto;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font:600 13px system-ui,sans-serif}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:0 28px}@media(max-width:620px){.cols{grid-template-columns:1fr}}.gcols{display:grid;grid-template-columns:1fr 1fr;gap:0 28px}@media(max-width:620px){.gcols{grid-template-columns:1fr}}
.opts{list-style:none;padding:0}.opts li{margin:.55em 0}.why,.src{color:var(--ink2);font-size:.92em}summary{cursor:pointer;color:var(--accent);font:600 16px/1.5 system-ui,sans-serif;padding:8px 0}
footer{padding:28px 20px 48px;color:var(--ink2);font:14px/1.5 system-ui,sans-serif}.sec{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 22px 18px;margin:18px 0}`;
  const shell = (pg, body) => {
    const url = BASE + slug(pg.file), ld = {"@context": "https://schema.org", "@type": "WebPage", name: pg.title + " | DFT SJT Mock Question Bank", description: pg.desc, url, isPartOf: {"@type": "WebSite", name: "DFT SJT Mock Question Bank", url: BASE}, inLanguage: "en-GB"};
    return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pg.title)} | DFT SJT Mock Question Bank</title>
<meta name="description" content="${esc(pg.desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="DFT SJT Mock Question Bank">
<meta property="og:title" content="${esc(pg.title)}">
<meta property="og:description" content="${esc(pg.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}og-image.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${css}</style>
</head>
<body>
<header>
<p class="eyebrow">Unofficial practice · Dental Foundation Training SJT</p>
<nav aria-label="Pages"><a href="./">Practice questions</a>${PAGES.map(p => `<a href="${slug(p.file)}"${p.file === pg.file ? ' aria-current="page"' : ""}>${p.nav}</a>`).join("")}</nav>
</header>
<main>
<h1>${esc(pg.title)}</h1>
${body}
<p><a class="cta" href="./">Practise the questions in the app</a></p>
</main>
<footer>Unofficial practice material, not affiliated with NHS England, COPDEND, HEIW or NIMDTA. The practice questions are original, and the keys are reasoned judgements, not official answers. <a href="https://github.com/sajeev2112/dft-sjt-mock">Source on GitHub</a>.</footer>
</body>
</html>
`;
  };
  // 1) topics
  const domainText = {}; { const f = gctx.GUIDE.find(g => g.id === "format"); if (f) for (const m of f.html.matchAll(/<li><b>([^<]+?):?<\/b>:?\s*([^<]+)<\/li>/g)) domainText[m[1].replace(/:$/, "").toLowerCase()] = m[2].replace(/^:\s*/, "").trim(); }
  const dTxt = d => { const n = DOMAINS[d].toLowerCase(); const k = Object.keys(domainText).find(x => x.includes(n.split(" ")[0]) || n.includes(x.split(" ")[0])); const v = k ? domainText[k] : ""; return v.charAt(0).toUpperCase() + v.slice(1); };
  const topics = `<p class="lead">The practice questions cover ${Object.keys(THEMES).length} themes, each marked against four skill areas. Every theme has a playbook describing what usually ranks high and low.</p>
<h2>Four skill areas</h2>
<table><thead><tr><th>Area</th><th>What it tests</th><th>Questions</th></tr></thead><tbody>${Object.keys(DOMAINS).map(d => `<tr><td>${esc(DOMAINS[d])}</td><td>${esc(dTxt(d))}</td><td>${byDomain[d] || 0}</td></tr>`).join("")}</tbody></table>
<h2>Twelve themes</h2>
<table><thead><tr><th>Theme</th><th>Questions</th><th>Playbook</th></tr></thead><tbody>${Object.keys(THEMES).map(t => `<tr><td>${esc(THEMES[t])}</td><td>${byTheme[t] || 0}</td><td><a href="playbooks#theme-${t}">Read the playbook</a></td></tr>`).join("")}</tbody></table>
<h2>Question formats</h2>
<table><thead><tr><th>Format</th><th>What you do</th><th>Questions</th></tr></thead><tbody>
<tr><td>Ranking: actions</td><td>Rank five actions from most to least appropriate.</td><td>${byType.rank || 0}</td></tr>
<tr><td>Ranking: considerations</td><td>Rank five considerations from most to least important.</td><td>${byType.consider || 0}</td></tr>
<tr><td>Best three of eight</td><td>Choose the three most appropriate of eight actions.</td><td>${byType.best3 || 0}</td></tr></tbody></table>
<p>See the <a href="pattern-guide">pattern guide</a> for how answers are keyed and the <a href="playbooks">playbooks</a> for each theme.</p>`;
  fs.writeFileSync(path.join(root, "docs/topics.html"), shell(PAGES[0], topics));
  // 2) pattern guide: the same sections the app shows
  const guide = gctx.GUIDE.map(g => `<section class="sec" id="${g.id}"><h2>${esc(g.title)}</h2>${g.html}</section>`).join("\n");
  fs.writeFileSync(path.join(root, "docs/pattern-guide.html"), shell(PAGES[1], `<p class="lead">How the test works, and the patterns that decide where an option sits in the key. The same material is in the app under Guide.</p>\n${guide}`));
  // 3) playbooks
  const play = Object.keys(THEMES).map(t => { const p = gctx.PLAYBOOKS[t]; return `<section class="sec" id="theme-${t}"><h2>${esc(THEMES[t])}</h2><p>${byTheme[t] || 0} practice questions.</p><div class="cols"><div><h3>Usually ranks high</h3><ul>${p.high.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><h3>Usually ranks low</h3><ul>${p.low.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div><p><b>Nuance:</b> ${esc(p.note)}</p></section>`; }).join("\n");
  fs.writeFileSync(path.join(root, "docs/playbooks.html"), shell(PAGES[2], `<p class="lead">For each theme: what the keys usually reward, what they usually mark down, and the nuance that changes the order. They describe patterns, not a script: each question's own facts decide.</p>\n${play}`));
  // 4) format and scoring, key dates, sample questions
  const extra = require("./pages.js");
  fs.writeFileSync(path.join(root, "docs/format-and-scoring.html"), shell(PAGES[3], extra.FORMAT));
  fs.writeFileSync(path.join(root, "docs/key-dates.html"), shell(PAGES[4], extra.KEYDATES));
  fs.writeFileSync(path.join(root, "docs/sample-questions.html"), shell(PAGES[5], extra.samples(Q, esc)));
  // sitemap and llms.txt
  const urls = ["", ...PAGES.map(p => slug(p.file))];
  fs.writeFileSync(path.join(root, "docs/sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${BASE}${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  fs.writeFileSync(path.join(root, "docs/llms.txt"), `# DFT SJT Mock Question Bank

> Free, unofficial practice for the Dental Foundation Training (DFT) situational judgement test: ${PQ.length} original questions with drag-to-rank answers, a timed 56-question mock, near-miss scoring and a pattern guide. The app itself runs in the browser and needs JavaScript; the teaching material is also published as plain pages.

## Read these
- [Topics covered](${BASE}topics): the 12 themes, 4 skill areas and 3 question formats.
- [Pattern guide](${BASE}pattern-guide): how the test works and how answers are keyed (priority order, escalation ladder, traps, technique).
- [Theme playbooks](${BASE}playbooks): what usually ranks high and low in each theme.
- [Format and scoring](${BASE}format-and-scoring): length, question types, marking, pilot questions and ties.
- [Key dates](${BASE}key-dates): applications, the SJT window, offers and scores.
- [Sample questions](${BASE}sample-questions): six questions with answers and reasons.

## Notes
- Unofficial and not affiliated with NHS England, COPDEND, HEIW or NIMDTA. The keys are reasoned judgements, not official answers.
- The practice app: ${BASE}
- Source code: https://github.com/sajeev2112/dft-sjt-mock
`);
}
fs.writeFileSync(path.join(root, "src/study-data.js"), "// Generated by tools/build.js. Do not edit.\nexport const THEMES = " + JSON.stringify(THEMES) + ";\nexport const DOMAINS = " + JSON.stringify(DOMAINS) + ";\nexport const TAGS = " + JSON.stringify(TAG_LABELS) + ";\nexport const QA = " + JSON.stringify(Q.map(q => q.a)) + ";\nexport const QN = " + Q.filter(q => !q.mk && !HELD.has(q.p)).length + "; // practice questions on the site (a held paper is left out)\nexport const QM = " + Q.filter(q => q.mk).length + "; // the brand-new mocks' questions\nexport const QG = " + JSON.stringify(Q.map(q => q.g).join("")) + ";\nexport const SECTIONS = " + JSON.stringify(SECTIONS) + ";\nexport const TAG_READ = " + JSON.stringify(TAG_READ) + ";\nexport const OPT_TAGS = " + JSON.stringify(tagData.tags) + ";\n");

const types = Q.map(q => q.t === "best3" ? "b" : "r").join("");
const worker = read("src/worker.js").replace(/\/\/ TYPES:start[\s\S]*?\/\/ TYPES:end/, `// TYPES:start\nconst QTYPES = "${types}";\n// TYPES:end`);
fs.writeFileSync(path.join(root, "src/worker.js"), worker);

const files = ["index.html", "styles.css", "design.css", "questions.js", "guide.js", "app.js", "design.js", "phrases.js", "standards.js", "explain.js", "exam.js", "exam.css", "tags.js", "studyplan.js", "manifest.webmanifest"];
const hash = crypto.createHash("sha256"); files.forEach(f => hash.update(read("docs/" + f).replace(/const BUILD = "[^"]*";/, ""))); // the page's own build stamp is not part of what is hashed
hash.update(read("docs/sw.js").replace(/const VERSION = "[^"]*";/, "")); // changes to the service worker itself also rotate the cache
const version = hash.digest("hex").slice(0, 10);
fs.writeFileSync(path.join(root, "docs/sw.js"), read("docs/sw.js").replace(/const VERSION = "[^"]*";/, `const VERSION = "${version}";`));
// Stamp the page with its own version and publish the same number for pages to compare against (see checkForUpdate in app.js).
fs.writeFileSync(path.join(root, "docs/app.js"), read("docs/app.js").replace(/const BUILD = "[^"]*";/, `const BUILD = "${version}";`));
fs.writeFileSync(path.join(root, "docs/version.json"), JSON.stringify({v: version}) + "\n");

const count = k => Q.filter(q => q.t === k).length;
console.log(`OK: ${Q.length} questions${Q.some(q => q.mk) ? ` (${Q.filter(q => q.mk).length} of them mock-only)` : ""} (${count("rank")} rank, ${count("consider")} consider, ${count("best3")} best-three). SW version ${version}.`);
