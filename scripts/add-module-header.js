#!/usr/bin/env node
/*
 * add-module-header.js - give the stand-alone deep-dive lessons (root
 * lesson-*.html) the same module framing the chemistry/NEET modules use:
 * a kicker, an "Updated · N words · M sections" meta line, topic chips, a
 * Download PDF and Take Mock Test button, and the fact-check key. Body prose is
 * not touched; only a header block is inserted at the top of .lesson-body.
 *
 *   node scripts/add-module-header.js [--dry]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const MARK = '<!-- module-header -->';

const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

let changed = 0, scanned = 0;
for (const f of fs.readdirSync(ROOT).filter((x) => /^lesson-.*\.html$/.test(x))) {
  const p = path.join(ROOT, f);
  let s; try { s = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
  if (s.indexOf(MARK) >= 0) continue;
  const bodyIdx = s.indexOf('<div class="lesson-body"');
  if (bodyIdx < 0) continue;
  scanned++;
  const insertAt = s.indexOf('>', bodyIdx) + 1;
  if (insertAt <= 0) continue;

  const title = strip(((s.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]) || ((s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]) || f);
  const desc = strip(((s.match(/<meta name="description" content="([^"]*)"/i) || [])[1]) || '');
  const bodyText = strip(s.slice(insertAt));
  const words = bodyText.split(/\s+/).filter(Boolean).length;
  const headings = [];
  const re = /<h2[^>]*>([\s\S]*?)<\/h2>/gi; let m;
  while ((m = re.exec(s)) && headings.length < 8) { const t = strip(m[1]); if (t) headings.push(t); }
  const updated = ((s.match(/data-updated="(\d{4}-\d{2}-\d{2})"/) || [])[1]) || new Date().toISOString().slice(0, 10);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const um = /^(\d{4})-(\d{2})-(\d{2})$/.exec(updated);
  const updatedLabel = um ? (Number(um[3]) + ' ' + MON[Number(um[2]) - 1] + ' ' + um[1]) : updated;

  const chips = headings.slice(0, 6).map((h) => '<span style="display:inline-block;padding:4px 12px;border:1px solid rgba(255,255,255,.12);border-radius:100px;font-size:.78em;margin:4px 6px 0 0;color:#c4b5fd">' + esc(h) + '</span>').join('');
  const header = MARK + '\n' +
    '<div class="module-head" style="background:linear-gradient(135deg,rgba(167,139,250,.08),rgba(52,211,153,.05));border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:16px 18px;margin:4px 0 18px">' +
    '<div style="font-size:.72em;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#a78bfa">Deep dive · ' + esc(title) + '</div>' +
    '<div style="color:#a1a1aa;font-size:.85em;margin-top:4px">Updated ' + esc(updatedLabel) + ' · ' + words.toLocaleString() + ' words · ' + headings.length + ' section' + (headings.length === 1 ? '' : 's') + '</div>' +
    (desc ? '<p style="color:#d4d4d8;font-size:.92em;margin:10px 0 4px">' + esc(desc) + '</p>' : '') +
    '<div style="margin:6px 0">' + chips + '</div>' +
    '<div style="margin-top:10px"><a href="javascript:window.print()" style="display:inline-block;padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.14);color:#e5e7eb;text-decoration:none;font-size:.85em;margin-right:8px">📄 Download PDF</a>' +
    '<a href="/mock-test.html" style="display:inline-block;padding:8px 14px;border-radius:8px;border:1px solid rgba(52,211,153,.4);color:#34d399;text-decoration:none;font-size:.85em">🎯 Take Mock Test</a></div>' +
    '<div style="margin-top:10px;font-size:.76em;color:#71717a">Fact-check key: <span style="color:#34d399">green dotted = corrected once</span> · <span style="color:#f59e0b">amber solid = re-audited / confirmed</span></div>' +
    '</div>\n';

  const out = s.slice(0, insertAt) + header + s.slice(insertAt);
  if (out !== s) {
    changed++;
    if (!DRY) fs.writeFileSync(p, out, 'utf8');
  }
}
console.log((DRY ? 'DRY: would add a module header to ' : 'added a module header to ') + changed + ' of ' + scanned + ' root lesson(s)');