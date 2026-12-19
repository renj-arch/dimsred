#!/usr/bin/env node
'use strict';
/**
 * rework-timeline.js — clean the timeline so it is a chronology, not a wiki dump.
 *
 *  - drops list/glossary/character/fiction junk,
 *  - classifies each node into a real category (battle, war, treaty, dynasty,
 *    movement, disease, scheme, person, place, org, event, ...),
 *  - marks nodes that belong on the dated axis (`axis:true`) vs a concepts shelf,
 *  - keeps undated items but flags them (`timebase:'undated'`) instead of giving
 *    them a fake 4000 BC position.
 *
 * Writes data/timeline.clean.<i>.json per input shard + data/timeline-clean.json
 * (summary) and updates data/timeline.json with cleanParts.
 *
 *   node scripts/rework-timeline.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data');

const JUNK = /^(list of|glossary of|outline of|index of|timeline of|characters? (in|of))/i;
const FICTION = /\b(gundam|spider-man|pokemon|naruto|anime|manga|fictional|marvel|dc comics|batman|avengers|final fantasy|kingdom hearts|star wars|harry potter)\b/i;
const YEAR = /\b(\d{1,4})\s*(BCE|BC|CE|AD)\b|\b(1\d{3}|20\d{2})\b/i;

const RULES = [
  ['battle', /\b(battle|siege|conquest|invasion|raid)s? of\b|\bbattle of\b/i],
  ['war', /\b(war|conflict|revolt|rebellion|uprising|revolution|mutiny|insurgency)\b/i],
  ['treaty', /\b(treaty|accord|pact|agreement|convention|peace of)\b/i],
  ['dynasty', /\b(dynasty|empire|kingdom|sultanate|caliphate|khanate|rulers of)\b/i],
  ['movement', /\b(movement|campaign|struggle|agitation|satyagraha)\b/i],
  ['disease', /\b(disease|epidemic|pandemic|plague|cholera|influenza|smallpox|fever|virus|outbreak)\b/i],
  ['scheme', /\b(scheme|yojana|mission|programme|program|act|bill|policy)\b/i],
];

function classify(n) {
  const name = String(n.name || '');
  for (const [cat, re] of RULES) if (re.test(name)) return cat;
  if (n.type === 'person') return 'person';
  if (n.type === 'place') return 'place';
  if (n.type === 'org') return 'org';
  if (n.type === 'scheme') return 'scheme';
  if (n.type === 'disease') return 'disease';
  if (n.type === 'event') return 'event';
  return 'concept';
}

function inferYear(n) {
  if (n.span || n.era || n.year) return true;
  const txt = String(n.name || '') + ' ' + String(n.desc || '') + ' ' + String(n.evDesc || '');
  return YEAR.test(txt);
}

const files = fs.readdirSync(DIR).filter((f) => /^timeline\.nodes\.\d+\.json$/.test(f)).sort();
let total = 0, junk = 0, fiction = 0, axis = 0, shelf = 0, undated = 0;
const cats = {};
let cleanParts = 0;

for (const f of files) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { console.log('skip', f, e.message); continue; }
  const nodes = Array.isArray(j) ? j : (j.nodes || []);
  const out = [];
  for (const n of nodes) {
    total++;
    const name = String(n.name || '');
    if (JUNK.test(name)) { junk++; continue; }
    if (FICTION.test(name)) { fiction++; continue; }
    const cat = classify(n);
    n.category = cat;
    n.type = cat;
    cats[cat] = (cats[cat] || 0) + 1;
    if (cat === 'concept') { n.axis = false; shelf++; }
    else if (inferYear(n)) { n.axis = true; axis++; }
    else { n.axis = false; n.timebase = 'undated'; undated++; shelf++; }
    out.push(n);
  }
  const outName = f;
  fs.writeFileSync(path.join(DIR, outName), JSON.stringify(out) + '\n', 'utf8');
  cleanParts++;
  console.log(f, '->', outName, '(' + out.length + ' kept)');
}

const metaPath = path.join(DIR, 'timeline.json');
let meta = {};
try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch (e) {}
meta.cleanGeneratedAt = new Date().toISOString();
meta.cleanStats = { total, junk, fiction, axis, shelf, undated, categories: cats };
delete meta.cleanParts;
fs.writeFileSync(metaPath, JSON.stringify(meta) + '\n', 'utf8');
fs.writeFileSync(path.join(DIR, 'timeline-clean.json'), JSON.stringify({ generatedAt: meta.cleanGeneratedAt, total, junk, fiction, axis, shelf, undated, categories: cats }, null, 1) + '\n', 'utf8');

console.log('total', total, '| junk dropped', junk + fiction, '| on axis', axis, '| shelf', shelf, '| undated', undated);
console.log('categories', JSON.stringify(cats));