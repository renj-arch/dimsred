#!/usr/bin/env node
/*
 * fix-entity-double-encoding.js - decode HTML entities that were baked into
 * question text.
 *
 * A paper question reads "&#x27;123&#x27; means &#x27;bright sunny day&#x27;" on
 * the site: the apostrophes were escaped once too often, so the reader sees the
 * entity and - when the same string is embedded in a <script> block - the
 * escaping can break the page's JavaScript, which is the collapsing layout and
 * the dead "Show Answer" button.
 *
 * This decodes the common entities inside question, option, solution, fact and
 * explanation text only, never touching markup. Run on the deploy tree, and on
 * the committed data before a big ingest.
 *
 *   node scripts/fix-entity-double-encoding.js [root]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const TARGET_DIRS = [path.join(ROOT, 'papers-data'), path.join(ROOT, 'data', 'questions')];
const TEXT_KEYS = new Set(['text', 'q', 'question', 'options', 'opts', 'solution', 'answer', 'a', 'fact', 'explanation', 'hint', 'statements']);

const MAP = {
  '&#x27;': "'", '&#39;': "'", '&apos;': "'",
  '&#x22;': '"', '&quot;': '"',
  '&lt;': '<', '&gt;': '>',
  '&#x2F;': '/', '&#47;': '/',
  '&nbsp;': ' ',
};

function decode(s) {
  let out = String(s);
  for (const [k, v] of Object.entries(MAP)) out = out.split(k).join(v);
  return out;
}

function walkValue(v, key) {
  if (typeof v === 'string') {
    if (key && TEXT_KEYS.has(key) && /&#x?[0-9a-f]+;|&(quot|apos|lt|gt|nbsp);/i.test(v)) return decode(v);
    return v;
  }
  if (Array.isArray(v)) return v.map((x) => walkValue(x, key));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = walkValue(x, k);
    return out;
  }
  return v;
}

let files = 0, hits = 0;
for (const dir of TARGET_DIRS) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { continue; }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const p = path.join(dir, name);
    let raw;
    try { raw = fs.readFileSync(p, 'utf8'); } catch { continue; }
    if (!/&#x?[0-9a-f]+;|&(quot|apos|lt|gt|nbsp);/i.test(raw)) continue;
    let doc;
    try { doc = JSON.parse(raw); } catch { continue; }
    const before = JSON.stringify(doc);
    const after = JSON.stringify(walkValue(doc, null));
    if (after === before) continue;
    fs.writeFileSync(p, after + '\n');
    files++;
    hits += (before.match(/&#x27;|&#39;/g) || []).length;
  }
}
console.log('fix-entity-double-encoding: ' + files + ' file(s) decoded, ~' + hits + ' apostrophe entit(ies)');