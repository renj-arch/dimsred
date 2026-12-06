#!/usr/bin/env node
/*
 * build-index.js - the film catalogue the site reads.
 *
 * films.html used to hard-code its five films and fetch data/films/topic-bank
 * .json for "not built yet", but that bank is generated per run and was never
 * committed, so the section was always empty and a newly authored film never
 * appeared anywhere. This writes one small committed file the page can fetch:
 *
 *   data/films/index.json
 *     { generatedAt, films: [ { id, title, subtitle, logline, scenes, seconds,
 *                              sources, status, video } ], pending: [...] }
 *
 * `video` is the GitHub release asset URL when a release exists (the render
 * workflow publishes film-<id>-<quality>-<run>), otherwise null.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const FILMS = path.join(ROOT, 'data', 'films');
const SLATE = path.join(ROOT, 'data', 'film-slate.json');
const OUT = path.join(FILMS, 'index.json');
// The reader catalogue behind watch.html. A newly authored film is added here
// (without a preview) so the site lists it before the render finishes;
// film-preview-repair.yml fills in preview/master when the release exists.
const WATCH = path.join(ROOT, 'data', 'film-watch.json');
const SUFFIXES = /-(ledger|sets|debates|production)$/;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function seconds(film) {
  // Built duration lives on the edit track; the authored estimate is
  // targetDuration. Prefer the sum of scene durations, which is what renders.
  let total = 0;
  for (const scene of film.scenes || []) {
    const d = Number(scene.duration);
    if (Number.isFinite(d)) total += d;
  }
  if (!total && Number(film.targetDuration)) total = Number(film.targetDuration);
  return Math.round(total);
}

function list() {
  if (!fs.existsSync(FILMS)) return [];
  const out = [];
  for (const name of fs.readdirSync(FILMS)) {
    if (!name.endsWith('.json') || name === 'index.json') continue;
    const id = name.replace(/\.json$/, '');
    if (SUFFIXES.test(id)) continue;
    const film = readJson(path.join(FILMS, name), null);
    if (!film || !Array.isArray(film.scenes) || !film.scenes.length) continue;
    out.push({
      id,
      topicId: film.topicId || id,
      title: film.title || id,
      subtitle: film.subtitle || '',
      logline: film.logline || '',
      scenes: film.scenes.length,
      seconds: seconds(film),
      sources: (film.sources || []).length,
      status: 'authored',
      video: film.video || null,
    });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

function pending(authoredIds) {
  const slate = readJson(SLATE, { topics: [] });
  const have = new Set(authoredIds || []);
  return (slate.topics || [])
    .filter((t) => ['research', 'storyboard', 'rendering'].includes(t.status))
    // A storyboard that is already authored is not "not built yet".
    .filter((t) => !have.has(t.id))
    .map((t) => ({
      id: t.id,
      title: t.title,
      category: t.category || 'topic',
      why: String(t.why || '').slice(0, 240),
      angle: String(t.angle || '').slice(0, 240),
      sources: (t.sources || []).length,
      status: t.status,
    }));
}

/*
 * Make sure every authored film is listed on watch.html. Existing entries are
 * left exactly as they are -- the render lanes own preview/master -- and a new
 * one is added in a "storyboard ready, render queued" state so the page never
 * pretends a film is watchable when it is not.
 */
function syncWatch(films) {
  const doc = readJson(WATCH, { films: [] });
  if (!doc || !Array.isArray(doc.films)) return 0;
  const have = new Set(doc.films.map((f) => f.id));
  let added = 0;
  for (const film of films) {
    if (have.has(film.id)) continue;
    doc.films.push({
      id: film.id,
      title: film.title,
      subtitle: film.subtitle || '',
      status: 'Storyboard ready \u2014 render queued',
      logline: film.logline || '',
      duration: film.seconds ? Math.max(1, Math.round(film.seconds / 60)) + ' min' : '',
      scenes: film.scenes,
      sources: film.sources,
      date: new Date().toISOString().slice(0, 10),
      preview: null,
      master: null,
      note: 'The sourced storyboard for this film has been authored and passed the ledger gate. The 3D render follows on the film lane; the preview appears here when it finishes.',
    });
    have.add(film.id);
    added++;
  }
  if (added) fs.writeFileSync(WATCH, JSON.stringify(doc, null, 2) + '\n');
  return added;
}

function build() {
  const films = list();
  const doc = {
    generatedAt: new Date().toISOString(),
    films,
    pending: pending(films.map((f) => f.id)),
  };
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');
  const added = syncWatch(films);
  console.log(`film index: ${doc.films.length} authored, ${doc.pending.length} pending` +
    (added ? `, ${added} added to the watch catalogue` : '') +
    ` -> ${path.relative(ROOT, OUT)}`);
  return doc;
}

if (require.main === module) build();

module.exports = { build, list, pending };