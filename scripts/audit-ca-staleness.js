#!/usr/bin/env node
/**
 * audit-ca-staleness.js — flag current-affairs content that still asserts a
 * fact which has since been superseded.
 *
 * Each watch entry names:
 *   stale  — the sentence pattern that is now wrong
 *   needs  — the update word that must appear in the same sentence
 *   why    — the current fact, for the report
 *
 * Exit 1 when anything stale is found, so a lane cannot republish it.
 *
 *   node scripts/audit-ca-staleness.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const WATCH = [
  {
    id: 'kartarpur-suspended',
    why: 'Kartarpur Corridor was suspended by India after the April 2025 Pahalgam attack and remains closed.',
    stale: /Kartarpur Corridor[^.]{0,120}(remains?|only people-to-people|sole remaining|sole people-to-people)/i,
    needs: /(suspended|closed|abeyance)/i
  },
  {
    id: 'iwt-abeyance',
    why: 'India put the Indus Waters Treaty in abeyance in April 2025; the 2024 notice sought modification, not termination.',
    stale: /Indus Waters? Treaty[^.]{0,160}\bterminated\b/i,
    needs: /(abeyance|not terminated|modification)/i
  },
  {
    id: 'loc-ceasefire',
    why: 'The February 2021 LoC ceasefire understanding was breached after the April 2025 attack.',
    stale: /LoC ceasefire[^.]{0,80}(has largely held|largely held since)/i,
    needs: /(breached|collapsed|violated)/i
  }
];

function files() {
  const out = [];
  // lesson pages
  for (const exam of fs.readdirSync(ROOT)) {
    const course = path.join(ROOT, exam, 'course');
    if (!fs.existsSync(course) || !fs.statSync(course).isDirectory()) continue;
    for (const sub of fs.readdirSync(course)) {
      const f = path.join(course, sub, 'lesson-current-affairs.html');
      if (fs.existsSync(f)) out.push(f);
    }
  }
  for (const rel of [
    'data/lesson-invented.json',
    'data/current-affairs-quiz.json',
    'data/questions/current-affairs.json',
    'data/questions/current-affairs-2.json',
    'data/questions/generated/daily-ca.json'
  ]) {
    const f = path.join(ROOT, rel);
    if (fs.existsSync(f)) out.push(f);
  }
  return out;
}

const violations = [];
let scanned = 0;

for (const f of files()) {
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  scanned++;
  const plain = text.replace(/<[^>]+>/g, ' ').replace(/\\n/g, ' ').replace(/\s+/g, ' ');
  for (const w of WATCH) {
    const re = new RegExp(w.stale.source, 'gi');
    let m;
    while ((m = re.exec(plain)) !== null) {
      const sentence = plain.slice(Math.max(0, m.index - 40), m.index + m[0].length + 120);
      if (w.needs.test(sentence)) continue;
      violations.push({ file: path.relative(ROOT, f), id: w.id, why: w.why, text: sentence.slice(0, 240) });
    }
  }
}

console.log('audit-ca-staleness: scanned ' + scanned + ' file(s), ' + violations.length + ' stale claim(s)');
for (const v of violations.slice(0, 20)) {
  console.log('  [' + v.id + '] ' + v.file + ' :: ' + v.text.slice(0, 160));
}
if (violations.length) {
  console.error('FAIL: update these facts before publishing');
  process.exitCode = 1;
}