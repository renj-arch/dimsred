#!/usr/bin/env node
'use strict';
/*
 * requeue-stale-lessons.js — enqueue every lesson whose "updated" date has gone
 * stale, so the depth lane keeps refreshing ALL of them (not just a subset).
 *
 * A lesson page records data-updated="YYYY-MM-DD" (stamp-course-freshness). Any
 * lesson older than --days (default 3) or with no date is re-queued for
 * deep-rewrite. Hand-written (protected) lessons are skipped. Bounded by --max.
 *
 *   node scripts/requeue-stale-lessons.js --days 3 --max 40
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const QUEUE = path.join(ROOT, 'data', 'deep-rewrite-queue.json');
let handwritten = { isProtected: () => false };
try { handwritten = require('./lib/handwritten'); } catch (e) {}
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const DAYS = Math.max(0, parseInt(arg('days', '3'), 10) || 3);
const MAX = Math.max(1, parseInt(arg('max', '40'), 10) || 40);

function walk(dir, out) {
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.git') walk(f, out); }
    else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f);
  }
  return out;
}

const cutoff = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10);
let queue = [];
try { const j = JSON.parse(fs.readFileSync(QUEUE, 'utf8')); if (Array.isArray(j)) queue = j; } catch (e) {}
const have = new Set(queue.map((x) => String(x.file).replace(/\\/g, '/')));

const files = walk(ROOT, []);
const stale = [];
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  if (have.has(rel)) continue;
  if (handwritten.isProtected && handwritten.isProtected(rel)) continue;
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  const m = s.match(/data-updated="(\d{4}-\d{2}-\d{2})"/);
  const d = m ? m[1] : null;
  if (!d || d < cutoff) stale.push({ rel, d: d || 'none' });
}
stale.sort((a, b) => String(a.d).localeCompare(String(b.d)));
const add = stale.slice(0, MAX).map((x) => ({ file: x.rel, note: 'stale since ' + x.d }));
queue = queue.concat(add);
if (add.length) fs.writeFileSync(QUEUE, JSON.stringify(queue, null, 2) + '\n', 'utf8');
console.log('requeue-stale: ' + stale.length + ' stale lesson(s) (older than ' + cutoff + '), added ' + add.length + ', queue now ' + queue.length);
add.slice(0, 8).forEach((a) => console.log('  + ' + a.file));
console.log('LANE_QADD=' + add.length);