#!/usr/bin/env node
/*
 * audit-site-gaps.js - one command that answers "what is still missing?".
 *
 * The owner should never have to spot a gap by hand. Every lane keeps a
 * machine-readable record; this reads them all and prints what is still open,
 * with the file and the fixer that closes it. Writes data/site-gaps.json for
 * the dashboard and for a workflow to act on.
 *
 *   node scripts/audit-site-gaps.js
 *   node scripts/audit-site-gaps.js --json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const JSON_OUT = process.argv.includes('--json');

function readJson(rel, fb) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/^\uFEFF/, '')); } catch { return fb; }
}

function flatten(doc) {
  const out = [];
  if (!doc) return out;
  if (Array.isArray(doc)) return doc;
  for (const k of Object.keys(doc)) {
    const v = doc[k];
    if (Array.isArray(v)) out.push(...v);
    else if (v && v.subSubjects) for (const s of Object.keys(v.subSubjects)) out.push(...(v.subSubjects[s] || []));
  }
  return out;
}

const SHORTCUT = /estimat|approx|round|eliminat|rule out|rules out|bound|magnitude|weighted|symmetr|ratio|reverse|plug|trap|nearest|closer|sanity/i;
const QUANT = /quant|numer|math|arithmetic|reasoning|data interpret|percentage|ratio|profit|interest|time|work|speed|average|partnership/i;

const gaps = [];

/* 1. Speed tips: the quiz renders `hint` under "Speed Tip". */
{
  const inv = readJson('data/invented/questions.json', null);
  const list = inv ? (Array.isArray(inv) ? inv : (inv.questions || [])) : [];
  const quant = list.filter((q) => QUANT.test(String(q.section || '') + ' ' + String(q.topic || '') + ' ' + String(q.stem || '').slice(0, 120)));
  const bad = quant.filter((q) => !SHORTCUT.test(String(q.hint || '')) || (/(^|\s)1\.\s/.test(String(q.hint || '')) && String(q.hint || '').split(/\s+/).length > 30));
  gaps.push({
    id: 'speed-tips-invented',
    area: 'Quiz speed tips',
    open: bad.length,
    total: quant.length,
    fixer: 'scripts/build-speed-tips.js --bank invented',
    lane: 'speed-tips-quiz.yml',
    sample: bad.slice(0, 2).map((q) => String(q.stem || '').slice(0, 70)),
  });

  const rs = readJson('data/research-solutions.json', null);
  const sols = rs && Array.isArray(rs.solutions) ? rs.solutions : [];
  const noSpeed = sols.filter((e) => !(e.methods || []).some((m) => String(m.kind || '') === 'speed'));
  gaps.push({
    id: 'speed-methods-research',
    area: 'Research Team speed methods',
    open: noSpeed.length,
    total: sols.length,
    fixer: 'scripts/build-speed-methods.js',
    lane: 'speed-methods.yml',
  });
}

/* 2. Syllabus coverage. */
{
  const cov = readJson('data/syllabus-coverage.json', null);
  const topics = cov && Array.isArray(cov.topics) ? cov.topics : [];
  const open = topics.filter((t) => t.status !== 'covered');
  gaps.push({
    id: 'syllabus',
    area: 'Syllabus coverage',
    open: open.length,
    total: topics.length,
    fixer: 'scripts/fill-syllabus-gaps.js',
    lane: 'syllabus-fill.yml',
    sample: open.slice(0, 3).map((t) => t.paper + ' / ' + t.topic.slice(0, 50)),
  });
}

/* 3. Fact audit: lessons that changed after their last clean audit. */
{
  const state = readJson('data/fact-audit-state.json', { lessons: {}, clean: {} });
  const lessons = Object.keys(state.lessons || {});
  const dirty = lessons.filter((rel) => (state.clean || {})[rel] === false);
  gaps.push({
    id: 'fact-audit',
    area: 'Fact audit (unclean lessons)',
    open: dirty.length,
    total: lessons.length,
    fixer: 'scripts/audit-lesson-facts.js --all --apply',
    lane: 'fact-audit.yml',
    sample: dirty.slice(0, 3),
  });
}

