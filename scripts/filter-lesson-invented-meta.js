#!/usr/bin/env node
'use strict';
// Remove invalid items from data/lesson-invented.json before deploy checks.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'lesson-invented.json');
let j;
try { j = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { process.exit(0); }
const { isMetaQuestion, isLessonMeta, hasLeakedReasoning } = require('./lib/question-quality');
const arr = Array.isArray(j) ? j : (j.questions || j.items || []);
const kept = arr.filter((x) => {
  if (!x) return false;
  if (isMetaQuestion(x.q) || isLessonMeta(x.q) || hasLeakedReasoning(x.solution)) return false;
  if (!x.q || !x.a || !Array.isArray(x.opts) || x.opts.length !== 4) return false;
  if (!x.opts.includes(x.a)) return false;
  if (new Set(x.opts.map((o) => String(o).toLowerCase().trim())).size !== 4) return false;
  if (x.verified !== true) return false;
  if (!x.passage || String(x.passage).length < 150) return false;
  return true;
});
if (kept.length !== arr.length) {
  const out = Array.isArray(j) ? kept : (Array.isArray(j.questions) ? Object.assign({}, j, { questions: kept }) : Object.assign({}, j, { items: kept }));
  fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n', 'utf8');
  console.log('filter-lesson-invented-meta: removed ' + (arr.length - kept.length) + ' invalid item(s)');
}
