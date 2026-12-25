// Text of three of the static, crawlable pages (used by tools/build.js): test format and scoring, key dates, sample questions.
// The facts come from the official NHS England applicant guide. When a new intake is announced, update DATES and CHECKED.
const NHS = "https://dental.hee.nhs.uk/dental-trainee-recruitment/dental-foundation-training/applicant-guide/";
const CHECKED = "25 December 2026";
const SOURCE = {sjt: NHS + "situational-judgement-test", dates: NHS + "recruitment-timeline", offers: NHS + "ranking-offers-and-post-offers"};
const link = (u, t) => `<a href="${u}">${t}</a>`;

const FORMAT = `<p class="lead">The Dental Foundation Training (DFT) situational judgement test has 56 questions in 105 minutes. For the September 2027 intake, your score on it was the whole of your national ranking.</p>
<h2>The test at a glance</h2>
<table><tbody>
<tr><th scope="row">Questions</th><td>56. Of these, 50 count towards your score and 6 are pilot questions. You aren’t told which are which.</td></tr>
<tr><th scope="row">Time</th><td>105 minutes, or about 1 minute 52 seconds a question. An optional 15-minute tutorial comes first and a 15-minute survey comes after.</td></tr>
<tr><th scope="row">Question types</th><td>Ranking (put five options in order) and multiple choice (choose three options).</td></tr>
<tr><th scope="row">Where</th><td>On a computer at a Pearson Professional Assessments test centre. You book your own time and place.</td></tr>
<tr><th scope="row">Negative marking</th><td>None, but an unanswered question scores 0.</td></tr>
<tr><th scope="row">What it covers</th><td>Professional integrity, coping with pressure, empathy and communication, and working in a team. It isn’t a test of clinical knowledge.</td></tr>
</tbody></table>
<p>The official guide doesn’t say how many questions are of each type. Our mock exams use 37 ranking questions and 19 choose-three questions.</p>
<h2>How ranking questions are scored</h2>
<p>Each question is worth up to 20 marks: 4 for each of the five options. An option in exactly the right place scores 4, and you lose one mark for every place it is out.</p>
<table><thead><tr><th>How far out the option is</th><th>Marks</th></tr></thead><tbody><tr><td>Right place</td><td>4</td></tr><tr><td>One place out</td><td>3</td></tr><tr><td>Two places out</td><td>2</td></tr><tr><td>Three places out</td><td>1</td></tr><tr><td>Four places out</td><td>0</td></tr></tbody></table>
<p><b>Example:</b> the correct order is C A B D E and you answer A C B D E. A and C are each one place out, so they score 3 each. The other three score 4 each, giving 18 out of 20.</p>
<p>Two things follow from this. Never leave a ranking question blank, because even a completely reversed order scores 8. And get the best and worst options right first: if both are correct, you score at least 16.</p>
<h2>How choose-three questions are scored</h2>
<p>You get 4 marks for each correct option, up to 12. If you select more than three options, you score 0 for the question.</p>
<h2>What happens if scores are tied</h2>
<p>The 6 pilot questions don’t count towards your score, but they are used to separate people with the same score. If that doesn’t settle it, scores in the four areas are compared. So treat every question as if it counts.</p>
<h2>Official practice material</h2>
<p>The ${link(SOURCE.sjt, "NHS England applicant guide")} links to a short sample test and to full practice papers from 2021 and 2016. Do those as well as the questions here: they are the only ones with official answers.</p>
<p class="src">Sources: NHS England applicant guide, ${link(SOURCE.sjt, "SJT page")} and ${link(SOURCE.offers, "ranking and offers page")}, checked ${CHECKED}. Details can change each year, so always check the official guide. The marks for options two or more places out follow the pattern the guide describes.</p>`;

