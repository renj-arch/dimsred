#!/usr/bin/env node
/*
 * audit-pyq-coverage.js - can the lessons answer a paper's questions?
 *
 * Two questions are asked separately, because conflating them is how the site
 * ended up claiming "previous-year" papers it never had:
 *   1. is the paper real (does its file exist, and is it actually a past UPSC
 *      paper rather than a generated practice set)?
 *   2. for each question, does the lesson corpus contain the facts needed?
 *
 * Coverage is keyword evidence, not proof: a question counts as "covered" only
 * when its answer appears in the corpus AND at least 60% of its distinctive
 * terms do. Anything else is a gap with the terms that are missing, which is
 * what the expander needs.
 *
 *   node scripts/audit-pyq-coverage.js
 *   node scripts/audit-pyq-coverage.js --json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAPERS = path.join(ROOT, 'data', 'papers.json');
const DATA_DIRS = [path.join(ROOT, 'papers-data'), path.join(ROOT, 'data', 'papers')];
const JSON_OUT = process.argv.includes('--json');

const STOP = new Set('the and for that with from this which are was were will shall have has had not but can may must into over under about their there these those they them then than when where while whose what how why all any each both more most other some such only also its it is be been being do does did doing of in on at to a an as by or if so no nor own same too very s t just don should now'.split(/\s+/));

function stripHtml(s) {
  return String(s || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
}

function terms(text) {
  return [...new Set(stripHtml(text).toLowerCase().match(/[a-z][a-z0-9'-]{3,}/g) || [])]
    .filter((w) => !STOP.has(w));
}

function walkHtml(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', 'out', 'media', 'videos'].includes(e.name)) continue;
      walkHtml(p, out);
    } else if (/\.html$/i.test(e.name)) out.push(p);
  }
  return out;
}

console.log('building the lesson corpus…');
const pages = walkHtml(path.join(ROOT, 'upsc', 'course'), []);
const corpusSet = new Set();
function addToCorpus(text) {
  const toks = stripHtml(text).toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) || [];
  for (const t of toks) corpusSet.add(t);
}
for (const p of pages) { try { addToCorpus(fs.readFileSync(p, 'utf8')); } catch { /* skip */ } }
try {
  const addons = require('./lib/course-addons').load();
  for (const e of Object.values(addons.keys || {})) addToCorpus((e && e.html) || '');
} catch { /* no store */ }
console.log('corpus: ' + pages.length + ' page(s), ' + corpusSet.size + ' distinct terms');

const hasTerm = (t) => corpusSet.has(t);

const papersDoc = JSON.parse(fs.readFileSync(PAPERS, 'utf8'));
const papers = (papersDoc.papers || []).filter((p) => /upsc/i.test(String(p.examKey) + String(p.exam)));

function findFile(name) {
  if (!name) return null;
  for (const d of DATA_DIRS) {
    const p = path.join(d, name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const report = [];
for (const paper of papers) {
  const file = findFile(paper.sourceFile);
  const row = {
    id: paper.id, paper: paper.paper, year: paper.year, type: paper.type || 'unknown',
    file: paper.sourceFile || null, exists: !!file, real: null, questions: 0, covered: 0, gaps: [],
  };
  // A real past paper carries a year <= current year - 1 and a question file
  // committed as such; a generated set has neither.
  if (file) {
    let list = [];
    try {
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      list = Array.isArray(doc) ? doc : (doc.questions || []);
    } catch { /* unreadable */ }
    row.questions = list.length;
    row.real = Number(paper.year) > 0 && Number(paper.year) <= new Date().getFullYear() - 1;
    for (const q of list) {
      const qtext = String(q.text || q.question || (typeof q.q === 'string' && q.q.length > 15 ? q.q : '') || '').trim();
      let answer = String(q.answer || q.a || '').trim();
      if (!answer && Array.isArray(q.options)) {
        const hit = q.options.find((o) => o && (o.correct === true || o.c === true));
        if (hit) answer = String(hit.text || hit.t || '');
      }
      if (!answer && q.solution) {
        const m = String(q.solution).match(/correct answer\s*[:\-]?\s*(.+)$/i);
        if (m) answer = m[1].trim().replace(/\.$/, '');
      }
      const solution = String(q.solution || q.explanation || '');
      const text = [qtext, answer, solution].join(' ').trim();
      const ts = terms(text);
      if (!ts.length) continue;
      const present = ts.filter(hasTerm).length;
      const answerTokens = answer.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) || [];
      const answerPresent = answerTokens.length > 0 && answerTokens.filter((t) => corpusSet.has(t)).length / answerTokens.length >= 0.7;
      const covered = answerPresent && present / ts.length >= 0.6;
      if (covered) row.covered++;
      else row.gaps.push({ q: qtext.slice(0, 90), missing: ts.filter((t) => !hasTerm(t)).slice(0, 6) });
    }
  }
  report.push(row);
}

const real = report.filter((r) => r.real);
const generated = report.filter((r) => r.exists && !r.real);
const missing = report.filter((r) => !r.exists);

const out = {
  generatedAt: new Date().toISOString(),
  corpusPages: pages.length,
  papers: report,
  summary: {
    papers: report.length,
    realPastPapers: real.length,
    generatedLabelledAsPapers: generated.length,
    missingQuestionFiles: missing.length,
    realCoverage: real.length ? Math.round((real.reduce((n, r) => n + r.covered, 0) / real.reduce((n, r) => n + r.questions, 0)) * 100) : null,
    generatedCoverage: generated.length ? Math.round((generated.reduce((n, r) => n + r.covered, 0) / Math.max(1, generated.reduce((n, r) => n + r.questions, 0))) * 100) : null,
  },
};
fs.writeFileSync(path.join(ROOT, 'data', 'pyq-coverage.json'), JSON.stringify(out, null, 2) + '\n');

if (JSON_OUT) { console.log(JSON.stringify(out.summary, null, 2)); process.exit(0); }

console.log('\nUPSC papers on the site');
for (const r of report) {
  const tag = !r.exists ? 'MISSING FILE' : r.real ? 'real past paper' : 'generated set labelled "' + r.type + '"';
  const pct = r.questions ? Math.round((r.covered / r.questions) * 100) : 0;
  console.log('  ' + String(r.paper).padEnd(46) + ' q=' + String(r.questions).padStart(3) + '  covered ' + String(pct).padStart(3) + '%  [' + tag + ']');
}
console.log('\nSummary');
console.log('  real past papers:            ' + out.summary.realPastPapers);
console.log('  generated sets treated as papers: ' + out.summary.generatedLabelledAsPapers);
console.log('  papers with no question file:     ' + out.summary.missingQuestionFiles);
console.log('  coverage of a real past paper:    ' + (out.summary.realCoverage === null ? 'n/a - there are none' : out.summary.realCoverage + '%'));
console.log('  coverage of our own papers:       ' + (out.summary.generatedCoverage === null ? 'n/a' : out.summary.generatedCoverage + '%'));
console.log('\nwrote data/pyq-coverage.json');