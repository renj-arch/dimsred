#!/usr/bin/env node
'use strict';
// Paper-to-lesson gap audit.
//
// Exam seriousness: a single uncovered question is a lost mark. For every
// generated/past paper in papers-data/, compare each question against the
// matching course's lesson text and report questions whose key entities or
// figures do not appear in any lesson. This is a heuristic triage queue for
// the expander/human reviewer, not proof of teaching quality.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAPER_DIR = path.join(ROOT, 'papers-data');
const OUT = path.join(ROOT, 'data', 'paper-lesson-gaps.json');
const QUEUE = path.join(ROOT, 'data', 'paper-gap-queue.json');

const STOP = new Set(('the a an and or of in on for to from by with as is are was were be been being that this these those it its their his her they them we our you your which who whom whose what when where why how not no nor but if then than so such can could may might must shall should will would do does did done have has had having into about over under between among during before after above below up down out off again further once here there all any both each few more most other some only own same too very just also very').split(/\s+/));
function esc(s) { return String(s || ''); }
function normWord(w) { return w.toLowerCase().replace(/[^a-z0-9]/g, ''); }
function keyTerms(text) {
  const out = new Set();
  // quoted phrases / Capitalized phrases / acronyms / years / numbers with units
  const s = String(text || '');
  for (const m of s.matchAll(/\b(?:[A-Z][A-Za-z0-9.-]{2,})(?:\s+[A-Z][A-Za-z0-9.-]{2,}){0,3}\b/g)) {
    const phrase = m[0].replace(/\s+/g, ' ').trim();
    if (phrase.length >= 4 && !/^(Which|What|Who|When|Where|Why|How|Consider|Following|Statement|Statements|India|Indian|Select|Choose|Correct|Answer|Question)$/i.test(phrase)) out.add(phrase);
  }
  for (const m of s.matchAll(/\b(?:19|20)\d\d\b|\b\d{2,}(?:\.\d+)?\s*(?:%|percent|crore|lakh|million|billion|km|kg|m|cm|mm|GW|MW|kWh|tonnes?|years?)?\b/g)) {
    out.add(m[0].trim());
  }
  return [...out];
}
function htmlText(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}
function walk(dir, out) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith('.html') && /lesson-.*\.html$/.test(e.name)) out.push(f);
  }
}
function main() {
  if (!fs.existsSync(PAPER_DIR)) { console.log('[paper-gaps] no papers-data'); process.exit(0); }
  const courseCache = {};
  function courseText(folder) {
    if (courseCache[folder]) return courseCache[folder];
    const dir = path.join(ROOT, folder, 'course');
    const files = [];
    walk(dir, files);
    const chunks = [];
    for (const f of files) { try { chunks.push(htmlText(fs.readFileSync(f, 'utf8'))); } catch (e) {} }
    courseCache[folder] = chunks.join(' ').toLowerCase();
    return courseCache[folder];
  }
  const files = fs.readdirSync(PAPER_DIR).filter((f) => f.endsWith('.json')).sort();
  const byExam = {};
  const gaps = [];
  for (const f of files) {
    let data; try { data = JSON.parse(fs.readFileSync(path.join(PAPER_DIR, f), 'utf8')); } catch (e) { continue; }
    const folder = data.folder || '';
    if (!folder || !fs.existsSync(path.join(ROOT, folder, 'course'))) continue;
    const text = courseText(folder);
    if (!text) continue;
    const qs = Array.isArray(data.questions) ? data.questions : [];
    let flagged = 0;
    for (const q of qs) {
      const qtext = String(q.text || q.question || '');
      if (qtext.length < 12) continue;
      const terms = keyTerms(qtext);
      const missing = terms.filter((t) => !text.includes(t.toLowerCase()));
      const significant = terms.filter((t) => /^[A-Z]/.test(t) || /\d/.test(t));
      // Flag when at least two significant entities are absent (single common
      // words can be phrasing noise); a missing proper noun with a number is
      // a strong signal of an uncovered fact.
      const strong = missing.filter((t) => significant.includes(t));
      if (strong.length >= 2 || (strong.length >= 1 && /\d/.test(strong[0]))) {
        flagged++;
        gaps.push({ exam: folder, paper: f, q: q.q || null, section: q.section || '', text: qtext.replace(/\s+/g, ' ').slice(0, 280), missing: strong.slice(0, 6) });
      }
    }
    byExam[folder] = (byExam[folder] || 0) + flagged;
  }
  const report = { generatedAt: new Date().toISOString(), papersScanned: files.length, gaps: gaps.length, byExam, sample: gaps.slice(0, 80) };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(QUEUE, JSON.stringify({ generatedAt: report.generatedAt, count: gaps.length, queue: gaps.slice(0, 300) }, null, 2) + '\n', 'utf8');
  console.log('[paper-gaps] papers=' + files.length + ' flagged=' + gaps.length + ' byExam=' + JSON.stringify(byExam).slice(0, 300));
}
if (require.main === module) main();
