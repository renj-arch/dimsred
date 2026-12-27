#!/usr/bin/env node
/*
 * strip-videos.js - remove the lesson-video feature from the site.
 *
 * The owner does not want video lessons at all; the Films section stays. This
 * deletes the lecture-video page and removes every link to it, so a
 * regeneration by another lane cannot bring it back. Run on the deploy tree.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const REMOVE = ['lesson-videos.html', 'lecture-videos.html', 'lecture.html'];

let removed = 0, unlinked = 0;
for (const f of REMOVE) {
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) { fs.unlinkSync(p); removed++; }
}

function walk(dir) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', 'media', 'videos', 'out'].includes(e.name)) continue;
      walk(p);
    } else if (/\.html$/i.test(e.name)) {
      let s;
      try { s = fs.readFileSync(p, 'utf8'); } catch { continue; }
      if (!/lesson-videos/.test(s)) continue;
      const before = s;
      // Drop any anchor whose href points at the removed page.
      s = s.replace(/<a\b[^>]*href="[^"]*lesson-videos(?:\.html)?"[^>]*>[\s\S]*?<\/a>/gi, '');
      // Drop the "Lectures" and "Videos" nav entries. Films stay.
      s = s.replace(/<a\b[^>]*>[\s\S]{0,120}?(Lectures|Videos)[\s\S]{0,40}?<\/a>/gi, (m) => {
        if (/Films|Pictures|Gallery/i.test(m)) return m;
        unlinked++;
        return '';
      });
      if (s !== before) { fs.writeFileSync(p, s); unlinked++; }
    }
  }
}
walk(ROOT);
console.log('strip-videos: removed ' + removed + ' page(s), unlinked ' + unlinked + ' file(s)');