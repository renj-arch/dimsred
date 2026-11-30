#!/usr/bin/env node
'use strict';
/**
 * build-scenes-page.js — a catalogue of generated film scenes (like cartoons).
 *
 * Reads every storyboard in data/films/<id>.json and writes scenes.html: per
 * film, its scenes with narration and shots, so the scenes the film lane
 * generates can be browsed on their own.
 *
 *   node scripts/build-scenes-page.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILMS = path.join(ROOT, 'data', 'films');
const OUT = path.join(ROOT, 'scenes.html');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function main() {
  const files = fs.existsSync(FILMS) ? fs.readdirSync(FILMS).filter((f) => f.endsWith('.json') && !/-(production|debates|sets|ledger)\.json$/.test(f)) : [];
  const films = [];
  for (const f of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(path.join(FILMS, f), 'utf8')); } catch (e) { continue; }
    if (!Array.isArray(j.scenes) || !j.scenes.length) continue;
    films.push(j);
  }
  films.sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const totalScenes = films.reduce((n, f) => n + f.scenes.length, 0);
  const cards = films.map((film) => {
    const scenes = film.scenes.map((s) => {
      const narr = (s.narration || []).map((n) => esc(n.text)).join(' ');
      const plates = Array.from(new Set((s.shots || []).map((sh) => sh.plate).filter(Boolean))).slice(0, 6);
      return '<li class="scene"><div class="sh"><b>' + esc(s.id) + '</b> ' + esc(s.title || '') + ' <span class="dur">' + (s.duration || 0) + 's</span></div>' +
        (s.purpose ? '<div class="purpose">' + esc(s.purpose) + '</div>' : '') +
        (narr ? '<div class="narr">' + narr + '</div>' : '') +
        (plates.length ? '<div class="plates">' + plates.map((p) => '<span class="plate">' + esc(p) + '</span>').join('') + '</div>' : '') +
        '</li>';
    }).join('');
    return '<article class="film"><h2>' + esc(film.title || film.id) + '</h2>' +
      '<p class="logline">' + esc(film.logline || '') + '</p>' +
      '<div class="meta"><span class="pill">' + film.scenes.length + ' scenes</span>' +
        '<span class="pill">' + esc(String(film.aspect || '16:9')) + '</span>' +
        '<span class="pill">' + esc(String(film.fps || '')) + ' fps</span>' +
        '<a href="watch.html?film=' + esc(film.topicId || film.id) + '">Watch →</a></div>' +
      '<ol class="scenes">' + scenes + '</ol></article>';
  }).join('');

  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Scene Library | vlymbooq films</title>' +
    '<meta name="description" content="Every scene generated for the vlymbooq films — narration and shots, film by film.">' +
    '<link rel="icon" type="image/svg+xml" href="favicon.svg"><link rel="stylesheet" href="css/style.css">' +
    '<style>:root{--gold:#f5b301;--ink:#07070c;--panel:#101017;--line:rgba(255,255,255,.10);--muted:#a1a1aa}' +
    '*{box-sizing:border-box}body{background:var(--ink);color:#f6f6f8;font-family:Inter,\'Segoe UI\',system-ui,sans-serif;margin:0}' +
    'a{color:var(--gold);text-decoration:none}.wrap{max-width:1080px;margin:0 auto;padding:26px 20px 90px}' +
    '.nav{display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:.9em;color:var(--muted);margin-bottom:26px}' +
    '.nav a{color:var(--muted)}.nav a:hover{color:#fff}.nav .brand{font-weight:800;color:#fff}' +
    'h1{font-size:2em;margin:0 0 8px}.sub{color:var(--muted);max-width:760px;line-height:1.6;margin:0 0 24px}' +
    '.film{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px 22px;margin-bottom:22px}' +
    '.film h2{margin:0 0 6px;font-size:1.3em}.logline{color:#c9c9d2;margin:0 0 12px;line-height:1.5}' +
    '.meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}' +
    '.pill{font-size:.7em;font-weight:800;border-radius:999px;padding:3px 9px;background:rgba(245,179,1,.12);color:var(--gold)}' +
    '.scenes{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:12px}' +
    '.scene{border-top:1px solid var(--line);padding-top:12px}.sh b{color:var(--gold);margin-right:6px}.dur{color:var(--muted);font-size:.8em;margin-left:6px}' +
    '.purpose{color:#b7b7c2;font-size:.85em;margin:4px 0}.narr{color:#ececf1;font-size:.95em;line-height:1.5;margin:4px 0}' +
    '.plates{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.plate{font-size:.68em;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 6px}' +
    '</style></head><body><div class="wrap">' +
    '<div class="nav"><a class="brand" href="/">vlymbooq</a><a href="/films">Films</a><a href="/news">Wire</a><a href="/archive">Archive</a></div>' +
    '<h1>Scene Library</h1>' +
    '<p class="sub">Every scene the film lane has generated — ' + totalScenes + ' scenes across ' + films.length + ' films. Each scene shows its narration and the plates it draws.</p>' +
    (cards || '<div class="film">No scenes yet. The film lane is authoring storyboards from the news wire.</div>') +
    '</div></body></html>\n';

  fs.writeFileSync(OUT, html, 'utf8');
  console.log('scene library: ' + films.length + ' film(s), ' + totalScenes + ' scene(s) -> ' + path.relative(ROOT, OUT));
}

main();