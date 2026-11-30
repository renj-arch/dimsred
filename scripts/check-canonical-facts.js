#!/usr/bin/env node
'use strict';
/**
 * check-canonical-facts.js — deterministic guard for hard facts.
 *
 * The model fact-audit has, more than once, "corrected" a right fact into a
 * wrong one (e.g. SEBI T+1 dates, DPDP section numbers). Those are not matters
 * of judgement, so they must not depend on a model. This checker reads
 * data/canonical-facts.json and fails if a forbidden string appears in a file,
 * or a required string is missing.
 *
 *   node scripts/check-canonical-facts.js
 *   node scripts/check-canonical-facts.js --json
 *
 * Exit 1 on any violation, so CI (fact-audit / selfcheck) goes red.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'canonical-facts.json');
const JSON_OUT = process.argv.includes('--json');

function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } }

function main() {
  const raw = read(FILE);
  if (!raw) { console.error('canonical-facts: missing ' + FILE); process.exitCode = 1; return; }
  let spec;
  try { spec = JSON.parse(raw); } catch (e) { console.error('canonical-facts: bad JSON: ' + e.message); process.exitCode = 1; return; }

  const facts = Array.isArray(spec.facts) ? spec.facts : [];
  const problems = [];
  let checked = 0;

  for (const f of facts) {
    if (!f || !f.file) continue;
    const p = path.join(ROOT, f.file);
    const text = read(p);
    if (text == null) { problems.push({ id: f.id, file: f.file, kind: 'missing-file' }); continue; }
    checked++;
    for (const bad of (f.mustNot || [])) {
      if (bad && text.indexOf(bad) !== -1) problems.push({ id: f.id, file: f.file, kind: 'forbidden', value: bad, source: f.source });
    }
    for (const good of (f.must || [])) {
      if (good && text.indexOf(good) === -1) problems.push({ id: f.id, file: f.file, kind: 'missing-required', value: good, source: f.source });
    }
  }

  if (JSON_OUT) {
    console.log(JSON.stringify({ checked, problems }, null, 1));
  } else {
    for (const p of problems) {
      if (p.kind === 'forbidden') console.log('VIOLATION ' + p.id + ' — forbidden text still present in ' + p.file + ':\n   "' + p.value + '"' + (p.source ? '\n   source: ' + p.source : ''));
      else if (p.kind === 'missing-required') console.log('VIOLATION ' + p.id + ' — required text missing from ' + p.file + ':\n   "' + p.value + '"' + (p.source ? '\n   source: ' + p.source : ''));
      else console.log('VIOLATION ' + p.id + ' — file missing: ' + p.file);
    }
    console.log('canonical-facts: ' + checked + ' file(s) checked, ' + problems.length + ' problem(s)');
  }
  if (problems.length) process.exitCode = 1;
}

main();