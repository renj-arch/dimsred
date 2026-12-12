#!/usr/bin/env node
'use strict';
/**
 * audit-timeline.js — quantify the timeline's junk/undated problem.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data');

const JUNK = /^(list of|glossary of|outline of|index of|timeline of|characters? (in|of)|list of .* characters)/i;
const FICTION = /\b(gundam|spider-man|pokemon|naruto|anime|manga|fictional|marvel|dc comics|batman|avengers|final fantasy|kingdom hearts|star wars|harry potter)\b/i;
const YEAR = /\b(\d{1,4})\s*(BCE|BC|CE|AD)\b|\b(1\d{3}|20\d{2})\b/i;

const files = fs.readdirSync(DIR).filter((f) => /^timeline\.nodes\.\d+\.json$/.test(f)).sort();
console.log('shards:', files.length);

let total = 0, junk = 0, fiction = 0, undated = 0, dated = 0, datableFromText = 0;
const types = {};
const junkSamples = [];

for (const f of files) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { console.log('skip', f, e.message); continue; }
  const nodes = Array.isArray(j) ? j : (j.nodes || []);
  for (const n of nodes) {
    total++;
    types[n.type || '?'] = (types[n.type || '?'] || 0) + 1;
    const name = String(n.name || '');
    let isJunk = false;
    if (JUNK.test(name)) { junk++; isJunk = true; if (junkSamples.length < 12) junkSamples.push(name); }
    if (FICTION.test(name)) { fiction++; isJunk = true; }
    const hasDate = !!(n.span || n.era || n.year || (n.timebase && n.timebase !== 'undated'));
    if (hasDate) dated++;
    else {
      undated++;
      const txt = name + ' ' + String(n.desc || '') + ' ' + String(n.evDesc || '');
      if (YEAR.test(txt)) datableFromText++;
    }
  }
}

console.log('total nodes:', total);
console.log('types:', JSON.stringify(types));
console.log('dated:', dated, '| undated:', undated, '| of undated, year in text:', datableFromText);
console.log('junk (list/glossary/characters):', junk, '| fiction:', fiction);
console.log('junk samples:', junkSamples);