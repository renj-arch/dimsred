#!/usr/bin/env node
'use strict';
/*
 * strip-model-leak.js — remove leaked model reasoning/instruction sentences that
 * the fallback model dropped into lesson prose:
 *   "Remove the duplicate sentence."  "This is a factual error."
 *   "according to the lesson?"  "Wait, ..."  "Let me re-check ..."
 * These are the model talking to itself, not study material. Sentence-level only,
 * so surrounding facts stay.
 *
 *   node scripts/strip-model-leak.js --dry
 *   node scripts/strip-model-leak.js [files...]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const FILES = process.argv.slice(2).filter((a) => !a.startsWith('--') && a.endsWith('.html'));

const LEAK = [
  /\bRemove the duplicate sentence\.?/gi,
  /\bThis is a factual error\.?/gi,
  /\baccording to the (?:lesson|passage)\s*\??/gi,
  /\bLet me (?:re-?check|recalculate|re-?read)[^.!?]*[.!?]/gi,
  /\bWait[, ]+[^.!?]*[.!?]/gi,
  /\bI (?:initially )?misread[^.!?]*[.!?]/gi,
  /\bthat doesn[’']?t match[^.!?]*[.!?]/gi,
  /\bI need to (?:correct|fix|re-?check)[^.!?]*[.!?]/gi
];

function stripLeak(html) {
  let before = html;
  // Operate on text nodes only: split by tags and clean the text between them,
  // so we never touch attributes or script/style.
  let out = '', last = 0, m;
  const re = /<[^>]+>/g;
  while ((m = re.exec(html)) !== null) {
    let text = html.slice(last, m.index);
    for (const pat of LEAK) text = text.replace(pat, ' ');
    out += text + m[0];
    last = m.index + m[0].length;
  }
  out += html.slice(last);
  return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,;])/g, '$1');
}
function walk(dir, o) {
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return o; }
  for (const e of es) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.git') walk(f, o); } else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) o.push(f); }
  return o;
}

const list = FILES.length ? FILES.map((f) => path.resolve(ROOT, f)) : walk(ROOT, []);
let fixed = 0;
list.forEach(function (f) {
  let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
  if (!/Remove the duplicate|This is a factual error|according to the lesson|Let me re|I misread|that doesn/i.test(html)) return;
  const out = stripLeak(html);
  if (out === html) return;
  if (!DRY) fs.writeFileSync(f, out, 'utf8');
  fixed++;
  console.log((DRY ? 'would ' : '') + 'stripped ' + path.relative(ROOT, f).replace(/\\/g, '/'));
});
console.log('strip-model-leak: ' + fixed + ' file(s)' + (DRY ? ' (dry)' : ''));