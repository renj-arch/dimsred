#!/usr/bin/env node
/*
 * build-ca-quiz.js - the dated bank the Current Affairs quiz actually reads.
 *
 * Why: current-affairs.html reads data/quiz.json, which is a sharded pointer
 * ({"questions":[],"shardCount":27}) whose .part.N shards are neither committed
 * nor deployed, so the browser always saw an empty bank and "Today" showed
 * nothing. The dated questions live in data/questions/current-affairs.json
 * (6,363 of them, Dec 2025 -> today), but data/questions/ is removed from the
 * deploy tree, so nothing linked the two.
 *
 * This writes one small, committed, deployed file - data/current-affairs-quiz
 * .json - with the most recent questions in the shape the page already expects
 * (question, answer, options, category, fact, pubDate). Undated trivia from
 * mega-quiz.json is NOT mixed in: a "Today" list must be genuinely dated.
 *
 *   node scripts/build-ca-quiz.js [--days 120] [--max 1800]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'current-affairs-quiz.json');
const DAYS = Math.max(7, parseInt(arg('days', '2200'), 10) || 2200);
const MAX = Math.max(50, parseInt(arg('max', '6000'), 10) || 6000);
// No single date may take more than this share of the file. A bulk pool stamped
// with one date (curated/upsc.json: 3,948 rows all on 2026-11-30) otherwise fills
// the newest-first cap on its own and every OLDER date disappears from the quiz.
// The cap keeps a full day while letting earlier days through.
const PER_DATE_MAX = Math.max(20, parseInt(arg('perdate', '120'), 10) || 120);

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}

function flatten(doc) {
  const out = [];
  if (!doc) return out;
  if (Array.isArray(doc)) return doc;
  for (const key of Object.keys(doc)) {
    const v = doc[key];
    if (Array.isArray(v)) out.push(...v);
    else if (v && v.subSubjects) for (const s of Object.keys(v.subSubjects)) out.push(...(v.subSubjects[s] || []));
  }
  return out;
}

function normQuestion(q) {
  const text = String(q.question || q.q || '').trim();
  if (!text || text.length < 15) return null;
  let options = Array.isArray(q.options) ? q.options.slice(0, 4) : (Array.isArray(q.opts) ? q.opts.slice(0, 4) : null);
  if (options) options = options.map((o) => String((o && (o.t || o.text)) || o));
  let answer = String(q.answer || q.a || '').trim();
  if (options && typeof q.answer === 'number') answer = options[q.answer] || '';
  if (options && !answer) answer = options.find((o, i) => (q.options[i] || {}).correct) || '';
  if (!answer || answer.length < 2) return null;
  // A real MCQ has >=3 options. Fill-in-the-blank rows (the Wikipedia backfill)
  // carry an answer but no options — keep them with _needsOptions so the builder
  // can synthesise distractors instead of dropping the whole older date.
  const _needsOptions = !options || options.length < 3;
  const date = String(q.pubDate || q.date || '').slice(0, 10);
  const fact = String(q.fact || q.explanation || q.solution || '').trim();
  return {
    question: text,
    answer,
    options: options || [],
    _needsOptions,
    category: String(q.subject || q.subSubject || q.category || 'Current Affairs'),
    hint: String(q.hint || q.topic || ''),
    fact: fact || (text + ' — ' + answer),
    pubDate: date,
    source: String(q.source || ''),
    lesson: String(q.lesson || ''),
    relevance: String(q.relevance || '').toLowerCase(),
  };
}

const sources = [
  path.join(ROOT, 'data', 'questions', 'current-affairs.json'),
  path.join(ROOT, 'data', 'questions', 'curated', 'upsc.json'),
];
for (const f of ['economy.json', 'environment.json', 'governance.json', 'international-relations.json', 'polity.json', 'world-history.json', 'current-affairs.json']) {
  sources.push(path.join(ROOT, 'data', 'questions', 'rewritten', f));
}
// The model's own dated daily questions (generate-daily-ca.js). Separate from
// the rewritten store, which the archive-rewrite lane owns.
sources.push(path.join(ROOT, 'data', 'questions', 'generated', 'daily-ca.json'));

// Answer-audit corrections: a verified wrong key (model re-solve agreed) is
// swapped in by normalised question text. Advisory audit writes the file; here
// it is applied so the deployed quiz carries the corrected answer.
const CORRECTIONS = (() => {
  const c = readJson(path.join(ROOT, 'data', 'answer-corrections.json'), { corrections: {} });
  return c.corrections || {};
})();
function corrKey(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120); }
let corrApplied = 0;

const seen = new Set();
const rows = [];
// Near-duplicate guard: two questions about the same fact (e.g. two Alexander
// Ramsey items) differ in wording, so the exact-text Set misses them. Compare
// token overlap within the same date.
function toks(s) { return new Set(String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3)); }
function jac(a, b) { const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0; let inter = 0; A.forEach((t) => { if (B.has(t)) inter++; }); return inter / (A.size + B.size - inter); }
const dateTexts = {};
for (const f of sources) {
  const doc = readJson(f, null);
  if (!doc) continue;
  for (const raw of flatten(doc)) {
    const q = normQuestion(raw);
    if (!q) continue;
    const corr = CORRECTIONS[corrKey(q.question)];
    if (corr && corr.answer && q.options.indexOf(corr.answer) >= 0) { q.answer = corr.answer; corrApplied++; }
    const key = q.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
    if (seen.has(key)) continue;
    const bucket = (dateTexts[q.pubDate] = dateTexts[q.pubDate] || []);
    if (bucket.some((t) => jac(t, q.question) >= 0.62)) continue;
    seen.add(key);
    bucket.push(q.question);
    rows.push(q);
  }
}

if (corrApplied) console.log('ca-quiz: applied ' + corrApplied + ' answer correction(s) from the answer audit');

// Rolling window, newest first, then cap so the deployed file stays small.
// A lesson the fact audit has marked unclean must not feed the quiz: its
// questions are withheld until the lesson is corrected, so the quiz inherits
// the audit's verdict instead of outliving it.
const auditState = readJson(path.join(ROOT, 'data', 'fact-audit-state.json'), { clean: {} });
const unclean = new Set(Object.keys(auditState.clean || {}).filter((k) => auditState.clean[k] === false));
// Synthesise three distractors for the fill-in-the-blank rows (the Wikipedia
// backfill) from other answers in the same category, so their older dates become
// real MCQs instead of being dropped. Rows that cannot get 3 distinct wrong
// options are dropped.
const _pool = rows.map(function (r) { return r.answer; }).filter(Boolean);
const _byCat = {};
rows.forEach(function (r) { (_byCat[r.category] = _byCat[r.category] || []).push(r.answer); });
function _mkOptions(r) {
  const pool = (_byCat[r.category] || []).concat(_pool);
  const opts = [r.answer]; const seen = {}; seen[r.answer] = 1;
  for (let i = 0; i < pool.length && opts.length < 4; i++) {
    const a = pool[(i * 7 + r.question.length) % pool.length];
    if (a && a !== r.answer && !seen[a] && Math.abs(String(a).length - String(r.answer).length) < 60) { seen[a] = 1; opts.push(a); }
  }
  if (opts.length < 4) return false;
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
  r.options = opts; return true;
}
const _keep = rows.filter(function (r) { return !r._needsOptions || _mkOptions(r); });
if (_keep.length !== rows.length) console.log('ca-quiz: dropped ' + (rows.length - _keep.length) + ' fill-in row(s) with too few distractors');
rows.length = 0; for (const r of _keep) rows.push(r);

let rowsClean = rows.filter((r) => !r.lesson || !unclean.has(r.lesson));
if (unclean.size) console.log('ca-quiz: ' + unclean.size + ' lesson(s) marked unclean; questions from them withheld');
rowsClean.sort((a, b) => String(b.pubDate).localeCompare(String(a.pubDate)));
const newest = rowsClean.length ? String(rowsClean[0].pubDate) : new Date().toISOString().slice(0, 10);
// Bulk general-knowledge stores (archive-rewrite 'rewritten', 'curated', 'wiki')
// carry the PROCESS date, not a publication date, so they hijack "Today" with
// foreign trivia (e.g. American history). Keep them for older dates but drop
// them from the newest two days, which must be genuine current affairs.
const BULK = new Set(['rewritten', 'curated', 'wiki']);
if (rowsClean.length) {
  const cut2 = new Date(Date.parse(newest) - 86400000).toISOString().slice(0, 10);
  const before = rowsClean.length;
  rowsClean = rowsClean.filter((r) => !(BULK.has(String(r.source).toLowerCase()) && r.pubDate >= cut2));
  if (before !== rowsClean.length) console.log('ca-quiz: dropped ' + (before - rowsClean.length) + ' bulk-GK item(s) from the newest 2 days');
}
// The newest date may itself have been bulk-only; recompute it for the window.
let newestDate = rowsClean.length ? String(rowsClean[0].pubDate) : newest;
const cutoff = new Date(Date.parse(newestDate) - DAYS * 86400000).toISOString().slice(0, 10);
const window_ = rowsClean.filter((r) => !r.pubDate || r.pubDate >= cutoff);
// Newest-first, but no single date beyond PER_DATE_MAX. This spreads the cap
// across days instead of letting one stamped-bulk date consume all of it.
const kept = [];
const perDate = {};
for (const r of window_) {
  const d = r.pubDate || '';
  if (d && (perDate[d] || 0) >= PER_DATE_MAX) continue;
  if (d) perDate[d] = (perDate[d] || 0) + 1;
  kept.push(r);
  if (kept.length >= MAX) break;
}

const out = {
  generatedAt: new Date().toISOString(),
  totalQuestions: kept.length,
  windowFrom: cutoff,
  newest: newestDate,
  questions: kept.map((q, i) => Object.assign({ id: 'ca-' + (i + 1) }, q)),
};

fs.writeFileSync(OUT, JSON.stringify(out));
const byDate = {};
for (const q of kept) byDate[q.pubDate] = (byDate[q.pubDate] || 0) + 1;
const days = Object.keys(byDate).sort().reverse().slice(0, 5);
console.log('ca-quiz: ' + kept.length + ' question(s), ' + (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB, newest ' + newestDate +
  ' | last days: ' + days.map((d) => d + '=' + byDate[d]).join(' '));