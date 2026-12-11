#!/usr/bin/env node
'use strict';
/*
 * audit-answers.js — remove questions whose solution contradicts the correct key.
 *
 * The NVY case: the fastest-method concluded "Only one" while the key said
 * "Only two". That is a wrong answer printed as truth. This scans the served
 * question banks, extracts the categorical conclusion from the solution and from
 * the correct option, and DROPS any question where they disagree. Idempotent;
 * safe to run every cycle.
 *
 *   node scripts/audit-answers.js --dry
 *   node scripts/audit-answers.js
 */
const fs = require('fs');
const path = require('path');
const g = require('./lib/question-solution-guard');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'question-bank');
const DRY = process.argv.includes('--dry');
let files = [];
try { files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.endsWith('-meta.json') && f !== 'exam-patterns.json'); } catch (e) {}

function ansOf(q) {
  var opts = Array.isArray(q.options) ? q.options : (Array.isArray(q.opts) ? q.opts : []);
  var txt = opts.map((o) => (typeof o === 'string' ? o : (o && (o.t != null ? o.t : o.text))));
  var idx = -1;
  for (var i = 0; i < opts.length; i++) { var o = opts[i]; if (o && (o.c === true || o.correct === true)) { idx = i; break; } }
  if (idx >= 0) return { answer: txt[idx], opts: txt };
  if (typeof q.answer === 'number') return { answer: txt[q.answer] || '', opts: txt };
  return { answer: String(q.answer || q.a || ''), opts: txt };
}

var scanned = 0, removed = 0;
files.forEach(function (f) {
  var p = path.join(DIR, f);
  var doc; try { doc = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return; }
  if (!Array.isArray(doc.questions)) return;
  var before = doc.questions.length;
  doc.questions = doc.questions.filter(function (q) {
    scanned++;
    var a = ansOf(q);
    var sol = String(q.solution || q.sol || q.fact || '');
    var cons = g.consistencyReason(sol, a.answer);
    if (cons) { console.log('  DROP ' + f + ' :: ' + cons + ' :: ' + String(q.text || q.question || '').slice(0, 60)); removed++; return false; }
    return true;
  });
  if (!DRY && doc.questions.length !== before) fs.writeFileSync(p, JSON.stringify(doc, null, 2));
});
console.log('audit-answers: scanned ' + scanned + ', removed ' + removed + (DRY ? ' (dry)' : ''));
console.log('LANE_DONE=' + removed);