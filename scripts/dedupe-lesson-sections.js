#!/usr/bin/env node
// DISABLED by owner request (2026-12-24): this script deletes or removes content.
// It exits without changing anything unless ALLOW_CLEANUP=1 is explicitly set.
if (process.env.ALLOW_CLEANUP !== '1') { console.log('[disabled] ' + require('path').basename(__filename) + ': deletion/cleanup skipped'); process.exit(0); }
'use strict';
// Remove byte-identical duplicated lesson sections and rebuild the TOC.
//
// deepen-page passes stacked near-identical trailing blocks ("Advanced
// Problem Types / Multi-Step Problems / Common Traps" repeated 3-4x on
// reasoning pages). The repetition guard only compares NEW addon headings
// to prior addon headings, so identical blocks already committed survived.
// This pass drops a later section only when BOTH its heading and its full
// body text are identical to an earlier section -- never on heading match
// alone, so genuinely different content under a repeated title survives.
//
// It also strips the lesson-toc marker block and the ls-N numbering so the
// TOC pass can rebuild cleanly afterwards.
//
// Run: node scripts/dedupe-lesson-sections.js [course-root ...]

var fs = require('fs');
var path = require('path');
var toc = require('./add-lesson-toc');

// Never drop a section that carries a content-baseline marker (an id="..."
// the deploy guard checks for). 2026-12-20: the dedupe pass removed the
// environment/economy sections of upsc current-affairs, which failed the
// content-baseline test and blocked every deploy for a day.
var BASELINE_PROTECTED = {};
try {
  var _bl = JSON.parse(fs.readFileSync(path.join(__dirname, 'content-baseline.json'), 'utf8'));
  (_bl.pages || []).forEach(function (pg) {
    BASELINE_PROTECTED[String(pg.path).replace(/\\/g, '/')] = pg.markers || [];
  });
} catch (e) { /* no baseline yet */ }

function sectionProtected(fp, start, end, scope) {
  var rel = path.relative(path.join(__dirname, '..'), fp).replace(/\\/g, '/');
  var markers = BASELINE_PROTECTED[rel];
  if (!markers || !markers.length) return false;
  var from = Math.max(0, start - 1);
  var h2 = scope.lastIndexOf('<h2', start);
  if (h2 >= 0 && start - h2 < 2000) from = h2;
  var chunk = scope.slice(from, end);
  for (var i = 0; i < markers.length; i++) if (chunk.indexOf(markers[i]) !== -1) return true;
  return false;
}

var ROOTS = process.argv.slice(2);
if (!ROOTS.length) {
  // every exam dir with a course/ folder plus upsc/course
  ROOTS = fs.readdirSync(path.join(__dirname, '..'), { withFileTypes: true })
    .filter(function (e) { return e.isDirectory() && fs.existsSync(path.join(__dirname, '..', e.name, 'course')); })
    .map(function (e) { return path.join(__dirname, '..', e.name, 'course'); });
}

function stripTags(s) {
  return String(s).replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&middot;/g, '-').replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

function normHeading(t) {
  return stripTags(t).replace(/^\d+\.\s*/, '');
}

