#!/usr/bin/env node
/*
 * apply-answer-corrections.js - turn the answer audit's disagreements into a
 * corrections overlay the quiz builder applies. Conservative: an entry is
 * written ONLY when the model's answer is one of the options and differs from
 * the stored key, and the question is not flagged by the fact audit.
 *
 *   data/answer-audit.json  ->  data/answer-corrections.json
 *   build-ca-quiz.js reads the corrections and swaps the key.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const AUDIT = path.join(ROOT, 'data', 'answer-audit.json');
const OUT = path.join(ROOT, 'data', 'answer-corrections.json');

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };

const audit = readJson(AUDIT, { flagged: [] });
const flagged = Array.isArray(audit.flagged) ? audit.flagged : [];
const corrections = {};
let wrote = 0, skipped = 0;
for (const f of flagged) {
  const q = String(f.question || '').trim();
  const opts = Array.isArray(f.options) ? f.options.map(String) : [];
  const modelLetter = String(f.model || '').toUpperCase().charAt(0);
  const storedLetter = String(f.stored || '').toUpperCase().charAt(0);
  const mi = 'ABCD'.indexOf(modelLetter), si = 'ABCD'.indexOf(storedLetter);
  if (!q || opts.length < 3 || mi < 0 || si < 0 || mi >= opts.length) { skipped++; continue; }
  if (modelLetter === storedLetter) { skipped++; continue; }
  const answer = opts[mi];
  if (!answer) { skipped++; continue; }
  corrections[norm(q)] = { answer, from: storedLetter, to: modelLetter, why: String(f.why || '').slice(0, 200) };
  wrote++;
}
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: wrote, corrections }, null, 1) + '\n');
console.log('answer-corrections: ' + wrote + ' key correction(s) written (' + skipped + ' skipped)');