const DATES = [
  ["Applications opened", "23 July 2026, 10am"],
  ["Applications closed", "26 August 2026, 10am"],
  ["SJT window", "4 to 12 November 2026"],
  ["Preferencing opens", "7 April 2027 (subject to change)"],
  ["Preferencing closes", "6 May 2027, 10am (subject to change)"],
  ["First offers, with your SJT score and rank", "18 May 2027 (subject to change)"],
  ["Deadline for dental school results", "2 June 2027, 12pm"],
  ["Upgrade deadline", "3 June 2027 (official pages give both 2pm and 4pm, so check Oriel)"],
  ["Posts start", "1 September 2027"]
];
const KEYDATES = `<p class="lead">Dates for Dental Foundation Training (DFT) recruitment in England, Wales and Northern Ireland, including the situational judgement test (SJT).</p>
<h2>Starting in September 2028</h2>
<p>These dates haven’t been published yet. For the last intake, applications opened in late July and closed in late August, and the SJT was in early November. The next round may differ, so check the ${link(SOURCE.dates, "official timeline")} from early summer 2027.</p>
<h2>Starting in September 2027</h2>
<table><tbody>${DATES.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>
<h2>When do you get your SJT score?</h2>
<p>You receive your total SJT score and rank on the day first offers are released, not straight after the test.</p>
<h2>When to start practising</h2>
<p>You don’t need to revise clinical facts. Practice helps most with timing and with learning how answers are ordered. One simple plan:</p>
<ol><li><b>Summer:</b> read the <a href="pattern-guide">pattern guide</a> and try the <a href="sample-questions">sample questions</a>.</li><li><b>September:</b> work through the practice papers and look back at your mistakes.</li><li><b>October:</b> sit full timed mock exams, and do the official practice papers.</li></ol>
<p class="src">Sources: NHS England ${link(SOURCE.dates, "recruitment timeline")} and ${link(SOURCE.offers, "ranking and offers page")}, checked ${CHECKED}. Scotland recruits separately.</p>`;

// Six Paper 1 questions (by number) covering all three formats, chosen because visitors' answers agree with the key.
const SAMPLE = [7, 5, 17, 6, 22, 21];
function samples(Q, esc){
  const L = "ABCDEFGH", ask = {rank: "Rank these actions from most to least appropriate.", consider: "Rank these considerations from most to least important.", best3: "Choose the three most appropriate actions."};
  const one = (q, i) => {
    const best3 = q.t === "best3", key = [...q.k], rest = best3 ? [...L].filter(x => !key.includes(x)) : [], why = x => `<li><b>${x}.</b> ${esc(q.o[L.indexOf(x)][0])}<br><span class="why">${esc(q.o[L.indexOf(x)][1])}</span></li>`;
    return `<section class="sec"><h2>${i + 1}. ${esc(q.a)}</h2><p>${esc(q.s)}</p><p><b>${ask[q.t]}</b></p><ul class="opts">${q.o.map((o, j) => `<li><b>${L[j]}.</b> ${esc(o[0])}</li>`).join("")}</ul>
<details><summary>Show the answer and reasons</summary><p><b>${best3 ? "Best three: " + key.join(", ") : "Order, best first: " + key.join(", ")}</b></p><ul class="opts">${key.map(why).join("")}</ul>${best3 ? `<h3>Why not the others</h3><ul class="opts">${rest.map(why).join("")}</ul>` : ""}<p><b>Takeaway:</b> ${esc(q.tk)}</p></details></section>`;
  };
  return `<p class="lead">Six free practice questions for the Dental Foundation Training (DFT) situational judgement test, with answers and reasons. Try each one before you open the answer.</p>
<p>In every question you are a foundation dentist (FD) in a training practice. ES means educational supervisor and TPD means training programme director. “Std” numbers refer to the General Dental Council’s Standards for the Dental Team.</p>
${SAMPLE.map((n, i) => one(Q[n - 1], i)).join("\n")}
<p>These six come from Paper 1, so you’ll meet them again in the app, where your answers are marked for you. See <a href="format-and-scoring">how the scoring works</a>.</p>`;
}
module.exports = {FORMAT, KEYDATES, samples};
