#!/usr/bin/env node
'use strict';
// Remove lesson-meta / leaked-reasoning items from data/lesson-invented.json
// before deploy checks. The generator also filters new items; this is the
// deterministic safety net for items written by older runs.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'lesson-invented.json');
let j;
try { j = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { process.exit(0); }
const { isMetaQuestion, isLessonMeta, hasLeakedReasoning } = require('./lib/question-quality');
const arr = Array.isArray(j) ? j : (j.questions || j.items || []);
const kept = arr.filter((x) => x && !isMetaQuestion(x.q) && !isLessonMeta(x.q) && !hasLeakedReasoning(x.solution));
if (kept.length !== arr.length) {
  const out = Array.isArray(j) ? kept : (Array.isArray(j.questions) ? Object.assign({}, j, { questions: kept }) : Object.assign({}, j, { items: kept }));
  fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n', 'utf8');
  console.log('filter-lesson-invented-meta: removed ' + (arr.length - kept.length) + ' invalid item(s)');
}
