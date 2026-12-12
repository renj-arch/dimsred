#!/usr/bin/env node
'use strict';
/*
 * repair-model-fix.js — repair corrupted .model-fix spans.
 *
 * The fact-audit used to insert a correction inside an existing model-fix span,
 * producing nested green spans and a title="…<span…" quoting break that leaked
 * the correction text onto the page as visible repetition. Renesting/quoting is
 * too broken to rebuild, so a CORRUPTED span (nested, malformed title, or no
 * matching close) is UNWRAPPED to its plain, sentence-deduped text. Clean single
 * spans are left untouched (their green highlight survives).
 *
 *   node scripts/repair-model-fix.js --dry
 *   node scripts/repair-model-fix.js [path ...]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const FILES = process.argv.slice(2).filter((a) => !a.startsWith('--') && a.endsWith('.html'));

function stripTags(s) {
  return String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function dedupeSentences(t) {
  var parts = String(t).split(/(?<=[.!?])\s+/);
  var seen = {}, out = [];
  for (var k = 0; k < parts.length; k++) {
    var p = parts[k]; var key = p.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (key.length > 25) { if (seen[key]) continue; seen[key] = 1; }
    out.push(p);
  }
  return out.join(' ').trim();
}
function spanEnd(out, openEnd) {
  var depth = 1, j = openEnd + 1;
  while (j < out.length) {
    var no = out.indexOf('<span', j), nc = out.indexOf('</span>', j);
    if (nc < 0) return -1;
    if (no >= 0 && no < nc) { depth++; j = no + 5; } else { depth--; if (depth === 0) return nc; j = nc + 7; }
  }
  return -1;
}
function balanceTag(html, tag) {
  var stripped = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
  var re = new RegExp('<' + tag + '\\b|</' + tag + '>', 'gi'), open = 0, m;
  while ((m = re.exec(stripped)) !== null) { if (m[0].charAt(1) === '/') { if (open > 0) open--; } else open++; }
  if (open > 0) {
    var body = html.lastIndexOf('</body>');
    var closes = new Array(open + 1).join('</' + tag + '>');
    html = body >= 0 ? html.slice(0, body) + closes + html.slice(body) : html + closes;
    return { html: html, changed: true };
  }
  return { html: html, changed: false };
}
function balanceSpans(html) {
  // Drop stray </span> (no matching open) and close any unclosed <span> before
  // </body>, so an unwrap can never leave the layout mangled.
  var re = /<\/?span\b[^>]*>/gi, out = '', last = 0, stack = 0, m, changed = false;
  while ((m = re.exec(html)) !== null) {
    var tag = m[0];
    out += html.slice(last, m.index);
    if (tag.charAt(1) === '/') {
      if (stack > 0) { stack--; out += tag; } else { changed = true; }
    } else { stack++; out += tag; }
    last = m.index + tag.length;
  }
  out += html.slice(last);
  if (stack > 0) {
    var body = out.lastIndexOf('</body>');
    var closes = new Array(stack + 1).join('</span>');
    out = body >= 0 ? out.slice(0, body) + closes + out.slice(body) : out + closes;
    changed = true;
  }
  return { html: out, changed: changed };
}
function repair(html) {
  var out = html, from = 0, changed = false, guard = 0;
  while (guard++ < 800) {
    var i = out.indexOf('<span class="model-fix"', from);
    if (i < 0) break;
    var openEnd = out.indexOf('>', i);
    if (openEnd < 0) break;
    var openTag = out.slice(i, openEnd + 1);
    var closeStart = spanEnd(out, openEnd);
    var titleM = openTag.match(/title="([\s\S]*?)"/) || [];
    var title = titleM[1] || '';
    var inner = closeStart >= 0 ? out.slice(openEnd + 1, closeStart) : '';
    var corrupted = closeStart < 0 || inner.indexOf('class="model-fix"') !== -1 || /</.test(title) || title.length > 220;
    if (corrupted) {
      var end = closeStart >= 0 ? closeStart + 7 : (function () {
        var pe = out.indexOf('</p>', openEnd); if (pe < 0) pe = out.indexOf('</h3>', openEnd); if (pe < 0) pe = out.indexOf('</li>', openEnd);
        return pe < 0 ? openEnd : pe;
      })();
      var text = dedupeSentences(stripTags(out.slice(openEnd + 1, closeStart >= 0 ? closeStart : end)));
      out = out.slice(0, i) + text + out.slice(end);
      from = i + text.length; changed = true;
    } else {
      from = closeStart + 7;
    }
  }
  // Final sweep: any leftover `.">` tails from the old malformed titles.
  var swept = out.replace(/\.">\s*(?=[A-Z(])/g, '. ').replace(/\.">/g, ' ');
  if (swept !== out) { out = swept; changed = true; }
  var bal = balanceSpans(out);
  if (bal.changed) { out = bal.html; changed = true; }
  // Structural tags: an unbalanced <div> is what makes a page's content leak and
  // overlap. Append the missing closes just before </body>.
  var TAGS = ['div', 'section', 'p', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'th', 'details', 'strong', 'em', 'a'];
  for (var ti = 0; ti < TAGS.length; ti++) {
    var b = balanceTag(out, TAGS[ti]);
    if (b.changed) { out = b.html; changed = true; }
  }
  return { html: out, changed: changed };
}

function walk(dir, out) {
  var es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (var k = 0; k < es.length; k++) {
    var e = es[k], f = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.git') walk(f, out); }
    else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f);
  }
  return out;
}

var list = FILES.length ? FILES.map((f) => path.resolve(ROOT, f)) : walk(ROOT, []);
var fixed = 0, refused = 0;
function countStructure(s) { return (s.match(/<h[1-6]\b/g) || []).length + (s.match(/<p\b/g) || []).length; }
list.forEach(function (f) {
  var html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
  if (html.indexOf('class="model-fix"') === -1) return;
  var r = repair(html);
  if (!r.changed) return;
  // Structural safety guard. A single corrupted/unclosed .model-fix span can
  // make the repair swallow a whole lesson: observed 2026-12-12 on
  // lesson-world-history (81 <h3> + 289 <p> -> 2 + 8) and onboarding four other
  // GS lessons. If the repair would strip most of a page's headings/paragraphs,
  // refuse and leave the page intact rather than publish a gutted lesson.
  var before = countStructure(html), after = countStructure(r.html);
  if (before > 20 && after < before * 0.6) {
    refused++;
    console.log('  refused-guard (structure ' + after + ' < ' + before + ')  ' + path.relative(ROOT, f).replace(/\\/g, '/'));
    return;
  }
  // Anchor guard: never drop a section id. The deploy guard and the lesson TOC
  // depend on ids like id="national-income"; repair() strips markup inside a
  // corrupted span and silently removes them. If any id disappears, refuse.
  var idsBefore = html.match(/id="[^"]+"/g) || [];
  var idsAfter = new Set(r.html.match(/id="[^"]+"/g) || []);
  var lostId = idsBefore.filter(function (x) { return !idsAfter.has(x); })[0];
  if (lostId) {
    refused++;
    console.log('  refused-guard (would lose anchor ' + lostId + ')  ' + path.relative(ROOT, f).replace(/\\/g, '/'));
    return;
  }
  if (!DRY) fs.writeFileSync(f, r.html, 'utf8');
  fixed++;
  if (DRY) console.log('  would repair ' + path.relative(ROOT, f).replace(/\\/g, '/'));
});
console.log('repair-model-fix: ' + fixed + ' file(s)' + (refused ? ', ' + refused + ' refused by guard' : '') + (DRY ? ' (dry)' : ''));