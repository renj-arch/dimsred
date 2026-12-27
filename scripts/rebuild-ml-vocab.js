#!/usr/bin/env node
/* Rebuild upsc/course/malayalam/vocab.html from data/ml-lexicon.json. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const LEX = path.join(ROOT, 'data', 'ml-lexicon.json');
const OUT = path.join(ROOT, 'upsc', 'course', 'malayalam', 'vocab.html');

const lex = JSON.parse(fs.readFileSync(LEX, 'utf8'));
const entries = (lex.entries || []).slice().sort((a, b) => a.ml.localeCompare(b.ml, 'ml'));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const rows = entries.map((e) =>
  '<tr><td lang="ml" style="font-size:1.25em;padding:6px 10px;border-bottom:1px solid #1f2937">' + esc(e.ml) + '</td>' +
  '<td style="padding:6px 10px;border-bottom:1px solid #1f2937">' + esc(e.en) + '</td>' +
  '<td style="padding:6px 10px;border-bottom:1px solid #1f2937;color:#9ca3af">' + esc((e.syn || []).join(', ')) + '</td></tr>').join('\n');

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Malayalam vocabulary — vlymbooq</title>' +
  '<meta name="description" content="Every Malayalam word glossed in the course, with English meaning and synonyms.">' +
  '<style>body{margin:0;background:#0a0a0b;color:#e5e7eb;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.6}' +
  '.wrap{max-width:900px;margin:0 auto;padding:32px 20px 80px}a{color:#93c5fd}h1{font-size:1.7em;margin:6px 0 4px}' +
  '.kicker{font-size:.75em;letter-spacing:.14em;text-transform:uppercase;color:#9ca3af}p{color:#9ca3af}' +
  'table{width:100%;border-collapse:collapse;font-size:.95em}th{text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af}' +
  'input{width:100%;max-width:420px;padding:9px 12px;margin:14px 0;border-radius:8px;border:1px solid #2a2a33;background:#111114;color:#eee}' +
  '</style></head><body><div class="wrap">' +
  '<div class="kicker">Malayalam · Paper A</div><h1>Vocabulary</h1>' +
  '<p>' + entries.length + ' words glossed so far. Hover any Malayalam word in a lesson to see its meaning; select several words to see each one. <a href="index.html">Back to the course</a></p>' +
  '<input id="q" placeholder="Search Malayalam, English or a synonym…">' +
  '<table><thead><tr><th>Malayalam</th><th>English</th><th>Synonyms / alternatives</th></tr></thead><tbody id="t">' + rows + '</tbody></table>' +
  '<script>(function(){var i=document.getElementById("q"),t=document.getElementById("t");if(!i||!t)return;i.addEventListener("input",function(){var q=i.value.toLowerCase();Array.prototype.forEach.call(t.rows,function(r){r.style.display=r.textContent.toLowerCase().indexOf(q)!==-1?"":"none";});});})();</script>' +
  '</div></body></html>\n';
fs.writeFileSync(OUT, html);
console.log('vocab.html: ' + entries.length + ' word(s)');