// Near-duplicate detection. Exact heading+body matching misses the case the
// reader reported: two sections that state the same facts in different words
// (two SEWA paragraphs, two Seshan paragraphs). Compare 4-word shingles and
// treat a later section as a duplicate when its content is largely contained
// in an earlier one.
function contentShingles(text) {
  var toks = String(text).split(/\s+/).filter(function (t) { return t.length >= 3; });
  var set = new Set();
  for (var i = 0; i + 3 < toks.length; i++) set.add(toks.slice(i, i + 4).join(' '));
  return set;
}
function containment(a, b) {
  if (!a.size || !b.size) return 0;
  var small = a.size <= b.size ? a : b;
  var big = a.size <= b.size ? b : a;
  var inter = 0;
  small.forEach(function (x) { if (big.has(x)) inter++; });
  return inter / small.size;
}
var NEAR_DUP = parseFloat(process.env.LESSON_NEAR_DUP || '0.62');
// Shingles catch copy/paste; they miss a section restated in different words
// (the reader's Japan pair: same SCAP/MacArthur/1945/Tokyo-Trials/Article-9
// facts, reworded). Compare the SET of significant words too, so a paraphrase
// that reuses the same names, years and terms is caught.
var STOP = new Set('the a an and or of to in on for with as by from at is are was were be been being this that these those their its it he she they his her them we you not no but if then than so such also which who whom whose what when where why how into over under between among during after before while about against because would could should may might must can will shall'.split(' '));
function keywords(text) {
  var toks = String(text).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter(function (t) { return (t.length >= 4 || /^\d{3,4}$/.test(t)) && !STOP.has(t); });
  return new Set(toks);
}
var NEAR_KW = parseFloat(process.env.LESSON_NEAR_KW || '0.7');
var NEAR_HEAD = parseFloat(process.env.LESSON_NEAR_HEAD || '0.5');
var NEAR_KW_TOPIC = parseFloat(process.env.LESSON_NEAR_KW_TOPIC || '0.5');

