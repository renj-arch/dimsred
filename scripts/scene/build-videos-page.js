#!/usr/bin/env node
'use strict';
/**
 * build-videos-page.js — the live /videos page.
 *
 * Reads every data/scenes/<id>.playlist.json (the rendered 2D playlists) and
 * writes videos.html: a player for the continuous film + a part-by-part
 * playlist, captions, chapters, and the fact-audit badge. Self-contained (data
 * embedded) so it works as a static page with no fetch.
 *
 *   node scripts/scene/build-videos-page.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = path.join(ROOT, 'data', 'scenes');
const OUT = path.join(ROOT, 'videos.html');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function mmss(sec) { const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + String(s).padStart(2, '0'); }

function load() {
  if (!fs.existsSync(DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith('.playlist.json')) continue;
    let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { continue; }
    if (!j.parts || !j.parts.length) continue;
    const id = j.id || f.replace('.playlist.json', '');
    const full = 'media/scenes/' + id + '.mp4';
    const exists = fs.existsSync(path.join(ROOT, full));
    out.push({
      id, series: j.series || '', title: j.title || id,
      durationSec: j.durationSec || 0,
      factAudit: j.factAudit || null,
      captions: 'media/scenes/' + id + '/captions.vtt',
      chapters: 'media/scenes/' + id + '/chapters.txt',
      full, exists,
      parts: j.parts.map((p) => ({ n: p.n, topic: p.topic, duration: p.duration, file: p.file }))
    });
  }
  out.sort((a, b) => (a.series || a.title).localeCompare(b.series || b.title));
  return out;
}

const DATA = load();
const cards = DATA.map((p) => {
  const badge = p.factAudit
    ? (p.factAudit.eligible ? '<span class="badge ok">fact-checked</span>' : '<span class="badge warn">unverified</span>')
    : '';
  const parts = p.parts.map((x, i) =>
    '<li data-idx="' + i + '" data-src="' + esc(x.file) + '"><span class="n">' + String(x.n).padStart(2, '0') +
    '</span><span class="t">' + esc(x.topic) + '</span><span class="d">' + mmss(x.duration || 0) + '</span></li>').join('');
  return '<article class="pl" data-id="' + esc(p.id) + '">' +
    '<header><h2>' + esc(p.series || p.title) + '</h2>' + badge +
    '<div class="meta">' + p.parts.length + ' parts · ' + mmss(p.durationSec) + '</div></header>' +
    '<p class="tl">' + esc(p.title) + '</p>' +
    '<div class="player"><video id="v-' + esc(p.id) + '" controls preload="metadata" playsinline ' +
    'poster=""><source src="' + esc(p.full) + '" type="video/mp4">' +
    '<track kind="captions" src="' + esc(p.captions) + '" srclang="en" label="English" default></video></div>' +
    '<div class="bar"><button class="all" data-src="' + esc(p.full) + '">▶ Play all (' + mmss(p.durationSec) + ')</button>' +
    '<span class="now">now: continuous film</span></div>' +
    '<ol class="parts">' + parts + '</ol>' +
    '</article>';
}).join('\n');

const empty = DATA.length ? '' : '<p class="empty">No videos rendered yet.</p>';

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Videos · vlymbooq</title>
<style>
:root{--bg:#0b0b10;--panel:#14141b;--ink:#f4f4f5;--muted:#a1a1aa;--gold:#a9762f;--line:rgba(255,255,255,.09)}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font-family:'Segoe UI',system-ui,Arial,sans-serif;line-height:1.5}
.wrap{max-width:1040px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:34px;letter-spacing:-.02em;margin-bottom:6px}
.lede{color:var(--muted);margin-bottom:34px}
.pl{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:26px}
.pl header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:4px}
.pl h2{font-size:22px}
.pl .meta{color:var(--muted);font-size:13px;margin-left:auto}
.pl .tl{color:var(--muted);font-size:14px;margin-bottom:14px}
.badge{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:999px}
.badge.ok{background:rgba(52,211,153,.15);color:#34d399}
.badge.warn{background:rgba(251,191,36,.15);color:#fbbf24}
.player video{width:100%;border-radius:12px;background:#000;display:block}
.bar{display:flex;align-items:center;gap:14px;margin:12px 0}
button{cursor:pointer;border:1px solid var(--line);background:#1d1d26;color:var(--ink);border-radius:999px;padding:8px 16px;font-size:14px}
button:hover{background:#262633}
.now{color:var(--muted);font-size:13px}
.parts{list-style:none;display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto}
.parts li{display:flex;align-items:center;gap:12px;padding:9px 12px;border-radius:10px;cursor:pointer;border:1px solid transparent}
.parts li:hover{background:#1c1c25}
.parts li.playing{border-color:var(--gold);background:rgba(169,118,47,.08)}
.parts .n{color:var(--gold);font-weight:700;font-size:13px;width:26px}
.parts .t{flex:1;font-size:14px}
.parts .d{color:var(--muted);font-size:12px}
.empty{color:var(--muted)}
footer{margin-top:40px;color:var(--muted);font-size:13px}
a{color:var(--gold)}
</style></head><body><div class="wrap">
<h1>Videos</h1>
<p class="lede">2D hand-drawn explainers, built from the lesson text and its own diagrams. Watch the continuous film or step through the parts.</p>
${cards}${empty}
<footer>© vlymbooq · <a href="index.html">home</a></footer>
</div>
<script>
document.querySelectorAll('.pl').forEach(function(pl){
  var v=pl.querySelector('video'), now=pl.querySelector('.now'), list=pl.querySelectorAll('.parts li');
  function play(src,label){ v.src=src; v.play(); if(label) now.textContent='now: '+label; }
  pl.querySelectorAll('.all').forEach(function(b){ b.onclick=function(){ play(b.dataset.src,'continuous film'); mark(-1); }; });
  list.forEach(function(li){ li.onclick=function(){ play(li.dataset.src, li.querySelector('.t').textContent); mark(+li.dataset.idx); }; });
  function mark(i){ list.forEach(function(x,j){ x.classList.toggle('playing', j===i); }); }
});
</script></body></html>`;

fs.writeFileSync(OUT, html);
console.log('wrote videos.html: ' + DATA.length + ' playlist(s), ' + DATA.reduce((n, p) => n + p.parts.length, 0) + ' parts');
