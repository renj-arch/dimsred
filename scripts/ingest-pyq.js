#!/usr/bin/env node
/*
 * ingest-pyq.js - load REAL previous-year papers into the site.
 *
 * The site has never had one: every "previous-year" file was a generated 2026
 * practice paper (see data/pyq-coverage.json). This ingests real papers from a
 * source the owner has the right to reproduce, and registers them in
 * data/papers.json as type "previous-year" with a real year, so the coverage
 * audit measures them like any other paper.
 *
 * Accepted input: a directory of JSON files, each either
 *   [ { "text": "...", "options": ["..."], "answer": "B", "section": "..." } ]
 * or a paper object { "year": 2023, "exam": "UPSC", "paper": "GS Paper 1",
 *                     "questions": [ ... ], "source": "url" }
 *
 *   node scripts/ingest-pyq.js --dir pyq-in --exam UPSC
 *
 * It does not fetch anything. A source that blocks plain HTTP or ships only a
 * JavaScript app cannot be read here, and copyright has to be established by the
 * person supplying the file, not assumed.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAPERS = path.join(ROOT, 'data', 'papers.json');
const DATA = path.join(ROOT, 'papers-data');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

const DIR = String(arg('dir', 'pyq-in'));
const EXAM = String(arg('exam', 'UPSC'));
const SOURCE = String(arg('source', ''));
const BASE = path.isAbsolute(DIR) ? DIR : path.join(ROOT, DIR);

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
}

function normOption(o, i) {
  if (o && typeof o === 'object') {
    return { label: String(o.label || String.fromCharCode(65 + i)), text: String(o.text || o.t || ''), correct: !!(o.correct || o.c) };
  }
  return { label: String.fromCharCode(65 + i), text: String(o == null ? '' : o), correct: false };
}

function normQuestion(q, i) {
  const text = String(q.text || q.question || q.q || '').trim();
  if (!text) return null;
  const opts = (Array.isArray(q.options) ? q.options : (Array.isArray(q.opts) ? q.opts : [])).map(normOption);
  let answerLabel = String(q.answer || q.a || '').trim().toUpperCase();
  // "answer" may be the text rather than the label.
  if (opts.length && !/^[A-H]$/.test(answerLabel)) {
    const hit = opts.find((o) => o.text && o.text.toLowerCase() === String(q.answer || '').toLowerCase());
    if (hit) answerLabel = hit.label;
  }
  if (opts.length) for (const o of opts) if (o.label === answerLabel) o.correct = true;
  return {
    id: i + 1, q: i + 1,
    section: String(q.section || q.subject || 'General Studies'),
    text,
    options: opts,
    solution: String(q.solution || q.explanation || (answerLabel ? 'Correct answer: ' + (opts.find((o) => o.label === answerLabel) || {}).text : '')),
    topic: String(q.topic || ''),
    difficulty: String(q.difficulty || ''),
    source: 'previous-year',
    ingestedAt: new Date().toISOString(),
  };
}

function main() {
  if (!fs.existsSync(BASE)) { console.error('no such directory: ' + BASE); process.exit(2); }
  const files = fs.readdirSync(BASE).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
  if (!files.length) { console.error('no .json files in ' + BASE); process.exit(2); }

  const papersDoc = JSON.parse(fs.readFileSync(PAPERS, 'utf8'));
  papersDoc.papers = papersDoc.papers || [];
  fs.mkdirSync(DATA, { recursive: true });

  let added = 0, questions = 0, skipped = 0;
  for (const f of files) {
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(BASE, f), 'utf8')); } catch { skipped++; continue; }
    const list = Array.isArray(doc) ? doc : (doc.questions || []);
    const year = Number((doc && doc.year) || (String(f).match(/(19|20)\d\d/) || [])[0] || 0);
    if (!year || year >= new Date().getFullYear()) { console.log('skip ' + f + ': no real past year'); skipped++; continue; }
    const paperName = String((doc && doc.paper) || f.replace(/\.json$/, ''));
    const outName = slug(EXAM + '-' + year + '-' + paperName) + '.json';
    const outPath = path.join(DATA, outName);
    if (fs.existsSync(outPath)) { console.log('skip ' + f + ': already ingested as ' + outName); skipped++; continue; }

    const qs = list.map(normQuestion).filter(Boolean);
    if (!qs.length) { console.log('skip ' + f + ': no questions'); skipped++; continue; }
    fs.writeFileSync(outPath, JSON.stringify(qs, null, 0) + '\n');

    const sections = {};
    for (const q of qs) sections[q.section] = (sections[q.section] || 0) + 1;
    papersDoc.papers.push({
      id: slug(EXAM + '-' + year + '-' + paperName),
      exam: EXAM, examKey: String(EXAM).toLowerCase(), year,
      paper: paperName,
      type: 'previous-year',
      totalQuestions: qs.length,
      sections: Object.entries(sections).map(([name, count]) => ({ name, count })),
      sourceFile: outName,
      sourceUrl: String((doc && doc.source) || SOURCE || ''),
      note: 'Real previous-year paper, ingested from a supplied source file.',
    });
    added++; questions += qs.length;
    console.log('ingested ' + f + ' -> ' + outName + ' (' + qs.length + ' questions, ' + year + ')');
  }

  papersDoc.totalPapers = papersDoc.papers.length;
  papersDoc.totalQuestions = papersDoc.papers.reduce((n, p) => n + (p.totalQuestions || 0), 0);
  papersDoc.generatedAt = new Date().toISOString();
  fs.writeFileSync(PAPERS, JSON.stringify(papersDoc, null, 1) + '\n');
  console.log('papers added: ' + added + ' | questions: ' + questions + ' | skipped: ' + skipped);
  console.log('run: node scripts/audit-pyq-coverage.js');
}

main();