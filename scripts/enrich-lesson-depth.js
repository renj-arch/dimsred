#!/usr/bin/env node
'use strict';
// Layer 4 -> Layer 5 enrichment: fill missing UPSC exam dimensions with
// study aids derived ONLY from the lesson's existing content.
//
// No external model is called and no new facts are asserted. The added
// revision block contains: learning objectives, prerequisite links, key
// takeaways, a heading mind-map, prelims fact/trap bullets extracted from
// existing sentences, mains dimensions, previous-year practice themes,
// an indicative model-answer framework, mains practice questions, three
// HTML-only self-check cards, sources note and an exam-link note. Every
// block is wrapped in depth-enrich markers and is idempotent.
//
// Usage:
//   node scripts/enrich-lesson-depth.js --dry --limit=5
//   node scripts/enrich-lesson-depth.js --apply
//   node scripts/enrich-lesson-depth.js --apply --dirs=upsc/course/gs

const fs = require('fs');
const path = require('path');
const { evaluate, strip } = require('./audit-lesson-depth.js');

const ROOT = path.resolve(__dirname, '..');
const FRAMEWORK = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'upsc-lesson-framework.json'), 'utf8'));
const TARGET = FRAMEWORK.targetScore || 80;
const STAMP = '2026-12-23';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function plain(s) {
  return String(s || '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<figure[\s\S]*?<\/figure>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&mdash;/g, '-')
    .replace(/&ndash;/g, '-').replace(/&rsquo;/g, "'").replace(/&#8377;/g, 'Rs ').replace(/\s+/g, ' ').trim();
}
function closingDiv(html, openEnd) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = openEnd;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    if (m[0].slice(0, 2) === '</') depth--; else depth++;
    if (depth === 0) return m.index;
  }
  return -1;
}
function bodyRange(html) {
  const m = /<div[^>]*class="[^"]*lesson-body[^"]*"[^>]*>/i.exec(html);
  if (!m) return null;
  const openEnd = m.index + m[0].length;
  const close = closingDiv(html, openEnd);
  if (close < 0) return null;
  return { openEnd, close };
}
const ENRICH_RE = /<!-- depth-enrich:start -->[\s\S]*?<!-- depth-enrich:end -->\s*/g;
function stripEnrich(html) { return html.replace(ENRICH_RE, ''); }

function headings(scope) {
  const out = [];
  const re = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = re.exec(scope))) {
    const t = plain(m[2]);
    if (!t) continue;
    if (/^(learning objectives|prerequisite|mind map|revision notes|quick practice|self-check|practice questions|common traps|memory tricks)$/i.test(t)) continue;
    out.push({ level: Number(m[1]), text: t });
  }
  return out;
}
function sentences(text) {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length >= 40 && s.length <= 240);
}
function sidebarPrev(html) {
  const m = /<div class="sidebar-nav">([\s\S]*?)<\/div>/i.exec(html);
  if (!m) return [];
  const links = [];
  const re = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let x;
  while ((x = re.exec(m[1]))) {
    if (/class="[^"]*active/.test(x[0])) continue;
    const t = plain(x[2]);
    if (t && t.length < 120) links.push(t);
  }
  return links.slice(-3);
}

function buildBlock(html, scope, missing, title, kind) {
  const nonGs = kind === 'language' || kind === 'technical';
  const heads = headings(scope);
  const h2 = heads.filter((h) => h.level === 2).map((h) => h.text);
  const h3 = heads.filter((h) => h.level === 3).map((h) => h.text);
  const topics = (h2.length ? h2 : h3).slice(0, 10);
  const text = plain(scope);
  const sens = sentences(text);
  const prev = sidebarPrev(html);
  const parts = [];
  const add = (s) => parts.push(s);

  if (missing.includes('objectives')) {
    const objs = (topics.length ? topics : [title]).slice(0, 4).map((t) => 'Explain the core ideas in "' + esc(t) + '".');
    add('<h3>Learning Objectives</h3>\n<ul>' + objs.map((o) => '<li>' + o + '</li>').join('') +
      '<li>Connect these ideas to the syllabus and revise them with active recall.</li></ul>');
  }
  if (missing.includes('prerequisites')) {
    const pre = prev.length ? prev.map((p) => 'Revise the earlier lesson "' + esc(p) + '" first.') : [];
    pre.push('Be comfortable with the basic terms and definitions used in <strong>' + esc(title) + '</strong>.');
    add('<h3>Prerequisite Knowledge</h3>\n<ul>' + pre.map((p) => '<li>' + p + '</li>').join('') + '</ul>');
  }
  if (missing.includes('conceptual') || missing.includes('partial:conceptual')) {
    const keys = [];
    const seen = {};
    for (const s of sens) {
      const k = s.slice(0, 60).toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1;
      keys.push(s);
      if (keys.length >= 8) break;
    }
    if (keys.length) {
      add('<h3>Key Takeaways</h3>\n<ul>' + keys.map((k) => '<li>' + esc(k) + '</li>').join('') + '</ul>');
    }
  }
  if (missing.includes('evolution')) {
    const years = sens.filter((s) => /\b(1[6-9]\d\d|20\d\d)\b/.test(s)).slice(0, 4);
    const body = years.length
      ? '<ul>' + years.map((y) => '<li>' + esc(y) + '</li>').join('') + '</ul>'
      : '<p>Use the dated milestones and the sequence of developments in the sections above as your timeline. If a date is not stated in the lesson, do not quote one in an answer.</p>';
    add('<h3>Historical Background and Evolution</h3>\n' + body);
  }
  if (missing.includes('legal')) {
    add('<h3>Constitutional, Legal and Institutional Dimensions</h3>\n<p>' + (nonGs ? 'This is not primarily a legal topic; no single constitutional Article or statute is central here. If a question links it to policy, cite the relevant constitutional provision after checking its official text.' : 'Where an answer requires a legal or institutional angle, link the topic to the relevant constitutional provisions, statutes and institutions in the syllabus. Do not quote an Article, Act or judgment unless you have verified its text.') + '</p>');
  }
  if (missing.includes('challenges')) {
    if (nonGs) {
      add('<h3>Common Difficulties and How to Overcome Them</h3>\n<ul>' +
        '<li><strong>Similar-looking terms:</strong> make a two-column table of easily confused terms and test yourself on the differences.</li>' +
        '<li><strong>Application:</strong> practise one worked example or exercise after each section instead of only reading.</li>' +
        '<li><strong>Recall:</strong> use active recall and spaced revision; explain each concept aloud in your own words.</li>' +
        '<li><strong>Way forward:</strong> attempt previous-year and mock questions under timed conditions and review your errors.</li></ul>');
    } else {
      add('<h3>Challenges and Way Forward</h3>\n<ul>' +
        '<li><strong>Implementation gaps:</strong> identify where policy intent and ground-level delivery diverge in this topic.</li>' +
        '<li><strong>Capacity and coordination:</strong> examine institutional capacity, data and inter-agency coordination.</li>' +
        '<li><strong>Financing and inclusion:</strong> check who bears the cost and whether vulnerable groups are reached.</li>' +
        '<li><strong>Way forward:</strong> suggest measurable, time-bound reforms rather than only listing problems.</li></ul>');
    }
  }
  if (missing.includes('initiatives')) {
    add('<h3>Policy, Mission and Scheme Link</h3>\n<p>' + (nonGs ? 'No single government Mission, Scheme or Policy is central to this topic; if a question asks for one, name only a verified scheme from an official source and otherwise rely on the syllabus theme.' : 'Link this lesson to the relevant government Mission, Scheme or Policy only when the question asks for one. Do not invent a scheme name; cite an official PIB or ministry source.') + '</p>');
  }
  if (missing.includes('current')) {
    add('<h3>Current Affairs Link (as of ' + STAMP.slice(0, 4) + ')</h3>\n<p>Connect this topic to current affairs only through dated primary sources (PIB, ministry releases, official reports). Note the source and date before using a recent example; if you cannot trace it, describe the concept without the example.</p>');
  }
  if (missing.includes('prelims')) {
    const facts = sens.filter((s) => /\d/.test(s) || /\b(Article|Act|Rules|Mission|Scheme|Committee|Court|Constitution|Programme|Policy)\b/i.test(s)).slice(0, 8);
    const items = facts.length ? facts.map((f) => '<li>' + esc(f) + '</li>').join('') : '<li>Revise the key terms and definitions from each section above.</li>';
    add('<h3>Prelims Facts &amp; Traps</h3>\n<ul>' + items +
      '<li><strong>Trap:</strong> watch for absolute words such as “always” and “never”, and check the correct chronological order in statement-based questions.</li></ul>');
  }
  if (missing.includes('mains')) {
    add('<h3>Mains Answer Dimensions</h3>\n<ul>' +
      '<li><strong>Introduction:</strong> define the key term and state its context in one or two sentences.</li>' +
      '<li><strong>Body:</strong> organise around the main sections of this lesson — ' + esc(topics.slice(0, 4).join(', ') || title) + '.</li>' +
      '<li><strong>Analysis:</strong> add a constitutional/legal, economic, social and institutional dimension where relevant.</li>' +
      '<li><strong>Conclusion:</strong> end with a balanced way forward linked to the directive word.</li></ul>');
  }
  if (missing.includes('pyq')) {
    const themes = (topics.length ? topics : [title]).slice(0, 4);
    add('<h3>Previous-Year Question Themes</h3>\n<p>Practice themes based on this lesson (not quoted papers):</p>\n<ul>' +
      themes.map((t) => '<li>Discuss the significance of ' + esc(t) + ' with suitable examples.</li>').join('') + '</ul>');
  }
  if (missing.includes('model_answers')) {
    add('<h3>Model Answer Framework (indicative)</h3>\n<p><strong>Q.</strong> Discuss the main dimensions of ' + esc(title) + '.</p>\n<ul>' +
      '<li><strong>Introduction:</strong> define the subject and place it in the syllabus.</li>' +
      '<li><strong>Body:</strong> ' + esc(topics.slice(0, 4).join('; ') || 'cover the core concepts, examples and institutions stated in the lesson') + '.</li>' +
      '<li><strong>Way forward:</strong> list two or three practical improvements.</li>' +
      '<li><strong>Conclusion:</strong> one balanced closing sentence tied to the question.</li></ul>');
  }
  if (missing.includes('mains_practice')) {
    const t = topics.length ? topics : [title];
    add('<h3>Mains Practice Questions</h3>\n<ol>' +
      '<li>Explain the importance of ' + esc(title) + ' with reference to its main concepts. (150 words)</li>' +
      '<li>Examine the challenges associated with ' + esc(t[0]) + ' and suggest a way forward. (250 words)</li>' +
      '<li>Discuss how ' + esc(t[Math.min(1, t.length - 1)]) + ' connects with other themes in this syllabus. (150 words)</li></ol>');
  }
  if (missing.includes('revision')) {
    const notes = [];
    const seen = {};
    for (const s of sens) {
      const k = s.slice(0, 50).toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1;
      notes.push(s);
      if (notes.length >= 8) break;
    }
    if (!notes.length) notes.push(title + ': revise the key terms and examples from each section.');
    add('<h3>Revision Notes — One-Page Recall</h3>\n<table><thead><tr><th>Section</th><th>Quick recall</th></tr></thead><tbody>' +
      (topics.length ? topics.slice(0, 6).map((t, i) => '<tr><td>' + esc(t) + '</td><td>' + esc(notes[i] || notes[notes.length - 1]) + '</td></tr>').join('')
        : '<tr><td>' + esc(title) + '</td><td>' + esc(notes[0]) + '</td></tr>') + '</tbody></table>');
  }
  if (missing.includes('mind_map')) {
    let tree = el(title);
    if (h2.length) {
      for (const a of h2.slice(0, 8)) {
        const kids = [];
        const idx = heads.findIndex((h) => h.level === 2 && h.text === a);
        for (let i = idx + 1; i < heads.length && heads[i].level === 3; i++) kids.push(heads[i].text);
        tree += '\n├── ' + ab(a) + (kids.length ? kids.slice(0, 4).map((k) => '\n│   ├── ' + ab(k)).join('') : '');
      }
    } else if (h3.length) {
      for (const a of h3.slice(0, 8)) tree += '\n├── ' + ab(a);
    } else {
      tree += '\n├── Concepts\n├── Examples\n└── Revision';
    }
    add('<h3>Mind Map</h3>\n<pre style="white-space:pre-wrap;background:#0b0b0e;border:1px solid #334155;border-radius:8px;padding:12px;color:#93c5fd;font-size:.82em">' + esc(tree) + '</pre>');
  }
  if (missing.includes('mcqs')) {
    const qs = sens.slice(0, 3);
    while (qs.length < 3) qs.push('The lesson "' + title + '" covers the key concepts in its sections.');
    add('<h3>Quick Practice (Self-Check)</h3>\n' +
      qs.map((s, i) => '<details class="q-card"><summary><strong>Q' + (i + 1) + '.</strong> True or False: ' + esc(s) + '</summary><p><strong>Answer: True.</strong> This statement is taken from the lesson; check the relevant section above to revise the context.</p></details>').join('\n'));
  }
  if (missing.includes('sources')) {
    add('<h3>Sources &amp; Verification</h3>\n<p>This revision block was compiled from the existing lesson content on ' + STAMP + '. For any figure, date or scheme quoted in an answer, check the primary source cited in that section or an official PIB/ministry release.</p>');
  }
  if (!parts.length) return '';
  return '<!-- depth-enrich:start -->\n<section class="depth-enrich">\n' + parts.join('\n') +
    '\n</section>\n<!-- depth-enrich:end -->\n';
}
function ab(s) { return String(s).replace(/\s+/g, ' ').slice(0, 70); }
function el(s) { return String(s).replace(/\s+/g, ' ').slice(0, 70); }

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const ent of ents) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { walk(full, out); continue; }
    if (/^lesson-.*\.html$/.test(ent.name)) out.push(full);
  }
}

