#!/usr/bin/env node
'use strict';
/**
 * Keep math.html, physics.html, chemistry.html and biology.html self-updating.
 *
 * Scans science lesson files and adds any unlinked lesson to the right hub with
 * an appropriate tag (foundation/core/jee/applied/scientist/deep/frontier/etc).
 * Existing hub links are preserved; nothing is deleted.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const HUBS = { math: 'math.html', physics: 'physics.html', chemistry: 'chemistry.html', biology: 'biology.html' };

function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } }
function write(p, s) { fs.writeFileSync(p, s, 'utf8'); }
function esc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/\s+/g, ' ').trim(); }
function slugOf(href) { return href.replace(/^.*\/lesson-/, '').replace(/\.html$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase(); }
function lessonMeta(href) {
  const html = read(path.join(ROOT, href));
  const titleM = /<title>([\s\S]*?)<\/title>/i.exec(html);
  let title = titleM ? titleM[1].replace(/&amp;/g, '&').replace(/\s*[—|-]\s*vlymbooq.*$/i, '').replace(/\s*\|\s*vlymbooq.*$/i, '').trim() : '';
  title = title.replace(/\s+[—-]\s+.*$/, '').trim() || slugOf(href).replace(/-/g, ' ');
  const descM = /<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i.exec(html);
  let desc = descM ? descM[1].replace(/&amp;/g, '&').trim() : '';
  if (!desc) {
    const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(html.replace(/<script[\s\S]*?<\/script>/gi, ''));
    desc = p ? p[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
  }
  desc = desc.slice(0, 140);
  const heads = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const subs = [...new Set(heads.map((h) => h.replace(/^\d+(\.\d+)*\s*/, '').slice(0, 42)))].slice(0, 4);
  return { title, desc, subs, text: (title + ' ' + desc + ' ' + heads.join(' ')).toLowerCase() };
}
function classify(text) {
  if (/\b(biology|cell|gene|genetic|evolution|ecology|ecosystem|plant|animal|microb|biotech|physiolog|botany|zoolog|protein|enzyme|virus|immun|organism|species|neuron|brain|medicine|health|dna|rna|biochem)\b/.test(text)) return 'biology';
  if (/\b(chemistry|chemical|molecule|atomic|bond|acid|base|reaction|organic|inorganic|polymer|electrochem|kinetic|catalys|stoichiometr|periodic|salt|electrolysis|thermochem)\b/.test(text)) return 'chemistry';
  if (/\b(physics|mechanics|quantum|relativity|electromagnet|optic|thermodynamic|statistical|nuclear|particle|astrophys|cosmolog|string theory|gravity|plasma|condensed|fluid|wave|acoustic|magnet|laser|photonic|semiconductor|superconduct)\b/.test(text)) return 'physics';
  return 'math';
}
function inferTag(hub, href, text) {
  if (hub === 'math') {
    if (/^jee\/course\/maths\//.test(href)) return 'jee';
    if (/\b(applied|finance|actuarial|optimization|data science|engineering|epidemiolog|computational|cryptograph|quantum computing|operations research)\b/.test(text)) return 'applied';
    if (/\b(foundation|introduction|basic|arithmetic|geometry)\b/.test(text)) return 'foundation';
    if (/\b(core|algebra|trigonometry|calculus|coordinate geometry|probability)\b/.test(text)) return 'core';
    return 'scientist';
  }
  if (hub === 'physics') {
    if (/^neet\//.test(href)) return 'neet';
    if (/^jee\//.test(href)) return 'jee';
    if (/\b(frontier|quantum gravity|string|quantum field|particle|condensed|cosmolog|astrophys|plasma|holograph|topological)\b/.test(text)) return 'frontier';
    if (/\b(modern|quantum|relativity|statistical)\b/.test(text)) return 'modern';
    if (/\b(advanced|field theory|general relativity)\b/.test(text)) return 'advanced';
    if (/\b(foundation|introduction|basic)\b/.test(text)) return 'foundation';
    return 'deep';
  }
  if (hub === 'chemistry') {
    if (/\b(organic)\b/.test(text)) return 'organic';
    if (/\b(inorganic|coordination|organometall)\b/.test(text)) return 'inorganic';
    if (/\b(analytical|spectroscop|chromatograph)\b/.test(text)) return 'analytical';
    if (/\b(physical|thermo|kinetic|electrochem|quantum)\b/.test(text)) return 'physical';
    return 'research';
  }
  if (/^neet\//.test(href)) return 'neet';
  if (/\b(research|frontier|recent|advances|genomics|crispr|synthetic biology|bioinformatics)\b/.test(text)) return 'research';
  return 'core';
}
function hrefsIn(s) {
  const out = new Set();
  for (const m of s.matchAll(/href\s*:\s*['"]([^'"]+)['"]/g)) out.add(m[1]);
  for (const m of s.matchAll(/href=["']([^"']*lesson-[^"']+\.html)["']/g)) out.add(m[1].replace(/^\.\//, ''));
  return out;
}
function scanFiles() {
  const out = [];
  for (const f of fs.readdirSync(ROOT)) if (/^lesson-.*\.html$/.test(f)) out.push(f);
  for (const dir of ['jee/course/maths', 'jee/course/physics', 'jee/course/chemistry', 'neet/course/physics', 'neet/course/chemistry', 'neet/course/biology']) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs)) if (/^lesson-.*\.html$/.test(f)) out.push(dir + '/' + f);
  }
  return out;
}
function addMath(s, items) {
  const start = s.indexOf('const topics = [');
  if (start < 0) return s;
  const end = s.indexOf('];', start);
  let before = s.slice(0, end).replace(/\s+$/, '');
  const entries = items.map((it) => `            {\n                id:'${it.id}', title:'${esc(it.title)}', icon:'🔬', color:'#818cf8',\n                subs:[${it.subs.map((x) => `'${esc(x)}'`).join(', ')}],\n                href:'${it.href}', tag:'${it.tag}'\n            }`).join(',\n');
  return before + ',\n' + entries + '\n        ' + s.slice(end);
}
function addPhysics(s, items) {
  const start = s.indexOf('const topics=[');
  if (start < 0) return s;
  const end = s.indexOf('];', start);
  let before = s.slice(0, end).replace(/\s+$/, '');
  const entries = items.map((it) => `{id:${JSON.stringify(it.id)},title:${JSON.stringify(it.title)},icon:"🔬",color:"#818cf8",subs:${JSON.stringify(it.subs)},href:${JSON.stringify(it.href)},tag:${JSON.stringify(it.tag)}}`).join(',');
  return before + ',' + entries + s.slice(end);
}
function addSection(s, hub, items) {
  if (!items.length) return s;
  const heading = { chemistry: 'More Chemistry Lessons', biology: 'More Biology Lessons' }[hub];
  const list = items.map((it) => `<li><strong>${it.title}</strong> — ${esc(it.desc || '')} <span class="tag">${it.tag}</span> <span class="tag"><a href="${it.href}">lesson</a></span></li>`).join('\n');
  const block = `\n<section id="auto-${hub}-lessons" style="max-width:1000px;margin:24px auto;padding:0 20px">\n<h2>${heading}</h2>\n<ul>\n${list}\n</ul>\n</section>\n`;
  const i = s.lastIndexOf('</body>');
  return i >= 0 ? s.slice(0, i) + block + s.slice(i) : s + block;
}

(function main() {
  const hubText = {};
  const linkedAny = new Set();
  for (const [k, f] of Object.entries(HUBS)) {
    hubText[k] = read(path.join(ROOT, f));
    for (const h of hrefsIn(hubText[k])) linkedAny.add(h);
  }
  const additions = { math: [], physics: [], chemistry: [], biology: [] };
  const missing = [];
  for (const href of scanFiles()) {
    if (linkedAny.has(href)) continue;
    const meta = lessonMeta(href);
    if (!meta.title) continue;
    const subject = classify(meta.text);
    const hub = HUBS[subject] ? subject : 'math';
    const tag = inferTag(hub, href, meta.text);
    additions[hub].push({ id: slugOf(href), href, title: meta.title, desc: meta.desc, subs: meta.subs.length ? meta.subs : [meta.title], tag });
  }
  // report hub links that point to missing files (do not delete)
  for (const [k, f] of Object.entries(HUBS)) for (const h of hrefsIn(hubText[k])) if (!fs.existsSync(path.join(ROOT, h))) missing.push(k + ':' + h);
  let changed = 0;
  for (const hub of Object.keys(HUBS)) {
    const items = additions[hub];
    if (!items.length) continue;
    let s = hubText[hub];
    if (hub === 'math') s = addMath(s, items);
    else if (hub === 'physics') s = addPhysics(s, items);
    else s = addSection(s, hub, items);
    write(path.join(ROOT, HUBS[hub]), s);
    changed++;
    console.log('sync-science-hubs: added ' + items.length + ' lesson(s) to ' + HUBS[hub] + ': ' + items.map((x) => x.href + ' [' + x.tag + ']').join(', '));
  }
  if (missing.length) console.log('sync-science-hubs: hub links still missing files: ' + missing.join(', '));
  if (!changed) console.log('sync-science-hubs: all science lessons already linked');
})();
