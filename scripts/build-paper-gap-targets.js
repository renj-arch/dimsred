#!/usr/bin/env node
'use strict';
// Turn data/paper-gap-queue.json into targeted lesson keys for the expander.
//
// For every flagged exam-paper question we score the exam's lessons by how
// many of the question's words already appear in the lesson's headings and
// metadata, then attach the flagged missing terms to the best-matching lesson.
// The workflow dispatches expand-course with these keys, and expand-course's
// paperGapHints() passes the terms into the writer prompt.
//
// Run: node scripts/build-paper-gap-targets.js [--top N] [--keys-only]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const QUEUE = path.join(ROOT, 'data', 'paper-gap-queue.json');
const OUT = path.join(ROOT, 'data', 'paper-gap-targets.json');
const CONFIGS = path.join(ROOT, 'scripts', 'exam-configs.json');

const STOP = new Set(('the a an and or of in on for to from by with as is are was were be been being that this these those it its their his her they them we our you your which who whom whose what when where why how not no nor but if then than so such can could may might must shall should will would do does did done have has had having into about over under between among during before after above below up down out off again further once here there all any both each few more most other some only own same too very just also given following consider select choose correct answer question arrange identify read according complete context recent new below above match list pair assertion reason find calculate solve statement statements option options true false regarding described passage extract circular directive').split(/\s+/));

function words(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));
}

function stripHtml(s) {
  return String(s || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
}

function main() {
  const args = process.argv.slice(2);
  const keysOnly = args.includes('--keys-only');
  const topIdx = args.indexOf('--top');
  const top = topIdx >= 0 ? Math.max(1, parseInt(args[topIdx + 1] || '20', 10)) : 20;

  let queue = [];
  try {
    const q = JSON.parse(fs.readFileSync(QUEUE, 'utf8'));
    queue = Array.isArray(q.queue) ? q.queue : [];
  } catch (e) {
    if (keysOnly) { console.log(''); process.exit(0); }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), targets: [] }, null, 2) + '\n');
    process.exit(0);
  }
  let configs = {};
  try { configs = JSON.parse(fs.readFileSync(CONFIGS, 'utf8')); } catch (e) {}

  // Build the lesson catalogue per exam folder once.
  const catalog = {};
  function lessonsFor(exam) {
    if (catalog[exam]) return catalog[exam];
    const cfg = configs[exam] || {};
    const out = [];
    for (const [mk, mod] of Object.entries(cfg.modules || {})) {
      for (const l of (mod.lessons || [])) {
        if (!l || !l.slug) continue;
        const file = path.join(ROOT, exam, 'course', mk, 'lesson-' + l.slug + '.html');
        let body = '';
        try { body = stripHtml(fs.readFileSync(file, 'utf8')).toLowerCase(); } catch (e) { continue; }
        const meta = [l.title, l.desc, l.topics, mod.name].join(' ');
        const metaWords = new Set(words(meta));
        const bodyWords = new Set(words(body.slice(0, 12000)));
        out.push({ key: mk + '/' + l.slug, file: exam + '/course/' + mk + '/lesson-' + l.slug + '.html', metaWords, bodyWords, title: l.title || l.slug });
      }
    }
    catalog[exam] = out;
    return out;
  }

  const byKey = new Map();
  for (const g of queue) {
    const exam = g.exam;
    if (!exam) continue;
    const lessons = lessonsFor(exam);
    if (!lessons.length) continue;
    const qw = words(g.text || '');
    let best = null;
    let bestScore = -1;
    for (const l of lessons) {
      let score = 0;
      for (const w of qw) {
        if (l.metaWords.has(w)) score += 2;
        else if (l.bodyWords.has(w)) score += 1;
      }
      // Section hint: current affairs questions prefer a current-affairs lesson.
      if (/current affairs/i.test(g.section || '') && /current-affairs/i.test(l.key)) score += 5;
      if (score > bestScore) { bestScore = score; best = l; }
    }
    if (!best) continue;
    let t = byKey.get(best.key);
    if (!t) { t = { key: best.key, exam, file: best.file, lesson: best.title, terms: {}, questions: 0 }; byKey.set(best.key, t); }
    t.questions++;
    for (const term of (g.missing || [])) {
      const k = String(term).trim();
      if (k) t.terms[k] = (t.terms[k] || 0) + 1;
    }
  }
  const targets = [...byKey.values()].map((t) => {
    const terms = Object.entries(t.terms).sort((a, b) => b[1] - a[1]).map(([term, count]) => ({ term, count }));
    return { key: t.key, exam: t.exam, file: t.file, lesson: t.lesson, questions: t.questions, terms };
  }).sort((a, b) => b.questions - a.questions || b.terms.length - a.terms.length || a.key.localeCompare(b.key));

  const report = { generatedAt: new Date().toISOString(), source: 'data/paper-gap-queue.json', count: targets.length, targets };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  if (keysOnly) {
    // Prefer lessons that can actually be expanded and are in the top slice.
    console.log(targets.slice(0, top).map((t) => t.key).join(','));
  } else {
    console.log('[paper-gap-targets] ' + targets.length + ' lesson target(s); top: ' +
      targets.slice(0, 8).map((t) => t.key + ' (' + t.questions + ')').join(', '));
  }
}
main();
