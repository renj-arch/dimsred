#!/usr/bin/env node
/*
 * plan-videos.js - the playlist plan and its change tracker.
 *
 * A lesson is split into parts of 3-7 minutes. A part is a group of the
 * lesson's top-level sections; a section that is too long is split at its
 * subsections, one that is too short is merged with its neighbour. Each part
 * carries a hash of the text it covers, so when the expander changes any of its
 * sections the part is marked stale and re-enters the queue ahead of the
 * un-rendered backlog.
 *
 * Only fact-audit-clean lessons are planned: a video must not be made from text
 * the audit has not passed.
 *
 *   node scripts/plan-videos.js            # plan + reconcile
 *   node scripts/plan-videos.js --status   # counts only
 *
 * -> data/video-plan.json
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const COURSE = path.join(ROOT, 'upsc', 'course');
const STATE = path.join(ROOT, 'data', 'fact-audit-state.json');
const OUT = path.join(ROOT, 'data', 'video-plan.json');

const WPS = 2.4;                 // narration pace used by the renderer
const MIN_WORDS = 400;           // ~3 min
const MAX_WORDS = 1000;          // ~7 min
const STATUS_ONLY = process.argv.includes('--status');

function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}
function wc(s) { return String(s).split(/\s+/).filter((w) => /\w/.test(w)).length; }
function hash(s) { return crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16); }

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

function sections(html) {
  // h2 starts a section, h3 a subsection inside it.
  const re = /<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  const marks = [];
  let m;
  while ((m = re.exec(html))) marks.push({ at: m.index, end: re.lastIndex, level: Number(m[1]), title: strip(m[2]) });
  const out = [];
  for (let i = 0; i < marks.length; i++) {
    const s = marks[i];
    if (s.level !== 2) continue;
    const to = (marks.slice(i + 1).find((x) => x.level === 2) || { at: html.length }).at;
    const body = strip(html.slice(s.end, to));
    const subs = marks.filter((x) => x.level === 3 && x.at > s.at && x.at < to).map((x) => {
      const subTo = (marks.filter((y) => y.level === 3 && y.at > x.at && y.at < to)[0] || { at: to }).at;
      return { title: x.title, words: wc(strip(html.slice(x.end, subTo))) };
    });
    out.push({ title: s.title, words: wc(body), subs });
  }
  return out;
}

function group(secs) {
  const parts = [];
  let cur = [];
  const flush = () => { if (cur.length) { parts.push(cur); cur = []; } };
  for (const s of secs) {
    if (s.words > MAX_WORDS && s.subs.length > 1) {          // too long: split at subsections
      flush();
      for (const sub of s.subs) {
        if (sub.words > MAX_WORDS) { parts.push([{ title: s.title + ' — ' + sub.title, words: sub.words }]); continue; }
        const last = parts[parts.length - 1];
        if (last && last.length === 1 && last[0].words + sub.words <= MAX_WORDS && /—/.test(last[0].title)) {
          last[0].words += sub.words; last[0].title += ' · ' + sub.title;
        } else parts.push([{ title: s.title + ' — ' + sub.title, words: sub.words }]);
      }
      continue;
    }
    cur.push(s);
    const words = cur.reduce((n, x) => n + x.words, 0);
    if (words >= MIN_WORDS) flush();
  }
  flush();
  return parts;
}

function main() {
  const state = readJson(STATE, { clean: {} });
  const clean = state.clean || {};
  const prev = readJson(OUT, { lessons: [] });
  const prevByKey = {};
  for (const l of prev.lessons || []) for (const p of l.parts || []) prevByKey[l.lesson + '#' + p.partId] = p;

  const lessons = [];
  let planned = 0, rendered = 0, stale = 0, skipped = 0;

  for (const file of walk(COURSE, []).sort()) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    if (clean[rel] !== true) { skipped++; continue; }
    let html;
    try { html = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const title = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, rel])[1]) || rel;
    const secs = sections(html).filter((s) => s.words >= 40);
    if (!secs.length) continue;
    const groups = group(secs);

    const parts = groups.map((g, i) => {
      const covered = g.map((s) => strip(s.title) + ' ' + s.words).join(' | ');
      const sectionHash = hash(covered + '|' + g.reduce((n, s) => n + s.words, 0));
      const words = g.reduce((n, s) => n + s.words, 0);
      const partId = (g[0].title || 'part').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || ('part-' + (i + 1));
      const before = prevByKey[rel + '#' + partId];
      let status = 'planned', renderedAt = null;
      if (before && before.status === 'rendered') {
        if (before.sectionHash === sectionHash) { status = 'rendered'; renderedAt = before.renderedAt || null; }
        else { status = 'stale'; renderedAt = before.renderedAt || null; }
      }
      if (status === 'planned') planned++; else if (status === 'rendered') rendered++; else stale++;
      return { partId, n: i + 1, title: g.map((s) => s.title).join(' · ').slice(0, 120), sections: g.map((s) => s.title), words, seconds: Math.min(420, Math.max(180, Math.round(words / WPS))), sectionHash, status, renderedAt };
    });

    lessons.push({ lesson: rel, title, parts });
  }

  const doc = {
    generatedAt: new Date().toISOString(),
    note: 'Part = 3-7 min video covering one or more lesson sections. sectionHash over the covered text; a mismatch flips a rendered part to stale so the loop re-renders it before the backlog.',
    totals: { lessons: lessons.length, parts: planned + rendered + stale, planned, rendered, stale, lessonsSkippedByAudit: skipped },
    lessons,
  };
  if (!STATUS_ONLY) fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
  console.log('video plan: ' + lessons.length + ' lesson(s), ' + doc.totals.parts + ' part(s) | planned ' + planned + ', rendered ' + rendered + ', stale ' + stale + ' | lessons skipped (not audit-clean): ' + skipped);
  console.log('LANE_DONE=0 LANE_REMAINING=' + (planned + stale));
}

main();