#!/usr/bin/env node
/*
 * parse-compilation-pdf.js - turn a "all shifts" paper compilation into paper
 * JSON the site can serve as a mock test.
 *
 * Written against the RRB NTPC UG 2025 compilation: a page header
 * "Paper Set N · <date> · <time> · English" starts a shift, then
 * "Q<n> <section>" blocks with options "A." .. "D.".
 *
 * The correct option is printed as a green highlight, which a text extraction
 * does not carry. Questions are therefore written with an empty answer and the
 * paper is registered as agent-solved/unverified, the same state as the
 * generated practice papers - never as an official key.
 *
 *   node scripts/parse-compilation-pdf.js out/pyq-pdf/rrb.pdf --out out/pyq-parsed
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { extractPages } = require('./lib/pdf-text');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
const FILE = String(arg('file', process.argv[2] || ''));
const OUT = String(arg('out', 'out/pyq-parsed'));

const SET_RE = /^Paper Set (\d+)\s*·\s*(.+?)\s*·\s*(.+?)\s*·\s*(.+)$/;
const Q_RE = /^Q(\d+)\s+(.+)$/;
const OPT_RE = /^([A-D])\.\s*(.+)$/;

function parse(pages) {
  const sets = [];
  let cur = null;
  let q = null;
  const flushQ = () => {
    if (!cur || !q) return;
    if (q.text && q.options.length >= 2) cur.questions.push(q);
    q = null;
  };
  for (const lines of pages) {
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const setM = line.match(SET_RE);
      if (setM) {
        flushQ();
        cur = { set: Number(setM[1]), date: setM[2], time: setM[3], lang: setM[4], questions: [] };
        sets.push(cur);
        continue;
      }
      if (!cur) continue;
      // Skip the running header and the index/contents noise.
      if (/^(RRB NTPC|Index|Set \d+$|About this|How to use|More from|Practice and rank)/i.test(line)) continue;
      const qM = line.match(Q_RE);
      if (qM) {
        flushQ();
        q = { n: Number(qM[1]), section: qM[2].trim(), text: '', options: [] };
        continue;
      }
      if (!q) continue;
      const oM = line.match(OPT_RE);
      if (oM) {
        q.options.push({ label: oM[1], text: oM[2].trim(), correct: false });
        continue;
      }
      if (q.options.length) continue;             // anything after options is not question text
      if (line === '✓' || line === '\u2713') continue;
      q.text = (q.text ? q.text + ' ' : '') + line;
    }
  }
  flushQ();
  return sets.filter((s) => s.questions.length);
}

(async () => {
  if (!FILE) { console.error('usage: node scripts/parse-compilation-pdf.js <paper.pdf>'); process.exit(2); }
  const { pages } = await extractPages(FILE);
  const sets = parse(pages);
  fs.mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const s of sets) {
    const qs = s.questions.map((q, i) => ({
      id: i + 1, q: i + 1,
      section: q.section || 'General',
      text: q.text.replace(/\s+/g, ' ').trim(),
      options: q.options.slice(0, 4),
      solution: '',
      source: 'previous-year',
      shift: 'Set ' + s.set,
      shiftDate: s.date,
      shiftTime: s.time,
      answerSource: 'unverified',
    }));
    total += qs.length;
    fs.writeFileSync(path.join(OUT, 'rrb-ntpc-ug-2025-set-' + s.set + '.json'),
      JSON.stringify({ year: 2025, exam: 'RRB NTPC', paper: 'CBT-1 Set ' + s.set + ' (' + s.date + ' ' + s.time + ')', questions: qs }, null, 0) + '\n');
    console.log('Set ' + s.set + ': ' + qs.length + ' questions');
  }
  console.log('sets parsed: ' + sets.length + ' | questions: ' + total + ' -> ' + OUT);
})().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });