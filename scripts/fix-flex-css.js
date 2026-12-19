#!/usr/bin/env node
'use strict';
/*
 * fix-flex-css.js — make the lesson two-column layout immune to content that
 * spills out of .main.
 *
 * The flex layout turned every spilled sibling (<p>, <h3>, <figure>) into its
 * own ~2-inch column because .flex-row is display:flex and lays ALL children
 * in a row. Switch to CSS grid: .side is column 1, .main is column 2, and any
 * other child spans both columns and stacks full-width. Even if the parser
 * mis-nests content (unclosed tags), the page can never collapse into columns.
 *
 *   node scripts/fix-flex-css.js [--dry] [files...]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const FILES = process.argv.slice(2).filter((a) => !a.startsWith('--') && a.endsWith('.html'));

function patch(html) {
  let changed = false;
  const rep = (from, to, re) => {
    if (re ? re.test(html) : html.indexOf(from) !== -1) {
      html = re ? html.replace(re, to) : html.split(from).join(to);
      changed = true;
    }
  };
  // 1) flex-row -> grid
  rep('.flex-row{display:flex;gap:24px}', '.flex-row{display:grid;grid-template-columns:220px minmax(0,1fr);gap:24px;align-items:start}');
  rep('.flex-row{display:flex;gap:24px}', '.flex-row{display:grid;grid-template-columns:220px minmax(0,1fr);gap:24px;align-items:start}');
  // generic: any `.flex-row{display:flex;...gap:...}` variant
  if (/\.flex-row\{display:flex;[^}]*\}/.test(html) && html.indexOf('grid-template-columns:220px') === -1) {
    html = html.replace(/\.flex-row\{display:flex;([^}]*)\}/g, '.flex-row{display:grid;grid-template-columns:220px minmax(0,1fr);$1;align-items:start}');
    changed = true;
  }
  // 2) main / side column placement
  rep('.flex-row .main{flex:1;min-width:0}', '.flex-row .main{grid-column:2;min-width:0}');
  rep('.flex-row .side{width:220px;flex-shrink:0}', '.flex-row .side{grid-column:1;width:220px}');
  // 2b) typography: content can spill outside .lesson-body (parser), so apply the
  // lesson paragraph/list styling to every paragraph/li in the column too, so the
  // font/size is consistent across the whole page.
  rep('.lesson-body p{', '.main p,.lesson-body p{');
  rep('.lesson-body ul{', '.main ul,.lesson-body ul{');
  rep('.lesson-body li{', '.main li,.lesson-body li{');
  // 3) mobile: single column
  if (/@media\(max-width:768px\)\{\.flex-row\{flex-direction:column\}/.test(html)) {
    html = html.replace(/@media\(max-width:768px\)\{\.flex-row\{flex-direction:column\}/, '@media(max-width:768px){.flex-row{grid-template-columns:1fr}');
    changed = true;
  }
  // 4) add the safety net rule right after the .side rule (once)
  if (html.indexOf('.flex-row>*:not(.side):not(.main)') === -1) {
    const anchor = html.match(/\.flex-row \.side\{[^}]*\}/);
    if (anchor) {
      html = html.replace(anchor[0], anchor[0] + '.flex-row>*:not(.side):not(.main){grid-column:1 / -1;min-width:0}');
      changed = true;
    }
  }
  return { html, changed };
}

function walk(dir, out) {
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.github') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f);
  }
  return out;
}

const list = FILES.length ? FILES.map((f) => path.resolve(ROOT, f)) : walk(ROOT, []);
let n = 0;
for (const f of list) {
  let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  if (html.indexOf('flex-row') === -1) continue;
  const r = patch(html);
  if (!r.changed) continue;
  if (!DRY) fs.writeFileSync(f, r.html, 'utf8');
  n++;
}
console.log('fix-flex-css: ' + n + ' file(s) patched' + (DRY ? ' (dry)' : ''));
module.exports = { patch };