#!/usr/bin/env node
/*
 * fill-syllabus-gaps.js - close the clauses the syllabus audit calls thin,
 * shallow or missing.
 *
 * Why this exists: expand-course.js deepens pages towards a word target. That
 * cannot fix a clause with zero keyword hits -- a 20,000-word reasoning lesson
 * still never mentions "mental ability", and a 1,300-word language lesson is
 * not improved by more prose of the wrong kind. This script takes the audit's
 * uncovered clauses, asks the model for a section that actually teaches the
 * clause, and appends it to the lesson that carries it (the same addon store
 * the deploy-time injector reads).
 *
 *   node scripts/fill-syllabus-gaps.js --dry          # list what is uncovered
 *   node scripts/fill-syllabus-gaps.js --max 4        # write up to 4 sections
 *
 * Prints LANE_DONE=<n> LANE_REMAINING=<n> for the workflow chain.
 *
 * After a run, regenerate the touched pages:
 *   COURSE_ONLY_KEYS=<keys> node scripts/gen-course.js
 *   node scripts/normalize-course-pages.js <files>
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MAP = path.join(ROOT, 'data', 'syllabus-map.json');
const COVERAGE = path.join(ROOT, 'data', 'syllabus-coverage.json');
const TOUCHED = path.join(ROOT, 'scripts', '.course-touched.json');
const MAX = Math.max(1, parseInt(arg('max', '6'), 10) || 6);
const DRY = process.argv.includes('--dry');
const DEADLINE_MIN = Math.max(1, parseInt(process.env.SYLLABUS_FILL_DEADLINE_MIN || '25', 10) || 25);

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

/* The audit owns the definition of "covered"; never re-implement it here. */
function refreshCoverage() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'audit-syllabus-coverage.js'), '--json'], {
    cwd: ROOT, encoding: 'utf8',
  });
  if (r.status !== 0) {
    console.error('audit failed: ' + (r.stderr || '').slice(0, 300));
    process.exit(2);
  }
}

function lessonKey(lessonPath) {
  // upsc/course/mains-language/lesson-paper-b-english.html
  //   -> mains-language/paper-b-english
  const rel = String(lessonPath).replace(/\\/g, '/');
  const m = rel.match(/course\/(.+)\.html$/);
  if (!m) return '';
  return m[1].replace(/^(.+)\/lesson-/, '$1/');
}

function countTerm(text, term) {
  const t = String(term || '').toLowerCase();
  if (!t) return 0;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = String(text || '').toLowerCase().match(new RegExp('(?<![a-z0-9])' + esc + '(?![a-z0-9])', 'g'));
  return m ? m.length : 0;
}