/* 4. Language courses: a Paper A course per language, or a stub. */
{
  const langs = ['assamese', 'bengali', 'bodo', 'dogri', 'gujarati', 'hindi', 'kannada', 'kashmiri', 'konkani',
    'maithili', 'malayalam', 'manipuri', 'marathi', 'nepali', 'odia', 'punjabi', 'sanskrit', 'santali', 'sindhi',
    'tamil', 'telugu', 'urdu'];
  const missing = langs.filter((l) => !fs.existsSync(path.join(ROOT, 'upsc', 'course', l, 'index.html')));
  const partial = langs.filter((l) => {
    const dir = path.join(ROOT, 'upsc', 'course', l);
    if (!fs.existsSync(dir)) return false;
    return fs.readdirSync(dir).filter((f) => /^lesson-\d\d-/.test(f)).length < 14;
  });
  gaps.push({
    id: 'language-courses',
    area: 'Paper A language courses',
    open: missing.length + partial.length,
    total: langs.length,
    fixer: 'scripts/build-language-course.js --lang <slug>',
    lane: 'language-course.yml',
    sample: missing.slice(0, 3).concat(partial.slice(0, 2)).map((l) => l + (missing.includes(l) ? ' (none)' : ' (in progress)')),
  });
}

/* 5. Dead internal links on the card grids (language cards, coverage page). */
{
  const file = path.join(ROOT, 'upsc', 'course', 'mains-language', 'lesson-paper-a-indian-language.html');
  let dead = 0;
  try {
    const html = fs.readFileSync(file, 'utf8');
    const hrefs = [...html.matchAll(/<a[^>]*lang-card[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    for (const h of hrefs) {
      const target = path.resolve(path.dirname(file), h);
      if (!fs.existsSync(target)) dead++;
    }
  } catch { /* page missing */ }
  gaps.push({
    id: 'dead-language-links',
    area: 'Dead language cards',
    open: dead,
    total: 22,
    fixer: 'scripts/build-language-course.js --index',
    lane: 'language-course.yml',
  });
}

/* 6. News freshness: the newest item age in days. */
{
  const news = readJson('data/news.json', null);
  let newest = '';
  if (news && Array.isArray(news.sections)) {
    for (const s of news.sections) for (const it of (s.items || [])) {
      const d = String(it.publishedAt || it.pubDate || it.date || '').slice(0, 10);
      if (d > newest) newest = d;
    }
  }
  const age = newest ? Math.floor((Date.now() - Date.parse(newest)) / 86400000) : 999;
  gaps.push({
    id: 'news-freshness',
    area: 'News freshness (days old)',
    open: age > 1 ? age : 0,
    total: 1,
    fixer: 'scripts/fetch-news.js + prune-news.js',
    lane: 'news-agent.yml',
    sample: newest ? ['newest item ' + newest] : ['no dated items'],
  });
}

/* 7. Archive rewrite backlog. */
{
  const idx = readJson('data/questions/archive-cat-index.json', null);
  const entries = Array.isArray(idx) ? idx : (idx && idx.categories) || [];
  const rewrittenDir = path.join(ROOT, 'data', 'questions', 'rewritten');
  let rewritten = 0;
  const rewrittenCats = new Set();
  try {
    for (const f of fs.readdirSync(rewrittenDir)) {
      if (!f.endsWith('.json')) continue;
      const doc = readJson('data/questions/rewritten/' + f, null);
      let n = 0;
      for (const cat of Object.values(doc || {})) {
        for (const arr of Object.values((cat && cat.subSubjects) || {})) n += Array.isArray(arr) ? arr.length : 0;
      }
      if (n) { rewritten += n; rewrittenCats.add(f.replace(/\.json$/, '')); }
    }
  } catch { /* none */ }
  if (entries.length) {
    // Backlog is categories with no merged MCQ yet, not a boolean.
    gaps.push({
      id: 'archive-rewrite',
      area: 'Archive rewrite (merged MCQs)',
      open: Math.max(0, entries.length - rewrittenCats.size),
      total: entries.length,
      fixer: 'scripts/rewrite-archive.js',
      lane: 'archive-rewrite.yml',
      sample: [rewritten + ' rewritten so far across ' + rewrittenCats.size + ' categor(ies)'],
    });
  }
}

/* 8. Previous-year papers: the site must not claim papers it does not have. */
{
  const pyq = readJson('data/pyq-coverage.json', null);
  const s = (pyq && pyq.summary) || {};
  gaps.push({
    id: 'real-pyq',
    area: 'Real previous-year papers',
    open: s.realPastPapers === 0 ? 1 : 0,
    total: 1,
    fixer: 'scripts/ingest-pyq.js (to build)',
    lane: 'none yet',
    sample: [
      s.realPastPapers === 0 ? 'no real past paper is committed (0 of 0)' : (s.realPastPapers + ' real paper(s)'),
      'coverage of our own papers: ' + (s.generatedCoverage === null ? 'n/a' : s.generatedCoverage + '%'),
    ],
  });
}

/* 9. Paper shortcuts that are really the long method. */
{
  const fs2 = require('fs');
  const dir = path.join(ROOT, 'papers-data');
  let files = [];
  try { files = fs2.readdirSync(dir).filter((f) => f.endsWith('.json')); } catch { /* none */ }
  const QUANT = /quant|numer|math|arithmetic|csat|reasoning|data interpret|percentage|ratio|profit|interest|time|work|speed|boat|train|average|partnership|aptitude/i;
  const SIGNAL = /estimat|approx|round|eliminat|rule out|rules out|bound|magnitude|weighted|symmetr|ratio|reverse|plug|trap|nearest|closer|check|option/i;
  const ALGEBRA = /^\s*(let|assume)\b|\bmultiply\b.*\bby\b|\bsubtract\b|\bequation\b/i;
  let bad = 0, total = 0;
  for (const f of files) {
    const doc = readJson('papers-data/' + f, null);
    const list = Array.isArray(doc) ? doc : ((doc && doc.questions) || []);
    for (const q of list) {
      const section = String(q.section || '') + ' ' + String(q.topic || '');
      if (!QUANT.test(section)) continue;
      const m = String(q.solution || '').match(/^\s*shortcut\s*:\s*([\s\S]*?)(?:\s*step[-\s]?by[-\s]?step\s*:|$)/i);
      if (!m) continue;
      total++;
      const sc = m[1].trim();
      const w = sc.split(/\s+/).filter(Boolean).length;
      if (w > 45 || ALGEBRA.test(sc) || !SIGNAL.test(sc)) bad++;
    }
  }
  gaps.push({
    id: 'paper-shortcuts',
    area: 'Paper shortcuts (real ones)',
    open: bad,
    total: total,
    fixer: 'scripts/rewrite-quick-methods.js',
    lane: 'quick-methods.yml',
  });
}

const totalOpen = gaps.reduce((n, g) => n + g.open, 0);
const out = { generatedAt: new Date().toISOString(), totalOpen, gaps };
fs.writeFileSync(path.join(ROOT, 'data', 'site-gaps.json'), JSON.stringify(out, null, 2) + '\n');

if (JSON_OUT) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
console.log('Open gaps (' + totalOpen + ' item(s) across ' + gaps.length + ' areas)\n');
for (const g of gaps) {
  const mark = g.open ? 'OPEN ' : 'ok   ';
  console.log(mark + String(g.open).padStart(5) + '  ' + g.area + (g.total ? '  (' + g.open + '/' + g.total + ')' : ''));
  console.log('         fixer: ' + g.fixer + '   lane: ' + g.lane);
  for (const s of g.sample || []) console.log('         · ' + String(s).slice(0, 100));
}
console.log('\nwrote data/site-gaps.json');