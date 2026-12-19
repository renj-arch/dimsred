#!/usr/bin/env node
/**
 * apply-fact-corrections.js — re-apply verified corrections on the deploy tree.
 *
 * data/fact-corrections.json is the durable record of verified fixes; the
 * expanders regenerate pages, so this runs on the final tree just before
 * publish to make sure each correction is present.
 *
 * IMPORTANT (2026-12): the old version did `html.split(quote).join(marked)`,
 * which wrapped EVERY occurrence of the quote — including occurrences that sat
 * inside an already-inserted correction (whose text often contains another
 * correction's quote). That nested spans inside spans and replicated the
 * correction text over and over, spilling visible garbage and eventually
 * breaking the surrounding HTML (the inline <script> then parsed as text).
 *
 * This version inserts exactly ONE correction, at the first occurrence of the
 * quote that is NOT inside an <svg> and NOT already inside a .model-fix span,
 * and it is idempotent (skips when the corrected text is already present).
 *
 *   node scripts/apply-fact-corrections.js            # cwd
 *   node scripts/apply-fact-corrections.js <dir>
 */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || '.');
const storePath = path.resolve(__dirname, '..', 'data', 'fact-corrections.json');

let store;
try { store = JSON.parse(fs.readFileSync(storePath, 'utf8')); }
catch (e) { console.log('apply-fact-corrections: no store yet — nothing to do'); process.exit(0); }

const list = Array.isArray(store.corrections) ? store.corrections : [];
let applied = 0, present = 0, missingFile = 0, quoteGone = 0;

function insideSvg(html, idx) {
  const s = html.lastIndexOf('<svg', idx), e = html.lastIndexOf('</svg>', idx);
  return s > e;
}
function insideModelFix(html, idx) {
  const o = html.lastIndexOf('<span class="model-fix"', idx);
  if (o < 0) return false;
  const c = html.lastIndexOf('</span>', idx);
  return o > c; // span still open at idx
}
function insideAttr(html, idx) {
  // Inside an HTML attribute value (alt="…", title="…", href="…"): the nearest
  // `="` opening comes after the nearest `>`. Wrapping a match there injected
  // <span> markup into alt/title and broke the page, so never wrap it there.
  return html.lastIndexOf('="', idx) > html.lastIndexOf('>', idx);
}
function firstSafeIndex(html, quote) {
  let from = 0, i;
  while ((i = html.indexOf(quote, from)) !== -1) {
    if (!insideSvg(html, i) && !insideModelFix(html, i) && !insideAttr(html, i)) return i;
    from = i + quote.length;
  }
  return -1;
}

for (const c of list) {
  if (!c || !c.file || !c.quote || !c.correction) continue;
  const p = path.join(root, c.file);
  if (!fs.existsSync(p)) { missingFile++; continue; }
  let html = fs.readFileSync(p, 'utf8');

  const safeCorrection = String(c.correction).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!safeCorrection) { quoteGone++; continue; }
  if (html.indexOf(safeCorrection) !== -1) { present++; continue; }

  const title = String(c.problem || 'Corrected after a fact check')
    .replace(/<[^>]*>/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\s+/g, ' ').trim();
  const passN = Math.max(1, Math.min(3, parseInt(c.passes, 10) || 1));
  const auditStyle = passN >= 2
    ? 'color:#f59e0b;border-bottom:2px solid #f59e0b'
    : 'color:#34d399;border-bottom:1px dotted #34d399';
  const marked = '<span class="model-fix" data-audit-pass="' + passN + '" style="' + auditStyle + '" ' +
    'title="' + title + '">' + safeCorrection + '</span>';

  const target = firstSafeIndex(html, c.quote);
  if (target < 0) { quoteGone++; continue; }
  const next = html.slice(0, target) + marked + html.slice(target + c.quote.length);
  if (next === html) { quoteGone++; continue; }
  fs.writeFileSync(p, next, 'utf8');
  applied++;
}

console.log('apply-fact-corrections: ' + list.length + ' recorded, ' + applied + ' applied, ' +
  present + ' already present, ' + quoteGone + ' quote no longer on the page, ' + missingFile + ' file missing');