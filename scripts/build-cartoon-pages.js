#!/usr/bin/env node
'use strict';
/**
 * build-cartoon-pages.js — give every passage cartoon its own page and a hub.
 *
 * Cartoons live as inline SVG inside lessons (floated beside the passage), so
 * there is no image file to link to. This writes:
 *   cartoons/<id>.html   one page per cartoon (full-size SVG + lesson link)
 *   cartoons/index.html  a grid of every cartoon
 *
 *   node scripts/build-cartoon-pages.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'cartoons');

function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

function lessons() {
  const out = [];
  (function walk(dir) {
    let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of es) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
    }
  })(path.join(ROOT, 'upsc', 'course'));
  return out.sort();
}

const items = [];
for (const file of lessons()) {
  let html; try { html = fs.readFileSync(file, 'utf8'); } catch (e) { continue; }
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const clean = rel.replace(/\.html$/, '');
  const lessonTitle = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, ''])[1] || '').replace(/<[^>]+>/g, '').trim() || rel;
  const re = /<figure class="passage-cartoon" data-cartoon="([a-z0-9]+)">([\s\S]*?)<\/figure>/g;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1];
    const block = m[0];
    const svg = (block.match(/<svg[\s\S]*?<\/svg>/i) || [])[0];
    if (!svg) continue;
    const cap = ((block.match(/<figcaption>([\s\S]*?)<\/figcaption>/) || [, ''])[1] || '').replace(/<[^>]+>/g, '').trim();
    // nearest preceding heading
    const before = html.slice(0, m.index);
    const h = [...before.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/g)].pop();
    const heading = h ? h[1].replace(/<[^>]+>/g, '').trim() : cap;
    items.push({ id, svg, cap, heading, lessonTitle, clean });
  }
}

fs.mkdirSync(OUT, { recursive: true });
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | vlymbooq</title>
<link rel="stylesheet" href="/css/style.css">
<style>
body{background:#09090b;color:#fafafa;font-family:Inter,system-ui,sans-serif;margin:0}
.wrap{max-width:1000px;margin:0 auto;padding:24px}
a{color:#a78bfa;text-decoration:none}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:16px}
.card{background:#111113;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:10px;transition:border-color .2s}
.card:hover{border-color:#a78bfa}
.card .fr{background:#fbf7ec;border-radius:8px;padding:6px}
.card svg{width:100%;height:auto;display:block}
.card .t{font-size:.82em;color:#d4d4d8;margin:8px 2px 2px;line-height:1.35}
.card .l{font-size:.7em;color:#71717a;margin:0 2px 6px}
.hero{background:#fbf7ec;border-radius:12px;padding:14px;margin:16px 0}
.hero svg{width:100%;height:auto;display:block}
.meta{color:#a1a1aa;font-size:.85em;line-height:1.6}
h1{font-size:1.5em;margin:0 0 6px}
</style></head><body><div class="wrap">${body}</div></body></html>`;

for (const it of items) {
  const body = `<p><a href="/cartoons/">← All cartoons</a></p>
<h1>${esc(it.heading)}</h1>
<p class="meta">${esc(it.lessonTitle)} · <a href="/${esc(it.clean)}">Read the lesson →</a></p>
<div class="hero">${it.svg}</div>
<p class="meta">${esc(it.cap)}</p>`;
  fs.writeFileSync(path.join(OUT, it.id + '.html'), page('Cartoon: ' + it.heading, body), 'utf8');
}

// The hub used to inline every cartoon SVG: 10,717 of them made a 34.9 MB
// page, over Cloudflare's 25 MiB asset limit, so the deploy stripped it and
// /cartoons/ 404d while every individual cartoon page still worked. Show the
// newest 120 as cards and search the rest through a compact index (no SVG).
const MAX_CARDS = 120;
const recent = items.slice(-MAX_CARDS).reverse();
const cards = recent.map((it) => `<a class="card" href="/cartoons/${it.id}.html">
  <div class="fr">${it.svg}</div>
  <div class="t">${esc(it.heading)}</div>
  <div class="l">${esc(it.lessonTitle)}</div>
</a>`).join('\n');
const compact = items.map((it) => ({ i: it.id, h: it.heading, l: it.lessonTitle }));
try { fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(compact)); } catch (e) { /* best effort */ }

const index = `<h1>Passage Cartoons</h1>
<p class="meta">${items.length} mini editorial cartoons — one per UPSC passage. <a href="/upsc/course/">Browse the course →</a></p>
<input id="cq" placeholder="Search all ${items.length} cartoons by title or lesson…" style="width:100%;max-width:520px;padding:10px 12px;margin:0 0 14px;border-radius:8px;border:1px solid #2a2a33;background:#111114;color:#eee">
<div id="cres" class="grid"></div>
<h2 style="margin:26px 0 10px;font-size:1rem;color:#a1a1aa">Latest ${recent.length}</h2>
<div class="grid">${cards || '<p class="meta">No cartoons yet.</p>'}</div>
<script>
(function(){
  var all = ${JSON.stringify(compact)};
  var input = document.getElementById('cq');
  var res = document.getElementById('cres');
  if (!input || !res) return;
  input.addEventListener('input', function(){
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) { res.innerHTML = ''; return; }
    var hits = all.filter(function(c){ return (c.h + ' ' + c.l).toLowerCase().indexOf(q) !== -1; }).slice(0, 60);
    res.innerHTML = hits.length
      ? hits.map(function(c){ return '<a class="card" href="/cartoons/' + c.i + '.html"><div class="t">' + c.h.replace(/[<>&]/g,'') + '</div><div class="l">' + c.l.replace(/[<>&]/g,'') + '</div></a>'; }).join('')
      : '<p class="meta">No cartoon matches that.</p>';
  });
})();
</script>`;

fs.writeFileSync(path.join(OUT, 'index.html'), page('Passage Cartoons', index), 'utf8');
console.log('cartoon pages: ' + items.length + ' | hub: cartoons/index.html');