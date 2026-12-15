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
const DAYS = Math.max(7, parseInt(arg('days', '400'), 10) || 400);
const MAX = Math.max(50, parseInt(arg('max', '1800'), 10) || 1800);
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
  // Only real MCQs belong in the quiz bank. The current-affairs store also holds
  // fill-in-the-blank / Q&A rows (type:"fill_blank") with NO options; including
  // them put empty-option rows in the bank that the quiz page's own filter then
  // dropped, so a whole day showed as empty. Require >= 3 options.
  if (!options || options.length < 3) return null;
  let answer = String(q.answer || q.a || '').trim();
  if (options && typeof q.answer === 'number') answer = options[q.answer] || '';
  if (options && !answer) answer = options.find((o, i) => (q.options[i] || {}).correct) || '';
  if (!answer || answer.length < 2) return null;
  const date = String(q.pubDate || q.date || '').slice(0, 10);
  const fact = String(q.fact || q.explanation || q.solution || '').trim();
  return {
    question: text,
    answer,
    options,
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

const seen = new Set();
const rows = [];
for (const f of sources) {
  const doc = readJson(f, null);
  if (!doc) continue;
  for (const raw of flatten(doc)) {
    const q = normQuestion(raw);
    if (!q) continue;
    const key = q.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(q);
  }
}

// Rolling window, newest first, then cap so the deployed file stays small.
// A lesson the fact audit has marked unclean must not feed the quiz: its
// questions are withheld until the lesson is corrected, so the quiz inherits
// the audit's verdict instead of outliving it.
const auditState = readJson(path.join(ROOT, 'data', 'fact-audit-state.json'), { clean: {} });
const unclean = new Set(Object.keys(auditState.clean || {}).filter((k) => auditState.clean[k] === false));
const rowsClean = rows.filter((r) => !r.lesson || !unclean.has(r.lesson));
if (unclean.size) console.log('ca-quiz: ' + unclean.size + ' lesson(s) marked unclean; questions from them withheld');
rowsClean.sort((a, b) => String(b.pubDate).localeCompare(String(a.pubDate)));
const newest = rowsClean.length ? String(rowsClean[0].pubDate) : new Date().toISOString().slice(0, 10);
const cutoff = new Date(Date.parse(newest) - DAYS * 86400000).toISOString().slice(0, 10);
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
  newest,
  questions: kept.map((q, i) => Object.assign({ id: 'ca-' + (i + 1) }, q)),
};

fs.writeFileSync(OUT, JSON.stringify(out));
const byDate = {};
for (const q of kept) byDate[q.pubDate] = (byDate[q.pubDate] || 0) + 1;
const days = Object.keys(byDate).sort().reverse().slice(0, 5);
console.log('ca-quiz: ' + kept.length + ' question(s), ' + (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB, newest ' + newest +
  ' | last days: ' + days.map((d) => d + '=' + byDate[d]).join(' '));