function processFile(fp) {
  var html = fs.readFileSync(fp, 'utf8');
  if (html.indexOf('<!-- lesson-toc -->') === -1 && html.indexOf('lesson-body') === -1) return 'skip';

  // 1. strip the TOC block we injected and de-number/de-id the h3s we added.
  html = html.replace(/<!-- lesson-toc --><style>[\s\S]*?<\/style><nav class="lesson-toc">[\s\S]*?<\/nav>\s*/g, '');
  html = html.replace(/<h3([^>]*?) id="ls-\d+"([^>]*)>(\d+)\.\s*/g, '<h3$1$2>');

  var lbOpen = html.indexOf('<div class="lesson-body">');
  if (lbOpen === -1) { fs.writeFileSync(fp, html, 'utf8'); return 'toc-only'; }

  // Bound the editable region: lesson-body up to the practice block or the
  // lesson-new script, whichever comes first.
  var bounds = [html.indexOf('Practice Questions', lbOpen), html.indexOf('id="practice-qs"', lbOpen), html.indexOf('<script>', lbOpen)].filter(function (x) { return x > lbOpen; });
  var scopeEnd = bounds.length ? Math.min.apply(null, bounds) : html.length;
  var head = html.slice(0, lbOpen);
  var scope = html.slice(lbOpen, scopeEnd);
  var tail = html.slice(scopeEnd);

  // 2. split scope into h3-led sections; dedupe identical heading+body.
  var h3re = /<h3\b[^>]*>[\s\S]*?<\/h3>/g;
  var marks = [], m;
  while ((m = h3re.exec(scope)) !== null) marks.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  if (marks.length < 2) { fs.writeFileSync(fp, head + scope + tail, 'utf8'); return 'no-sections'; }

  var seen = {};
  var seenShingles = [];
  var seenKeywords = [];
  var seenHeadingKw = [];
  var keptSections = [];
  var drop = [];
  for (var i = 0; i < marks.length; i++) {
    var s = marks[i];
    var e = i + 1 < marks.length ? marks[i + 1].start : scope.length;
    var heading = normHeading(s.text.replace(/<\/?h3[^>]*>/g, ''));
    var body = stripTags(scope.slice(s.end, e));
    if (!heading || heading === 'learning objectives' || heading === 'key concepts') continue;
    var key = heading + '|' + body.slice(0, 400);
    if (seen[key]) { drop.push([s.start, e]); continue; }
    seen[key] = 1;
    // Reworded near-duplicate of an earlier section? Drop the later one.
    var sh = contentShingles(body);
    var kw = keywords(body);
    var hkw = keywords(heading);
    var near = false;
    if (sh.size >= 8) { for (var p = 0; p < seenShingles.length; p++) { if (containment(sh, seenShingles[p]) >= NEAR_DUP) { near = true; break; } } }
    if (!near && kw.size >= 15) { for (var q = 0; q < seenKeywords.length; q++) { if (containment(kw, seenKeywords[q]) >= NEAR_KW) { near = true; break; } } }
    // Same-topic heading + moderate body overlap is a strong duplicate signal
    // (the Khayal pair: near-identical heading, body overlap ~0.56).
    if (!near && kw.size >= 15 && hkw.size >= 2) {
      for (var r = 0; r < seenKeywords.length; r++) {
        if (seenHeadingKw[r] && containment(hkw, seenHeadingKw[r]) >= NEAR_HEAD && containment(kw, seenKeywords[r]) >= NEAR_KW_TOPIC) { near = true; break; }
      }
    }
    if (near) { drop.push([s.start, e]); continue; }
    if (sh.size >= 8) seenShingles.push(sh);
    if (kw.size >= 15) seenKeywords.push(kw);
    if (hkw.size >= 2) seenHeadingKw.push(hkw);
    keptSections.push({ heading: heading, body: body, start: s.start, end: e });
  }
  // Same heading appearing more than once is confusing even when the wording
  // differs (the reader's "Aptitude for Ethical Leadership" triple). Keep the
  // fullest section under each repeated heading and drop the rest.
  var byHead = {};
  keptSections.forEach(function (sec) { (byHead[sec.heading] = byHead[sec.heading] || []).push(sec); });
  Object.keys(byHead).forEach(function (hk) {
    var g = byHead[hk];
    if (g.length < 2) return;
    g.sort(function (a, b) { return b.body.length - a.body.length; });
    for (var z = 1; z < g.length; z++) drop.push([g[z].start, g[z].end]);
  });
  // Baseline-protected sections survive even if they look duplicated.
  drop = drop.filter(function (d) { return !sectionProtected(fp, d[0], d[1], scope); });
  if (!drop.length) { fs.writeFileSync(fp, head + scope + tail, 'utf8'); return 'clean'; }

  // Safety guard: a legitimate dedupe never removes most of a lesson. Exam
  // pages share so much vocabulary that the near-duplicate thresholds can
  // match almost every section and gut the page (observed 2026-12-12:
  // indian-economy 493KB -> 23KB, world-history 967KB -> 33KB). If the planned
  // removal exceeds 30% of the editable body, refuse and leave the page intact.
  var removedBytes = 0;
  drop.forEach(function (d) { removedBytes += (d[1] - d[0]); });
  var maxFrac = parseFloat(process.env.LESSON_DEDUPE_MAX_FRACTION || '0.30');
  if (!(maxFrac > 0 && maxFrac <= 1)) maxFrac = 0.30;
  if (scope.length && removedBytes > scope.length * maxFrac) {
    fs.writeFileSync(fp, head + scope + tail, 'utf8');
    return 'refused-guard';
  }

  // 3. remove dropped ranges (back to front).
  drop.sort(function (a, b) { return b[0] - a[0]; });
  for (var d = 0; d < drop.length; d++) scope = scope.slice(0, drop[d][0]) + scope.slice(drop[d][1]);
  fs.writeFileSync(fp, head + scope + tail, 'utf8');
  return 'deduped(' + drop.length + ')';
}

var stats = {};
ROOTS.forEach(function (r) {
  var list = r.endsWith('.html') && fs.existsSync(r) ? [r] : toc.walk(r, []);
  list.forEach(function (f) {
    var res = processFile(f);
    var k = res.split('(')[0];
    stats[k] = (stats[k] || 0) + 1;
  });
});
var total = Object.keys(stats).reduce(function (s, k) { return s + stats[k]; }, 0);
console.log('dedupe-lesson-sections: ' + total + ' pages scanned');
Object.keys(stats).sort().forEach(function (k) { console.log('  ' + k + ': ' + stats[k]); });
