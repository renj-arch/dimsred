#!/usr/bin/env node
/*
 * build-merged-sources.js - which legacy archive rows are already covered by a
 * merged MCQ.
 *
 * A rewritten question names the facts it was built from in its `claims` field.
 * This collects those ids so the archive can hide a legacy row that has been
 * fully absorbed - without deleting it. Nothing is removed: the file keeps every
 * row, and if a rewrite is withdrawn the row simply shows again.
 *
 *   node scripts/build-merged-sources.js
 * -> data/merged-sources.json  { "<sourceId>": "<rewritten id>", ... }
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'questions', 'rewritten');
const OUT = path.join(ROOT, 'data', 'merged-sources.json');

const map = {};
let rewrites = 0, claims = 0;

function walkQuestions(doc, id) {
  for (const cat of Object.values(doc || {})) {
    for (const list of Object.values((cat && cat.subSubjects) || {})) {
      if (!Array.isArray(list)) continue;
      for (const q of list) {
        rewrites++;
        for (const c of q.claims || []) {
          const key = String(c).trim();
          if (!key) continue;
          if (!map[key]) map[key] = q.id || id;
          claims++;
        }
      }
    }
  }
}

try {
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    walkQuestions(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), f.replace(/\.json$/, ''));
  }
} catch { /* nothing rewritten yet */ }

fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), rewrites, claims, sources: map }, null, 2) + '\n');
console.log('merged-sources: ' + Object.keys(map).length + ' legacy row(s) absorbed by ' + rewrites + ' rewrite(s)');