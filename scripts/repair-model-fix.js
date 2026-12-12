#!/usr/bin/env node
'use strict';
/*
 * repair-model-fix.js — remove the green .model-fix styling WITHOUT any
 * structural surgery.
 *
 * The previous implementation collapsed "corrupted" spans by replacing their
 * contents with tag-stripped text and deleting everything up to the next
 * </p>/</h3>/</li>. That heuristic was unsafe: it could delete the </div> that
 * closes .main (→ content spills into flex "columns") and the tags around the
 * inline lesson-watch <script> (→ the <script> is parsed as visible text and its
 * JS shatters into bogus elements). That is what "broke the pages".
 *
 * This version ONLY removes the <span class="model-fix" ...> OPENING tag. Every
 * byte of text and every other tag (including all closing tags) is left exactly
 * as-is, so it can never unbalance the document or break an inline script. A
 * stray </span> left behind is harmless — browsers ignore an unmatched close.
 *
 *   node scripts/repair-model-fix.js [--dry] [files...]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const FILES = process.argv.slice(2).filter((a) => !a.startsWith('--') && a.endsWith('.html'));
const OPEN = /<span\b[^>]*class="model-fix"[^>]*>/gi;

function repair(html) {
  const out = html.replace(OPEN, '');
  return { html: out, changed: out !== html };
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

// Only operate when run directly; export for the deploy chain / tests.
const list = FILES.length ? FILES.map((f) => path.resolve(ROOT, f)) : walk(ROOT, []);
let fixed = 0;
if (require.main === module) {
  list.forEach(function (f) {
    let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
    if (html.indexOf('class="model-fix"') === -1) return;
    const r = repair(html);
    if (!r.changed) return;
    if (!DRY) fs.writeFileSync(f, r.html, 'utf8');
    fixed++;
  });
  console.log('repair-model-fix: ' + fixed + ' file(s)' + (DRY ? ' (dry)' : ''));
}

module.exports = { repair };