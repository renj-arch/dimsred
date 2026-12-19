#!/usr/bin/env node
'use strict';
/*
 * inject-audit-legend.js — add a one-line key to lesson pages that carry
 * fact-check corrections, so readers (and the owner) can tell a first-pass
 * correction from a re-audited/confirmed one:
 *   green dotted = corrected once
 *   amber solid  = re-audited / confirmed (2-3 audit passes or re-confirmed)
 *
 * Idempotent (marker: class="audit-legend"). Runs on the deploy tree.
 *   node scripts/inject-audit-legend.js [dir]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');

const LEGEND =
  '<p class="audit-legend" style="font-size:.8em;color:#9ca3af;margin:6px 0 14px;line-height:1.5">' +
  'Fact-check key: ' +
  '<span style="color:#34d399;border-bottom:1px dotted #34d399">green dotted = corrected once</span> · ' +
  '<span style="color:#f59e0b;border-bottom:2px solid #f59e0b">amber solid = re-audited / confirmed</span>' +
  '</p>';

function walk(d, out) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.github') continue;
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(f);
  }
  return out;
}

let n = 0;
for (const f of walk(ROOT, [])) {
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  if (s.indexOf('class="model-fix"') === -1) continue;
  if (s.indexOf('class="audit-legend"') !== -1) continue;
  const i = s.indexOf('<div class="lesson-body"');
  if (i === -1) continue;
  const gt = s.indexOf('>', i);
  if (gt === -1) continue;
  s = s.slice(0, gt + 1) + '\n' + LEGEND + s.slice(gt + 1);
  fs.writeFileSync(f, s, 'utf8');
  n++;
}
console.log('inject-audit-legend: ' + n + ' page(s)');