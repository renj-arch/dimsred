#!/usr/bin/env node
/**
 * requeue-deep-rewrite.js — keep a set of lessons converging on a depth target.
 *
 * deep-rewrite.js drains data/deep-rewrite-queue.json and then stops. UPSC
 * converges because expand-course re-targets its thin lessons every run; this
 * gives the same behaviour to lessons that live outside that model (the APFC
 * course), by re-arming the queue with any lesson still below the word target.
 *
 *   node scripts/requeue-deep-rewrite.js --dirs apfc/course --target 20000 --max 10
 */
'use strict';
const fs = require('fs');
const path = require('path');
const handwritten = require('./lib/handwritten');

const ROOT = path.resolve(__dirname, '..');
const QUEUE = path.join(ROOT, 'data', 'deep-rewrite-queue.json');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const DIRS = String(arg('dirs', 'apfc/course')).split(',').map((s) => s.trim()).filter(Boolean);
// Continuous mode (default for the lanes): no word target — every lesson is
// always a candidate, thinnest first. We cannot predict how much is enough.
const CONTINUOUS = process.argv.includes('--continuous');
const TARGET = CONTINUOUS ? Infinity : (parseInt(arg('target', '20000'), 10) || 20000);
const MAX = parseInt(arg('max', '10'), 10) || 10;

function walk(dir, out) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(full);
  }
  return out;
}
function words(html) {
  const i = html.indexOf('lesson-body');
  const body = i >= 0 ? html.slice(i) : html;
  const t = body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  return t.split(' ').filter(Boolean).length;
}

let queue = [];
try { const j = JSON.parse(fs.readFileSync(QUEUE, 'utf8')); if (Array.isArray(j)) queue = j; } catch (e) {}
const have = new Set(queue.map((x) => String(x.file).replace(/\\/g, '/')));

const thin = [];
for (const d of DIRS) {
  for (const f of walk(path.join(ROOT, d), [])) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    if (have.has(rel) || handwritten.isProtected(rel)) continue;
    let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    // Skip redirect stubs (the root-level lesson-*.html files just meta-refresh
    // to the real ga/quant/... page) and any tiny placeholder.
    if (html.length < 2000 || /http-equiv=["']refresh["']/i.test(html)) continue;
    const w = words(html);
    if (w < TARGET) thin.push({ file: rel, words: w });
  }
}
thin.sort((a, b) => a.words - b.words);
const add = thin.slice(0, MAX).map((t) => ({ file: t.file, note: t.words + ' words, below ' + TARGET }));
queue = queue.concat(add);
if (add.length) fs.writeFileSync(QUEUE, JSON.stringify(queue, null, 2) + '\n', 'utf8');
console.log('requeue-deep-rewrite: ' + thin.length + ' thin in [' + DIRS.join(', ') + '], added ' + add.length + ', queue now ' + queue.length);
add.forEach((a) => console.log('  + ' + a.file));
console.log('LANE_QADD=' + add.length);