function prose(html) {
  return String(html || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordCount(html) {
  return prose(html).split(/\s+/).filter((w) => w.length > 1).length;
}

function uncovered() {
  const doc = readJson(COVERAGE, null);
  if (!doc || !Array.isArray(doc.topics)) return [];
  return doc.topics.filter((t) => t.status !== 'covered');
}

function missingTerms(topic) {
  const out = [];
  for (const l of topic.lessons || []) {
    if (!l.exists) continue;
    let text = '';
    try { text = prose(fs.readFileSync(path.join(ROOT, l.file), 'utf8')); } catch { continue; }
    for (const term of topic.terms || []) if (!countTerm(text, term)) out.push(term);
    break; // the primary lesson defines what is missing
  }
  return Array.from(new Set(out));
}

function prompt(topic, terms) {
  return [
    'You are writing one section of a UPSC Civil Services study page. The section must teach this exact syllabus clause:',
    '"' + topic.topic + '"',
    '',
    'The section must naturally use each of these terms at least twice, in substantive sentences (not a word list): ' +
      terms.map((t) => '"' + t + '"').join(', ') + '.',
    '',
    'Rules:',
    '- Start with one <h3> heading that names the clause.',
    '- Then at least six <p> paragraphs of continuous prose, 700-900 words in total.',
    '- Include the mechanism or definition, a worked Indian example, the exam angle (how UPSC frames it), and one common trap.',
    '- Optionally one <ul> with 3-5 points; no tables, no images, no links, no scripts, no markdown.',
    '- Only HTML. No preamble, no explanation, no closing note.',
  ].join('\n');
}

function validate(html, terms) {
  const problems = [];
  if (!/<h3[^>]*>[\s\S]*?<\/h3>/i.test(html)) problems.push('no h3 heading');
  const ps = (html.match(/<p\b[^>]*>/gi) || []).length;
  if (ps < 5) problems.push('only ' + ps + ' paragraphs');
  const w = wordCount(html);
  if (w < 350) problems.push('only ' + w + ' words');
  if (/<script|<table|<img|<a\s/i.test(html)) problems.push('disallowed markup');
  const text = prose(html);
  const absent = terms.filter((t) => countTerm(text, t) === 0);
  if (absent.length) problems.push('missing terms: ' + absent.join(', '));
  return problems;
}

function stripFence(text) {
  return String(text || '')
    .replace(/^\s*```(?:html)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

async function main() {
  refreshCoverage();
  const gaps = uncovered();
  if (!gaps.length) {
    console.log('syllabus: every clause is covered');
    console.log('LANE_DONE=0 LANE_REMAINING=0');
    return 0;
  }

  if (DRY) {
    for (const t of gaps) {
      console.log(t.status.toUpperCase().padEnd(8), t.paper, t.id, '->', (t.lessons[0] || {}).file,
        '| missing:', missingTerms(t).join(', ') || '(none)');
    }
    console.log('LANE_DONE=0 LANE_REMAINING=' + gaps.length);
    return 0;
  }

  const store = require('./lib/course-addons');
  const router = require('./lib/ollama');
  const addons = store.load();
  addons.keys = addons.keys || {};

  const started = Date.now();
  const deadline = DEADLINE_MIN * 60 * 1000;
  const touchedKeys = [];
  const touchedFiles = [];

  let done = 0;
  for (const topic of gaps) {
    if (done >= MAX) break;
    if (Date.now() - started > deadline) {
      console.log('syllabus: deadline reached after ' + done + ' section(s)');
      break;
    }
    const lesson = (topic.lessons || []).find((l) => l.exists);
    const key = lessonKey(lesson ? lesson.file : '');
    if (!key) { console.log('syllabus: no lesson key for ' + topic.id); continue; }
    const terms = missingTerms(topic);
    if (!terms.length) {
      // Hits are the problem, not the vocabulary: the clause is named but not
      // taught. Ask for the section anyway and require the clause's own terms.
      terms.push(...(topic.terms || []).slice(0, 3));
    }

    const entry = addons.keys[key] || (addons.keys[key] = { html: '', files: [lesson.file], passes: 0 });
    entry.html = entry.html || '';
    entry.files = Array.from(new Set([].concat(entry.files || [], lesson.file)));

    let accepted = null;
    for (let attempt = 1; attempt <= 2 && !accepted; attempt++) {
      let text = '';
      try {
        const res = await router.callLLM([
          { role: 'system', content: 'You write precise exam study prose in HTML. You never invent citations.' },
          { role: 'user', content: prompt(topic, terms) },
        ], { numPredict: 1600, temperature: 0.35, timeoutMs: 240000 });
        text = stripFence(res && res.text);
      } catch (e) {
        console.error('syllabus: ' + topic.id + ' model failed (' + String(e.message).slice(0, 120) + ')');
        break; // quota/route down: stop the run, the chain retries later
      }
      const problems = validate(text, terms);
      if (!problems.length) accepted = text;
      else console.error('syllabus: ' + topic.id + ' attempt ' + attempt + ' rejected: ' + problems.join('; '));
    }
    if (!accepted) continue;

    const marker = '<!-- syllabus-fill:' + topic.id + ' -->';
    if (entry.html.indexOf(marker) === -1) {
      entry.html += '\n' + marker + '\n' + accepted.replace(/<div class="example-box">/gi, '<div class="tip-box">') + '\n';
      entry.passes = (entry.passes || 0) + 1;
      entry.updated = new Date().toISOString();
      touchedKeys.push(key);
      touchedFiles.push(lesson.file);
      done++;
      console.log('syllabus: filled ' + topic.id + ' -> ' + key + ' (' + wordCount(accepted) + ' words)');
    }
  }

  if (done) {
    // Merge onto a FRESH read of the store: a scheduled run can land at the same
    // time, and writing back the whole object from this run's snapshot would
    // drop the other run's sections. Only the keys touched here are applied.
    const disk = store.load();
    disk.keys = disk.keys || {};
    for (const key of touchedKeys) {
      if (!disk.keys[key]) disk.keys[key] = { html: '', files: [] };
      disk.keys[key].html = addons.keys[key].html;
      disk.keys[key].files = Array.from(new Set([].concat(disk.keys[key].files || [], addons.keys[key].files || [])));
      disk.keys[key].passes = addons.keys[key].passes;
      disk.keys[key].updated = addons.keys[key].updated;
    }
    store.save(disk);
    const prev = readJson(TOUCHED, {}) || {};
    const uniq = (a, b) => Array.from(new Set([].concat(a || [], b || [])));
    fs.writeFileSync(TOUCHED, JSON.stringify({
      keys: uniq(prev.keys, touchedKeys),
      files: uniq(prev.files, touchedFiles),
      exams: uniq(prev.exams, []),
    }, null, 2) + '\n');
  }

  const remaining = uncovered().length;
  console.log('syllabus: wrote ' + done + ' section(s); ' + remaining + ' clause(s) still uncovered');
  console.log('LANE_DONE=' + done + ' LANE_REMAINING=' + remaining);
  return done;
}

main().then((n) => { process.exitCode = 0; if (n === 2) process.exitCode = 2; })
  .catch((e) => { console.error('syllabus: ' + (e && e.stack || e)); process.exitCode = 1; });