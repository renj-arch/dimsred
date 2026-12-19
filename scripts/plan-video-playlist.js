#!/usr/bin/env node
/*
 * plan-video-playlist.js - turn the UPSC course into a part-by-part video
 * playlist, without rendering anything yet.
 *
 * One part = one section of a lesson (an <h2> or a numbered heading), targeted
 * at 60-90 seconds. That is the playlist the owner asked for: short parts that
 * explain one concept, continue where you left off, and can be rendered one at
 * a time by the video lane.
 *
 *   node scripts/plan-video-playlist.js            # whole UPSC course
 *   node scripts/plan-video-playlist.js --limit 10 # first ten lessons
 *
 * Writes data/lesson-videos.json:
 *   { lessons: [ { id, title, file, parts: [ { n, title, seconds, status } ] } ] }
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'lesson-videos.json');
const COURSE = path.join(ROOT, 'upsc', 'course');
const LIMIT = Math.max(1, parseInt(arg('limit', '0'), 10) || 0);
const WORDS_PER_SECOND = 2.4; // narration pace used by the renderer

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

function walk(dir, out) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
  }
  return out;
}

function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
}

function planLesson(file) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const title = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, rel])[1]).trim();

  // Walk the headings in order and count the words under each, so a part's
  // length is the prose it has to explain, not a guess.
  const parts = [];
  const re = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const marks = [];
  let m;
  while ((m = re.exec(html))) marks.push({ index: m.index, end: re.lastIndex, level: Number(m[1]), title: strip(m[2]).trim() });
  for (let i = 0; i < marks.length; i++) {
    const from = marks[i].end;
    const to = i + 1 < marks.length ? marks[i + 1].index : html.length;
    const words = strip(html.slice(from, to)).split(/\s+/).filter(Boolean).length;
    if (!marks[i].title || marks[i].title.length < 4) continue;
    if (words < 40) continue;                       // a bare sub-heading, not a concept
    parts.push({
      n: parts.length + 1,
      title: marks[i].title.slice(0, 90),
      words,
      seconds: Math.min(180, Math.max(45, Math.round(words / WORDS_PER_SECOND))),
      status: 'planned',
    });
  }
  return { id: rel.replace(/^upsc\/course\//, '').replace(/\.html$/, '').replace(/^(.+)\/lesson-/, '$1/'), title, file: rel, parts };
}

const files = walk(COURSE, []).sort();
const lessons = [];
for (const f of files) {
  if (LIMIT && lessons.length >= LIMIT) break;
  try {
    const l = planLesson(f);
    if (l.parts.length) lessons.push(l);
  } catch (e) { console.error('skip', f, e.message); }
}

const parts = lessons.reduce((n, l) => n + l.parts.length, 0);
const seconds = lessons.reduce((n, l) => n + l.parts.reduce((s, p) => s + p.seconds, 0), 0);

const doc = {
  generatedAt: new Date().toISOString(),
  note: 'One part = one lesson section, 45-180s. status planned|rendered. The video lane renders one part per run and flips it to rendered.',
  lessons,
};
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log('playlist planned: ' + lessons.length + ' lesson(s), ' + parts + ' part(s), ' +
  (seconds / 3600).toFixed(1) + ' h of video -> ' + path.relative(ROOT, OUT));
if (lessons[0]) {
  console.log('example: ' + lessons[0].id + ' -> ' + lessons[0].parts.length + ' parts');
  lessons[0].parts.slice(0, 3).forEach((p) => console.log('  Part ' + p.n + '. ' + p.title + ' (' + p.seconds + 's)'));
}