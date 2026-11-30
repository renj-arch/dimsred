#!/usr/bin/env node
'use strict';
/**
 * audit-archive.js — quality/fact audit for the GK archive.
 *
 * The archive is built from Wikipedia facts (every item carries source:"Wiki")
 * and its categorising drifts (e.g. a fact about Rome filed under Accounting >
 * Actuary). This audits every item and reports, deterministically:
 *
 *   - duplicates (same fact/question served twice)
 *   - topic-mismatch (the sub-subject does not appear in the fact/question)
 *   - wiki-list / encyclopaedic filler ("List of ...", "Economy of ...")
 *   - obscure-institution trivia (universities/schools/institutes)
 *   - missing answer / fact / question
 *   - source distribution
 *
 *   node scripts/audit-archive.js            # summary + data/archive-audit.json
 *   node scripts/audit-archive.js --json     # machine-readable
 *   node scripts/audit-archive.js --limit 50 # only first N categories (fast)
 *
 * Exit code is 0 (a report, not a gate), unless --strict is passed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const CURATED_INDEX = path.join(ROOT, 'data', 'questions', 'curated-cat-index.json');
const LEGACY_INDEX = path.join(ROOT, 'data', 'questions', 'archive-cat-index.json');
const OUT = path.join(ROOT, 'data', 'archive-audit.json');

const args = process.argv.slice(2);
const has = (n) => args.includes('--' + n);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const LIMIT = parseInt(arg('limit', '0'), 10) || 0;
const STRICT = has('strict');
const INDEX = path.resolve(ROOT, arg('index', fs.existsSync(CURATED_INDEX) ? 'data/questions/curated-cat-index.json' : 'data/questions/archive-cat-index.json'));

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hash = (s) => crypto.createHash('sha1').update(norm(s)).digest('hex').slice(0, 16);

const RE = {
  wikiList: /^(list of|economy of|science and technology in|education in|history of|geography of|culture of|outline of|index of|timeline of|politics of|demographics of|transport in|tourism in)\b/i,
  institution: /\b(university|college|institute|academy|laboratory|school of|polytechnic)\b/i,
  census: /\b(census|population of|district of|village in|tehsil|taluk)\b/i,
  award: /\b(awarded|recipient|laureate|winner of|medal)\b/i,
};

function main() {
  const idx = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
  const cats = Array.isArray(idx) ? idx : (idx.categories || []);
  const list = LIMIT ? cats.slice(0, LIMIT) : cats;

  const seen = new Map();
  const byFlag = {};
  const byCat = {};
  const samples = [];
  let total = 0, flagged = 0, files = 0, missingFiles = 0;
  const sources = {};

  const flag = (item, cat, subj, ss, f, detail) => {
    byFlag[f] = (byFlag[f] || 0) + 1;
    if (!byCat[cat]) byCat[cat] = {};
    byCat[cat][f] = (byCat[cat][f] || 0) + 1;
    if (samples.length < 200) samples.push({ file: cat, subSubject: ss, flag: f, detail: detail || '', q: String(item.question || '').slice(0, 140), a: String(item.answer || '').slice(0, 60) });
  };

  for (const c of list) {
    const fileList = Array.isArray(c.file) ? c.file : [c.file];
    for (const one of fileList) {
      const fp = path.join(ROOT, one);
      if (!fs.existsSync(fp)) { missingFiles++; continue; }
      files++;
      let data;
      try { data = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch (e) { missingFiles++; continue; }
      for (const catName of Object.keys(data)) {
        const cat = data[catName];
        const subSubjects = (cat && cat.subSubjects) || {};
        for (const ss of Object.keys(subSubjects)) {
          const arr = subSubjects[ss];
          if (!Array.isArray(arr)) continue;
          for (const item of arr) {
            total++;
            sources[item.source || '(none)'] = (sources[item.source || '(none)'] || 0) + 1;
            const q = String(item.question || ''), fact = String(item.fact || ''), ans = String(item.answer || '');
            let bad = 0;
            if (!q.trim()) { flag(item, catName, '', ss, 'missing-question'); bad++; }
            if (!ans.trim()) { flag(item, catName, '', ss, 'missing-answer'); bad++; }
            if (!fact.trim()) { flag(item, catName, '', ss, 'missing-fact'); bad++; }

            const key = hash(fact || q);
            if (seen.has(key)) { flag(item, catName, '', ss, 'duplicate', 'dup of ' + seen.get(key)); bad++; }
            else seen.set(key, catName + '>' + ss);

            const hay = norm(fact + ' ' + q);
            const subjKey = norm(ss);
            if (has('topic-check') && subjKey.length > 3 && hay && hay.indexOf(subjKey) === -1) { flag(item, catName, '', ss, 'topic-mismatch', ss); bad++; }

            if (RE.wikiList.test(fact)) { flag(item, catName, '', ss, 'wiki-list', fact.slice(0, 80)); bad++; }
            if (RE.institution.test(fact)) { flag(item, catName, '', ss, 'obscure-institution', fact.slice(0, 80)); bad++; }
            if (RE.census.test(fact)) { flag(item, catName, '', ss, 'census-filler', fact.slice(0, 80)); bad++; }

            if (bad) flagged++;
          }
        }
      }
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    categories: list.length, files, missingFiles, total, flagged,
    sources,
    byFlag,
    worstCategories: Object.entries(byCat)
      .map(([cat, f]) => ({ cat, flags: Object.values(f).reduce((a, b) => a + b, 0), detail: f }))
      .sort((a, b) => b.flags - a.flags).slice(0, 25),
    samples,
  };
  try { fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + '\n', 'utf8'); } catch (e) {}

  if (has('json')) { console.log(JSON.stringify(report, null, 1)); }
  else {
    console.log('archive audit: ' + total + ' items in ' + files + ' files (' + missingFiles + ' unreadable)');
    console.log('sources:', JSON.stringify(sources));
    console.log('flagged:', flagged, '(' + (total ? (100 * flagged / total).toFixed(1) : 0) + '%)');
    for (const [k, v] of Object.entries(byFlag).sort((a, b) => b[1] - a[1])) console.log('  ' + String(v).padStart(7), k);
    console.log('worst categories:');
    for (const w of report.worstCategories.slice(0, 12)) console.log('  ' + String(w.flags).padStart(6), w.cat);
    console.log('report: ' + path.relative(ROOT, OUT));
  }
  if (STRICT && flagged) process.exitCode = 1;
}

main();