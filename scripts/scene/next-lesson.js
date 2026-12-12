#!/usr/bin/env node
'use strict';
/**
 * next-lesson.js — the auto queue for scene videos.
 *
 * Prints the next UPSC lesson that has no rendered playlist yet, so the workflow
 * can grind through every lesson unattended, one per run, chaining onward.
 *
 *   node scripts/scene/next-lesson.js
 *   -> LESSON=upsc/course/.../lesson-x.html
 *      ID=<slug>
 *   or QUEUE_EMPTY
 *
 * "Done" = data/scenes/<slug>.playlist.json exists (the playlist was rendered).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const COURSE = path.join(ROOT, 'upsc', 'course');
const SCENES = path.join(ROOT, 'data', 'scenes');

function walk(dir, out) {
  out = out || [];
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
  }
  return out;
}
function slugify(rel) {
  return rel.replace(/^upsc\/course\//, '').replace(/\.html$/, '').replace(/[\\/]+/g, '-').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
}

const done = new Set();
try {
  for (const f of fs.readdirSync(SCENES)) if (f.endsWith('.playlist.json')) done.add(f.replace('.playlist.json', ''));
} catch (e) {}
// Lessons the fact gate rejected — skipped once, never retried by the queue.
try {
  const sk = JSON.parse(fs.readFileSync(path.join(SCENES, '_skipped.json'), 'utf8'));
  for (const k of Object.keys(sk)) done.add(k);
} catch (e) {}

const lessons = walk(COURSE)
  .map((p) => path.relative(ROOT, p).replace(/\\/g, '/'))
  .filter((rel) => !done.has(slugify(rel)))
  .sort();

if (!lessons.length) { console.log('QUEUE_EMPTY'); process.exit(0); }
const next = lessons[0];
console.log('LESSON=' + next);
console.log('ID=' + slugify(next));
console.log('REMAINING=' + lessons.length);
