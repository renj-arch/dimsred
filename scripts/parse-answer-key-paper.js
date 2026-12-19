#!/usr/bin/env node
/*
 * parse-answer-key-paper.js - papers in the "NN. question (A) ... Ans : X"
 * layout, which is how SSC/RRB papers are commonly distributed as PDFs.
 *
 * This is the format of the file at cdn.testbook.com: a header naming the exam,
 * date and shift, then numbered questions with (A)-(D) options and an
 * "Ans : D" line. Unlike the green-highlight compilation, the key is TEXT here,
 * so the paper can be ingested as verified.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { extractPages } = require('./lib/pdf-text');

const FILE = process.argv[2];
const OUT = process.argv[3] || 'out/pyq-parsed-answerkey';
if (!FILE) { console.error('usage: node scripts/parse-answer-key-paper.js <paper.pdf> [outdir]'); process.exit(2); }

const Q_RE = /^(\d{1,3})\.\s+(.*)$/;
const ANS_RE = /^Ans\s*[:.]?\s*([A-D])\b/i;
const OPT_RE = /\(\s*([A-D])\s*\)\s*([^()]*?)(?=\s*\(\s*[A-D]\s*\)|$)/g;

function parse(pages) {
  const text = pages.map((p) => p.join('\n')).join('\n');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const head = lines.slice(0, 6).join(' ');
  const year = (head.match(/\b(20\d\d)\b/) || [])[1] || '';
  const dateM = head.match(/(\d{1,2}\s+[A-Z]{3}\s+20\d\d)/i);
  const shift = (head.match(/SHIFT\s*(\d+)/i) || [])[1] || '1';
  const exam = /SSC\s*CGL/i.test(head) ? 'SSC CGL' : (/RRB/i.test(head) ? 'RRB' : 'UPSC');

  const qs = [];
  let section = 'General';
  let cur = null;
  const push = () => {
    if (!cur) return;
    if (cur.text && cur.options.length >= 2) qs.push(cur);
    cur = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^[A-Z][A-Z\s&/]{6,}$/.test(line) && line.split(' ').length <= 6) { section = line.replace(/\s+/g, ' ').trim(); continue; }
    const qm = line.match(Q_RE);
    if (qm && Number(qm[1]) <= 200) {
      push();
      cur = { n: Number(qm[1]), section, text: qm[2], options: [], answer: '' };
      // options may sit on this line
      let om; OPT_RE.lastIndex = 0;
      while ((om = OPT_RE.exec(qm[2]))) cur.options.push({ label: om[1], text: om[2].trim() });
      if (cur.options.length) cur.text = qm[2].slice(0, cur.options[0] ? qm[2].indexOf('(') : undefined).trim();
      continue;
    }
    if (!cur) continue;
    const am = line.match(ANS_RE);
    if (am) { cur.answer = am[1]; push(); continue; }
    let om; let got = false; OPT_RE.lastIndex = 0;
    while ((om = OPT_RE.exec(line))) { cur.options.push({ label: om[1], text: om[2].trim() }); got = true; }
    if (got) continue;
    if (!cur.options.length) cur.text += ' ' + line;
  }
  push();

  // Merge continuation lines that were split across pages.
  const clean = qs.filter((q) => q.answer && q.options.length >= 2).map((q) => ({
    id: q.n, q: q.n, section: q.section, text: q.text.replace(/\s+/g, ' ').trim(),
    options: q.options.slice(0, 4).map((o) => ({ label: o.label, text: o.text.replace(/\s+/g, ' ').trim(), correct: o.label === q.answer })),
    solution: 'Correct answer: ' + q.answer, source: 'previous-year', keyStatus: 'official-text',
  }));
  return { exam, year, date: dateM ? dateM[1] : '', shift, questions: clean };
}

(async () => {
  const { pages } = await extractPages(FILE);
  const doc = parse(pages);
  fs.mkdirSync(OUT, { recursive: true });
  const slug = (doc.exam + '-' + doc.year + '-' + doc.date + '-shift-' + doc.shift).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const file = path.join(OUT, slug + '.json');
  fs.writeFileSync(file, JSON.stringify({ year: doc.year, exam: doc.exam, paper: doc.date + ' Shift ' + doc.shift, questions: doc.questions }, null, 0) + '\n');
  console.log(doc.exam + ' ' + doc.date + ' shift ' + doc.shift + ': ' + doc.questions.length + ' question(s) with a text answer -> ' + file);
})().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });