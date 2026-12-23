#!/usr/bin/env node
'use strict';
// Build the "Lab discoveries" section of scientists.html from committed data:
//   data/research-solutions.json  -> verified multi-method solutions
//   data/bond-index.json          -> rules confirmed against the question bank
//   data/verified-facts.json      -> source-traced facts and removed wrong claims
// No world-first claims: methods are "original to this lab" only in the sense
// of independently verified here; classical methods keep their attribution.

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function readJson(rel, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) { return fallback; }
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function stripMd(s) { return String(s || '').replace(/\*\*/g, '').replace(/`/g, '').trim(); }

const rs = readJson('data/research-solutions.json', { solutions: [] });
const bond = readJson('data/bond-index.json', { rules: [], stats: {} });
const vf = readJson('data/verified-facts.json', { facts: [] });
const solutions = Array.isArray(rs.solutions) ? rs.solutions : [];
const methods = [];
for (const e of solutions) {
  for (const m of (e.methods || [])) {
    methods.push({
      exam: e.exam || e.section || 'exam',
      question: String(e.question || '').replace(/\s+/g, ' ').slice(0, 140),
      name: stripMd(m.name || ''),
      idea: stripMd(m.idea || ''),
      kind: m.kind || '',
      source: m.source || '',
      visual: m.visual || '',
      seconds: m.seconds || 0,
      status: e.status || '',
      at: e.generatedAt || ''
    });
  }
}
const classical = methods.filter((m) => m.source);
const visualMethods = methods.filter((m) => m.visual);
const published = solutions.filter((s) => s.status === 'published').length || solutions.length;
const rules = Array.isArray(bond.rules) ? bond.rules : [];
const facts = Array.isArray(vf.facts) ? vf.facts : [];
const wrongClaims = [];
for (const f of facts) for (const w of (f.wrongVariants || [])) wrongClaims.push({ claim: w, topic: f.id || '', source: f.source || '' });

const bySource = {};
for (const m of classical) bySource[m.source] = (bySource[m.source] || 0) + 1;

const methodRows = classical.concat(visualMethods.filter((m) => !m.source))
  .sort((a, b) => String(b.at).localeCompare(String(a.at)))
  .slice(0, 14)
  .map((m) => '<tr><td>' + esc(String(m.exam).toUpperCase()) + '</td><td><strong>' + esc(m.name) + '</strong></td><td>' + esc(m.source || (m.visual ? 'ASCII visual' : m.kind)) + '</td><td>' + esc(m.idea.slice(0, 150)) + '</td></tr>')
  .join('\n');

const ruleRows = rules.map((r) => '<tr><td>' + esc(r.family || '') + '<br><span style="color:var(--text-muted,#71717a)">' + esc(r.sub || '') + '</span></td><td><code>' + esc(r.rule || '') + '</code></td><td>' + esc(String(r.questionsMatched || r.matched || 0) + ' / ' + String(r.questionsTested || r.tested || 0)) + '</td></tr>').join('\n');

const factRows = facts.map((f) => '<tr><td>' + esc(f.claim) + '</td><td>' + esc(f.source || '') + (f.asOf ? ' <span style="color:var(--text-muted,#71717a)">(' + esc(f.asOf) + ')</span>' : '') + '</td></tr>').join('\n');

const wrongList = wrongClaims.length
  ? '<ul>' + wrongClaims.map((w) => '<li><strong>Removed:</strong> “' + esc(w.claim) + '” <span style="color:var(--text-muted,#71717a)">(' + esc(w.source) + ')</span></li>').join('') + '</ul>'
  : '<p style="color:var(--text-sec)">No removed claims recorded yet.</p>';

const html = `<!-- lab-discoveries:start -->
<section id="discoveries" aria-labelledby="discoveries-heading">
<h2 id="discoveries-heading">🔬 Lab discoveries — verified rules, classical methods and corrections</h2>
<p>“Original to this lab” means the method or rule was independently checked here — by an independent solve or against the question bank. It is <strong>not</strong> a world-first claim. Classical methods keep their tradition (Vedic, Greek, Chinese, Indian, and others); verified facts carry a source and date.</p>
<div class="lab-stats">
  <div class="lab-stat"><b>${methods.length.toLocaleString('en-IN')}</b><span>verified methods in the Research Team store</span></div>
  <div class="lab-stat"><b>${solutions.length}</b><span>real exam questions solved (${published} published)</span></div>
  <div class="lab-stat"><b>${classical.length}</b><span>classical-attributed methods</span></div>
  <div class="lab-stat"><b>${visualMethods.length}</b><span>methods with an ASCII visual</span></div>
  <div class="lab-stat"><b>${rules.length}</b><span>rules confirmed against the question bank</span></div>
  <div class="lab-stat"><b>${facts.length}</b><span>source-traced verified facts</span></div>
</div>

<h3>Classical and visual methods (latest examples)</h3>
<table class="lab-table"><thead><tr><th>Exam</th><th>Method</th><th>Tradition / kind</th><th>Why it is fast</th></tr></thead><tbody>
${methodRows || '<tr><td colspan="4">No classical or visual methods recorded yet.</td></tr>'}
</tbody></table>
<p style="font-size:.82em;color:var(--text-sec)">Classical attributions currently recorded: ${esc(Object.entries(bySource).map(([k, v]) => k + ' (' + v + ')').join(', ') || 'none yet')}. Every method is on the <a href="/research-team.html">Research Team</a> page with its full steps and independent verification status.</p>

<h3>Rules confirmed against the question bank</h3>
<table class="lab-table"><thead><tr><th>Topic</th><th>Rule</th><th>Questions matched / tested</th></tr></thead><tbody>
${ruleRows || '<tr><td colspan="3">No confirmed rules yet.</td></tr>'}
</tbody></table>
<p style="font-size:.82em;color:var(--text-sec)">Source: <code>data/bond-index.json</code> — rules are confirmed only when they reproduce answers across multiple questions in the bank; a rule with a low hit rate is listed as a negative result instead of a discovery.</p>

<h3>Verified facts (source-traced)</h3>
<table class="lab-table"><thead><tr><th>Verified statement</th><th>Source</th></tr></thead><tbody>
${factRows || '<tr><td colspan="2">No verified facts recorded yet.</td></tr>'}
</tbody></table>

<h3>Corrections — claims checked and removed</h3>
<div class="lab-note">These claims appeared in generated material and failed verification. They are listed so the same error is not repeated.</div>
${wrongList}

<p style="font-size:.82em;color:var(--text-sec)">Corrections are logged with a primary source before publication. Found an error? Use the <a href="/contact.html">contact page</a> with the source. See also the <a href="/revision.html">verified revision notes</a>.</p>
</section>
<!-- lab-discoveries:end -->`;

const file = path.join(ROOT, 'scientists.html');
let page = fs.readFileSync(file, 'utf8');
const crlf = page.includes('\r\n');
let t = page.replace(/\r\n/g, '\n');
const extraCss = `.lab-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}
.lab-stat{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px}
.lab-stat b{display:block;font-size:1.5em;color:var(--emerald,#34d399)}
.lab-stat span{font-size:.78em;color:var(--text-sec)}
.lab-table{width:100%;border-collapse:collapse;font-size:.85em;margin:12px 0}
.lab-table th,.lab-table td{border:1px solid var(--border);padding:8px 10px;text-align:left;vertical-align:top}
.lab-table th{background:rgba(255,255,255,.04)}
.lab-note{background:rgba(245,158,11,.07);border-left:3px solid #f59e0b;padding:10px 14px;border-radius:0 8px 8px 0;font-size:.85em;color:var(--text-sec);margin:12px 0}
`;
if (!t.includes('.lab-stats{')) t = t.replace('</style>', extraCss + '</style>');
const block = html.replace(/\n/g, '\n');
if (t.includes('<!-- lab-discoveries:start -->')) {
  t = t.replace(/<!-- lab-discoveries:start -->[\s\S]*?<!-- lab-discoveries:end -->\n?/, block + '\n');
} else {
  const fi = t.lastIndexOf('<footer>');
  if (fi < 0) throw new Error('footer anchor missing');
  t = t.slice(0, fi) + block + '\n\n' + t.slice(fi);
}
// keep footer wording accurate
t = t.replace(/“Original to this lab” claims appear only on the <a href="\/research-team\.html">Research Team<\/a> page\./,
  '“Original to this lab” claims appear only on the <a href="/research-team.html">Research Team</a> page and in the <a href="#discoveries">Lab discoveries</a> section above.');
if (crlf) t = t.replace(/\n/g, '\r\n');
fs.writeFileSync(file, t, 'utf8');
console.log('[discoveries] wrote scientists.html; methods=' + methods.length + ' classical=' + classical.length + ' visual=' + visualMethods.length + ' rules=' + rules.length + ' facts=' + facts.length);