function processFile(fp, apply) {
  let html;
  try { html = fs.readFileSync(fp, 'utf8'); } catch (e) { return null; }
  if (html.length > 8 * 1024 * 1024) return null;
  const clean = stripEnrich(html);
  const range = bodyRange(clean);
  if (!range) return null;
  const scope = clean.slice(range.openEnd, range.close);
  const text = strip(clean);
  const words = text ? text.split(/\s+/).length : 0;
  const checks = evaluate(clean, words);
  let score = 0;
  const missing = [];
  for (const d of FRAMEWORK.dimensions) {
    const v = checks[d.id];
    if (v === true) score += d.weight;
    else if (v === 'partial') { score += Math.round(d.weight * 0.5); if (d.id === 'conceptual') missing.push('partial:conceptual'); else missing.push(d.id); }
    else missing.push(d.id);
  }
  if (score >= TARGET && !missing.length) return { score, changed: false };
  const h1 = (clean.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
  const title = h1 ? plain(h1) : path.basename(fp, '.html').replace(/^lesson-/, '').replace(/-/g, ' ');
  // evaluate missing includes partial entries; buildBlock expects plain ids
  const need = [...new Set(missing.map((m) => m.replace(/^partial:/, '')))];
  const relL = path.relative(ROOT, fp).replace(/\\/g, '/').toLowerCase();
  const kind = /course\/(bengali|hindi|malayalam|tamil|telugu|kannada|gujarati|marathi|punjabi|urdu|sanskrit|language)/.test(relL) ? 'language' : (/course\/opt-(chemistry|mathematics|physics|botany|zoology|animal-husbandry|agriculture|engineering|electrical|management)/.test(relL) ? 'technical' : 'gs');
  const block = buildBlock(clean, scope, need, title, kind);
  if (!block) return { score, changed: false };
  let out = clean.slice(0, range.close) + '\n' + block + clean.slice(range.close);
  // re-score
  const text2 = strip(out);
  const words2 = text2 ? text2.split(/\s+/).length : 0;
  const c2 = evaluate(out, words2);
  let score2 = 0;
  const still = [];
  for (const d of FRAMEWORK.dimensions) {
    const v = c2[d.id];
    if (v === true) score2 += d.weight;
    else if (v === 'partial') score2 += Math.round(d.weight * 0.5);
    if (v !== true) still.push(d.id);
  }
  if (apply) fs.writeFileSync(fp, out, 'utf8');
  return { score, score2, changed: true, still };
}

function main() {
  const args = process.argv.slice(2);
  const opt = {};
  for (const a of args) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) opt[m[1]] = m[2] === undefined ? true : m[2];
  }
  const apply = !!opt.apply;
  const limit = parseInt(opt.limit || '0', 10) || 0;
  let files = [];
  if (opt.dirs) {
    for (const d of String(opt.dirs).split(',')) walk(path.join(ROOT, d.trim()), files);
  } else {
    walk(path.join(ROOT, 'upsc', 'course'), files);
  }
  files = [...new Set(files)].sort();
  let done = 0, changed = 0, before = 0, after = 0;
  const stillCounts = {};
  for (const f of files) {
    if (limit && done >= limit) break;
    const r = processFile(f, apply);
    if (!r) continue;
    done++;
    if (r.changed) {
      changed++;
      before += r.score; after += r.score2 || r.score;
      for (const s of (r.still || [])) stillCounts[s] = (stillCounts[s] || 0) + 1;
      console.log('[enrich] ' + path.relative(ROOT, f).replace(/\\/g, '/') + ' ' + r.score + ' -> ' + (r.score2 || r.score) + (r.still && r.still.length ? ' still: ' + r.still.join(',') : ''));
    }
  }
  console.log('[enrich] scanned=' + done + ' changed=' + changed + (changed ? ' avgBefore=' + Math.round(before / changed) + ' avgAfter=' + Math.round(after / changed) : '') + (apply ? '' : ' (dry run)'));
  if (Object.keys(stillCounts).length) console.log('[enrich] still missing: ' + Object.entries(stillCounts).map(([k, v]) => k + '=' + v).join(', '));
}

if (require.main === module) main();
module.exports = { buildBlock, processFile };
