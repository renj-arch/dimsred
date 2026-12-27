#!/usr/bin/env node
/*
 * build-archive-proper.js - put the proper (audited) question sets into /archive.
 *
 * The archive page reads data/questions/archive-cat-index.json and then one
 * file per category. Every category there is the legacy wiki dump: raw facts,
 * not the merged MCQs the rewrite lane produces. The curated UPSC bank (3,950)
 * and the rewritten merged MCQs lived in files the archive never listed, so a
 * reader browsing /archive could not find a single proper question.
 *
 * This writes one deployable file in the exact shape archive.html already
 * renders, plus a small index entry it can prepend:
 *   data/archive-proper.json   { "<Subject>": { subSubjects: { "<Sub>": [q] } } }
 *   data/archive-proper-index.json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'archive-proper.json');
const OUT_INDEX = path.join(ROOT, 'data', 'archive-proper-index.json');

function readJson(file, fb) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fb; }
}

function addAll(target, doc, label) {
  if (!doc || typeof doc !== 'object') return 0;
  let n = 0;
  for (const [subject, body] of Object.entries(doc)) {
    if (!body || typeof body !== 'object') continue;
    const subs = body.subSubjects && typeof body.subSubjects === 'object'
      ? body.subSubjects
      : (Array.isArray(body) ? { General: body } : null);
    if (!subs) continue;
    for (const [sub, list] of Object.entries(subs)) {
      if (!Array.isArray(list) || !list.length) continue;
      const S = (target[subject] = target[subject] || { subSubjects: {} });
      const bucket = (S.subSubjects[sub] = S.subSubjects[sub] || []);
      for (const q of list) {
        if (!q || typeof q !== 'object') continue;
        bucket.push(Object.assign({}, q, { set: q.set || label }));
        n++;
      }
    }
  }
  return n;
}

const merged = {};
let counted = 0;

// Curated exam bank (audited course questions).
counted += addAll(merged, readJson(path.join(ROOT, 'data', 'questions', 'curated', 'upsc.json'), null), 'curated');

// Rewritten merged MCQs (facts from several rows fused into one question).
const rewrittenDir = path.join(ROOT, 'data', 'questions', 'rewritten');
try {
  for (const f of fs.readdirSync(rewrittenDir)) {
    if (!f.endsWith('.json')) continue;
    counted += addAll(merged, readJson(path.join(rewrittenDir, f), null), 'rewritten');
  }
} catch { /* none yet */ }

// Merged MCQs fused from the raw archive corpus (archive-merge-mcq.js): 5-6 raw
// facts -> one grounded MCQ, in the same shape as the curated/rewritten stores.
counted += addAll(merged, readJson(path.join(ROOT, 'data', 'archive-merged-mcq.json'), null), 'merged');

fs.writeFileSync(OUT, JSON.stringify(merged));

// Index in the shape archive.html already renders: one entry, one file.
const subjects = Object.entries(merged).map(([name, body]) => {
  const subs = Object.entries(body.subSubjects).map(([s, list]) => ({ name: s, count: list.length }));
  return { name, total: subs.reduce((n, s) => n + s.count, 0), subSubjects: subs };
});
const total = subjects.reduce((n, s) => n + s.total, 0);
const entry = {
  name: 'Proper MCQs (audited sets)',
  icon: '\u2705',
  total: total,
  file: ['data/archive-proper.json'],
  subjects: subjects,
};
fs.writeFileSync(OUT_INDEX, JSON.stringify({ generatedAt: new Date().toISOString(), totalQuestions: counted, entry }, null, 2) + '\n');

console.log('archive-proper: ' + counted + ' question(s) across ' + subjects.length + ' subject(s), ' +
  (fs.statSync(OUT).size / 1024 / 1024).toFixed(1) + ' MB');