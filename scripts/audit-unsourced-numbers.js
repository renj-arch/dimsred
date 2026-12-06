#!/usr/bin/env node
/*
 * audit-unsourced-numbers.js - the audit's blind spot: invented precision.
 *
 * The fact audit catches claims it can identify as wrong (a date, an article
 * number, an attribution). It cannot catch "42 patent filings" or "a corpus of
 * ₹120 crore" - nothing in the text contradicts them, and there is no source
 * row to check them against. This scans for precise quantities and reports the
 * ones with no backing, so a lesson cannot quietly acquire fabricated statistics.
 *
 * It does not delete anything. It writes data/unsourced-numbers.json and prints
 * the worst offenders, which the fact lanes then correct or soften.
 *
 *   node scripts/audit-unsourced-numbers.js            # report
 *   node scripts/audit-unsourced-numbers.js --top 20
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'unsourced-numbers.json');
const COURSE = path.join(ROOT, 'upsc', 'course');
const TOP = parseInt((process.argv[process.argv.indexOf('--top') + 1] || '15'), 10) || 15;

// Quantities that read as precise and are easy to invent. Deliberately narrow:
// years, article numbers and constitutional counts are excluded because they
// are checked elsewhere.
const PATTERNS = [
  { kind: 'money', re: /(?:₹|Rs\.?\s*)\s?\d[\d,]*(?:\.\d+)?\s*(?:crore|lakh|lakhs|million|billion)/gi },
  { kind: 'percent', re: /\b\d{1,3}(?:\.\d+)?\s?(?:%|per\s?cent)\b/gi },
  { kind: 'count-people', re: /\b\d{1,3}(?:,\d{3})+\s+(?:students|people|persons|workers|farmers|households)\b/gi },
  { kind: 'count-things', re: /\b\d{1,3}(?:,\d{3})?\s+(?:patents?|filings?|campuses|institutes?|colleges?|courses?|programmes?|projects?)\b/gi },
];

function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
}

function walk(dir, out) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
  }
  return out;
}

const rows = [];
for (const file of walk(COURSE, [])) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = strip(fs.readFileSync(file, 'utf8'));
  const found = [];
  for (const p of PATTERNS) {
    for (const m of text.matchAll(p.re)) {
      const at = m.index || 0;
      found.push({ kind: p.kind, value: m[0].trim(), context: text.slice(Math.max(0, at - 90), at + 90).trim() });
    }
  }
  if (found.length) rows.push({ lesson: rel, count: found.length, examples: found.slice(0, 4) });
}

rows.sort((a, b) => b.count - a.count);
const total = rows.reduce((n, r) => n + r.count, 0);
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), note: 'Precise quantities with no source row. The fact audit cannot judge these; they need a source or softening.', total, lessons: rows.length, rows }, null, 1) + '\n');

console.log('precise quantities found: ' + total + ' across ' + rows.length + ' lesson(s)');
for (const r of rows.slice(0, TOP)) {
  console.log('  ' + String(r.count).padStart(3) + '  ' + r.lesson);
  for (const e of r.examples.slice(0, 2)) console.log('        [' + e.kind + '] ' + e.value);
}
console.log('report: data/unsourced-numbers.json');