#!/usr/bin/env node
'use strict';
// Restore pages that lost a content-baseline marker during cleanup passes.
//
// lesson-quality's cleanup steps (dedupe, model dedupe, question cleanup) once
// dropped the Chemistry and Biology sections of lesson-general-science.html,
// which failed the deploy's content-baseline guard for hours. If a page is
// missing a marker that exists in HEAD, the whole page is restored from HEAD
// (only that page; other pages keep their improvements).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BASE = path.join(ROOT, 'scripts', 'content-baseline.json');
if (!fs.existsSync(BASE)) {
  console.log('[baseline] no content-baseline.json');
  process.exit(0);
}
let pages;
try {
  const j = JSON.parse(fs.readFileSync(BASE, 'utf8'));
  pages = j.pages || [];
} catch (e) {
  console.log('[baseline] could not read baseline: ' + e.message);
  process.exit(0);
}

let restored = 0;
for (const p of pages) {
  const rel = String(p.path || '').replace(/\\/g, '/');
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const cur = fs.readFileSync(full, 'utf8');
  const markers = p.markers || [];
  const missing = markers.filter((m) => !cur.includes(m));
  if (!missing.length) continue;
  let head = '';
  try { head = execFileSync('git', ['show', 'HEAD:' + rel], { cwd: ROOT, maxBuffer: 1 << 28 }).toString(); } catch (e) { continue; }
  const lostInHead = missing.filter((m) => !head.includes(m));
  if (lostInHead.length) {
    console.log('[baseline] ' + rel + ' is missing markers that HEAD also lacks: ' + lostInHead.join(', '));
    continue;
  }
  try {
    execFileSync('git', ['checkout', 'HEAD', '--', rel], { cwd: ROOT });
    console.log('[baseline] restored ' + rel + ' (lost ' + missing.join(', ') + ')');
    restored++;
  } catch (e) {
    console.log('[baseline] failed to restore ' + rel + ': ' + e.message);
  }
}
console.log('[baseline] restored ' + restored + ' page(s)');
