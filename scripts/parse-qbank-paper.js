#!/usr/bin/env node
/*
 * parse-qbank-paper.js - "Q.N <question> Ans A. <opt> B. <opt> ..." layout.
 *
 * Used by the 518-page RRB NTPC question bank: the answer letter is printed
 * before the options, so the key is text and the paper can be verified.
 *
 * Figure questions are the trap: non-verbal reasoning (series, mirror image,
 * embedded figures, paper folding) is an IMAGE in the PDF, and text extraction
 * yields a bare stem like "Select the figure that completes the series." Those
 * are dropped, not guessed - a reasoning question without its figure is unusable
 * and a fabricated one would be worse.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { extractPages } = require('./lib/pdf-text');

const FILE = process.argv[2];
const OUT = process.argv[3] || 'out/pyq-qbank';
if (!FILE) { console.error('usage: node scripts/parse-qbank-paper.js <paper.pdf> [outdir]'); process.exit(2); }

const Q_RE = /^Q\.?\s*(\d{1,3})[.):]?\s*(.*)$/i;
const ANS_RE = /^Ans\.?\s*([A-D])\b[.):]?\s*(.*)$/i;
const FIGURE_HINT = /\b(figure|fig\.|diagram|shown below|given below|mirror image|water image|embedded|paper folding|complete the (series|pattern)|which of the following figures)\b/i;

function parse(pages) {
  const lines = pages.map((p) => p.join('\n')).join('\n').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const head = lines.slice(0, 40).join(' ');
  const year = (head.match(/\b(20\d\d)\b/) || [])[1] || '';

  const qs = [];
  let cur = null;
  const push = () => {
    if (!cur) return;
    const text = cur.text.trim();
    const figureLike = FIGURE_HINT.test(text) || text.length < 25;
    if (text && cur.options.length >= 2 && cur.answer && !figureLike) {
      qs.push({
        id: qs.length + 1, q: qs.length + 1, section: cur.section || 'General',
        text,
        options: cur.options.slice(0, 4).map((o) => ({ label: o.label, text: o.text, correct: o.label === cur.answer })),
        solution: 'Correct answer: ' + cur.answer,
        source: 'previous-year', keyStatus: 'official-text',
      });
    }
    cur = null;
  };

  for (const line of lines) {
    const qm = line.match(Q_RE);
    if (qm) {
      push();
      cur = { text: qm[2] || '', options: [], answer: '', section: '' };
      continue;
    }
    if (!cur) continue;
    const am = line.match(ANS_RE);
    if (am) {
      cur.answer = am[1];
      const rest = am[2] || '';
      // "Ans A. ₹1,400" seeds option A itself; further options follow on the
      // next lines ("B. ₹1,800", ...). Without this the first option was lost
      // and every following line was appended to the question text - which is
      // why the first run parsed 0 questions.
      if (rest && !/[A-D]\.\s/.test(rest)) cur.options.push({ label: am[1], text: rest.trim() });
      for (const m of rest.matchAll(/([A-D])\.\s*([^A-D]*?)(?=\s[A-D]\.|$)/g)) {
        cur.options.push({ label: m[1], text: m[2].replace(/^A\.\s*/, '').trim() });
      }
      continue;
    }
    if (!cur.options.length) cur.text += ' ' + line;
    else {
      for (const m of line.matchAll(/([A-D])\.\s*([^A-D]*?)(?=\s[A-D]\.|$)/g)) {
        cur.options.push({ label: m[1], text: m[2].trim() });
      }
      if (cur.options.length >= 4) push();
    }
  }
  push();

  const seen = new Set();
  return qs.filter((q) => { const k = q.text.slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true; });
}

(async () => {
  const { pages } = await extractPages(FILE);
  const qs = parse(pages);
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'rrb-ntpc-qbank.json');
  fs.writeFileSync(file, JSON.stringify({ year: 2026, exam: 'RRB NTPC', paper: 'CBT-1 Question Bank (with answers)', questions: qs }, null, 0) + '\n');
  console.log('parsed ' + pages.length + ' page(s) -> ' + qs.length + ' usable question(s); figure/too-short questions dropped -> ' + file);
})().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });