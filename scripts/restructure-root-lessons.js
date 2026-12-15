#!/usr/bin/env node
/*
 * restructure-root-lessons.js - give the standalone root lessons a readable
 * structure. They currently ship the entire article inside a single <p>, which
 * is why they look nothing like a course lesson. This splits long paragraphs at
 * sentence boundaries and inserts a breadcrumb above the body. Content is never
 * rewritten or dropped.
 *
 *   node scripts/restructure-root-lessons.js --dry
 *   node scripts/restructure-root-lessons.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const MIN_SPLIT = 1100; // only split genuinely wall-of-text paragraphs
const CHUNK_SENTENCES = 3;

function splitParagraphs(html) {
  return html.replace(/<p(\s[^>]*)?>([\s\S]*?)<\/p>/gi, function (whole, attrs, inner) {
    const text = inner.replace(/<[^>]+>/g, '');
    if (text.length < MIN_SPLIT) return whole;
    // Split on sentence end followed by whitespace, keeping inline tags intact.
    let parts = inner.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/);
    if (parts.length <= 1) {
      // Run-on sentence (one huge sentence with no full stops): break at clause
      // boundaries and group a few clauses per paragraph.
      const clauses = inner.split(/,\s+(?=[a-z(])/);
      if (clauses.length <= 2) return whole;
      parts = [];
      for (let i = 0; i < clauses.length; i += 3) {
        let chunk = clauses.slice(i, i + 3).join(', ');
        if (i + 3 < clauses.length) chunk += ',';
        parts.push(chunk);
      }
    }
    if (parts.length <= 1) return whole;
    const out = [];
    for (let i = 0; i < parts.length; i += CHUNK_SENTENCES) {
      out.push('<p' + (attrs || '') + '>' + parts.slice(i, i + CHUNK_SENTENCES).join(' ') + '</p>');
    }
    return out.join('\n');
  });
}

function breadcrumb(title) {
  return '<nav class="course-breadcrumb" style="font-size:.8em;color:#6b7280;margin:0 0 14px">' +
    '<a href="/index.html">Home</a> · <a href="/#exams">Exams</a> · <span>' + title + '</span></nav>';
}

let changed = 0, scanned = 0;
for (const f of fs.readdirSync(ROOT).filter((x) => /^lesson-.*\.html$/.test(x))) {
  const p = path.join(ROOT, f);
  let s;
  try { s = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
  scanned++;
  const t = (s.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || (s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || f;
  const title = String(t).replace(/<[^>]+>/g, '').replace(/\s*\|\s*vlymbooq\s*$/i, '').trim();
  const open = '<div class="lesson-body">';
  const oi = s.indexOf(open);
  if (oi < 0) continue;
  const start = oi + open.length;
  // find matching </div>
  const re = /<\/?div\b[^>]*>/gi; re.lastIndex = start;
  let depth = 1, m, close = -1;
  while ((m = re.exec(s))) { if (m[0].slice(0, 2) === '</') { depth--; if (!depth) { close = m.index; break; } } else depth++; }
  if (close < 0) continue;
  let body = s.slice(start, close);
  const fixed = splitParagraphs(body);
  let out = s;
  if (fixed !== body) {
    body = fixed;
    // Insert one breadcrumb at the top of the body if it has none yet.
    if (!/course-breadcrumb/.test(body)) body = breadcrumb(title) + body;
    out = s.slice(0, start) + body + s.slice(close);
  }
  if (out !== s) {
    changed++;
    if (!DRY) fs.writeFileSync(p, out, 'utf8');
  }
}
console.log((DRY ? 'DRY: would restructure ' : 'restructured ') + changed + ' of ' + scanned + ' root lesson(s)');