#!/usr/bin/env node
'use strict';
/*
 * archive-merge-mcq.js — turn the raw /archive facts into proper MCQs.
 *
 * The archive's categories are a legacy wiki dump of fill-in-the-blank facts
 * (type:"fill_blank", with a blank and a one-word answer). The "Proper MCQs
 * (audited sets)" in archive.html only ever showed the curated bank, because
 * build-archive-proper.js never read the raw corpus. This lane groups 5-6 raw
 * facts from the same subject and asks the model to fuse them into ONE grounded
 * 4-option MCQ (skipping groups that do not cohere), then stores it in the same
 * shape archive.html already renders.
 *
 *   node scripts/archive-merge-mcq.js --limit 12 --dry
 *   node scripts/archive-merge-mcq.js --limit 12
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const hosted = require('./lib/hosted');
const { isMetaQuestion, hasLeakedReasoning } = require('./lib/question-quality');

const ROOT = path.resolve(__dirname, '..');
const INDEX = path.join(ROOT, 'data', 'questions', 'archive-cat-index.json');
const OUT = path.join(ROOT, 'data', 'archive-merged-mcq.json');
const STATE = path.join(ROOT, 'data', 'archive-merge-state.json');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const LIMIT = Math.max(1, parseInt(arg('limit', '12'), 10) || 12);
const DRY = process.argv.includes('--dry');
const DEADLINE_MIN = parseInt(process.env.ARCHIVE_MERGE_DEADLINE_MIN || '40', 10) || 40;
const CALL_MS = parseInt(process.env.ARCHIVE_MERGE_CALL_MS || '180000', 10) || 180000;
const BATCH = 5; // raw facts per merged question

// Near-duplicate guard: skip a fused MCQ whose wording largely restates one
// already in the store (merging the same cluster of facts twice).
const STOP = new Set('the a an and or of to in on for with as by from at is are was were be been being this that these those their its it he she they his her them we you not no but if then than so such also which who whom whose what when where why how into over under between among during after before while about against because would could should may might must can will shall'.split(' '));
function keywords(t) { return new Set(String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((s) => (s.length >= 4 || /^\d{3,4}$/.test(s)) && !STOP.has(s))); }
function containment(a, b) { if (!a.size || !b.size) return 0; const small = a.size <= b.size ? a : b, big = a.size <= b.size ? b : a; let n = 0; small.forEach((x) => { if (big.has(x)) n++; }); return n / small.size; }

const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function withTimeout(p, ms, label) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]); }
function extractJson(text) { const i = String(text || '').indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false; for (let j = i; j < text.length; j++) { const c = text[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; } } } } return null; }

const SYSTEM = 'You fuse raw encyclopaedia facts into ONE exam-style multiple-choice question. ' +
  'You receive several factual statements. Write a single 4-option MCQ whose correct answer is directly supported by these facts; ' +
  'the three wrong options must be plausible but not supported. Ground STRICTLY in the statements — never add a name, date, number ' +
  'or scheme they do not contain. If the statements do not combine into one clear testable question, return {"skip":true}. ' +
  'Reply JSON only: {"question":"...","options":["...","...","...","..."],"correct":<0-3>,"explanation":"one or two sentences citing the facts",' +
  '"relevance":"high|medium|low","exams":"UPSC,APFC"} — relevance is how likely an Indian civil-services/competitive exam asks this (low if it suits none); exams lists the exams it suits, or "none".';

async function mergeGroup(subject, sub, facts) {
  const body = facts.map((f, i) => '(' + (i + 1) + ') ' + f.q + ' => ' + f.a).join('\n');
  let json = null;
  try { json = extractJson(await withTimeout(hosted.chat(SYSTEM, 'SUBJECT: ' + subject + ' / ' + sub + '\n\nFACTS:\n' + body, { numPredict: 2500, temperature: 0.2 }), CALL_MS, 'merge')); } catch (e) { return { err: e.message }; }
  if (!json || json.skip) return { skip: true };
  const question = clean(json.question); const opts = Array.isArray(json.options) ? json.options.map(clean) : [];
  const ci = Number(json.correct); const expl = clean(json.explanation);
  if (!question || question.length < 20 || opts.length !== 4 || !(ci >= 0 && ci <= 3) || expl.length < 15) return { skip: true };
  if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) return { skip: true };
  if (opts.some((o) => !o || o.length > 220)) return { skip: true };
  if (isMetaQuestion(question) || hasLeakedReasoning(expl)) return { skip: true };
  return {
    question, opts, answer: opts[ci], fact: expl,
    relevance: /^(high|medium|low)$/i.test(String(json.relevance || '')) ? String(json.relevance).toLowerCase() : 'medium',
    exams: clean(json.exams) || 'none'
  };
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route'); process.exitCode = 1; return; }
  const idx = readJson(INDEX, null);
  const cats = Array.isArray(idx) ? idx : (idx && (idx.categories || idx)) || [];
  if (!cats.length) { console.error('no archive-cat-index.json'); process.exitCode = 1; return; }
  const state = readJson(STATE, { groups: {} }); state.groups = state.groups || {};
  const store = readJson(OUT, {});
  const existingKw = [];
  Object.keys(store).forEach(function (subj) { var ss = (store[subj] && store[subj].subSubjects) || {}; Object.keys(ss).forEach(function (k) { (ss[k] || []).forEach(function (q) { if (q && q.question) existingKw.push(keywords(q.question)); }); }); });

  const startedAt = Date.now();
  let made = 0, skipped = 0, failed = 0, groups = 0;
  for (const cat of cats) {
    if (made >= LIMIT) break;
    if ((Date.now() - startedAt) / 60000 > DEADLINE_MIN) break;
    const file = cat && cat.file;
    if (!file) continue;
    const doc = readJson(path.join(ROOT, file), null);
    if (!doc) continue;
    for (const [subject, body] of Object.entries(doc)) {
      const subs = body && body.subSubjects ? body.subSubjects : null;
      if (!subs) continue;
      for (const [sub, list] of Object.entries(subs)) {
        if (made >= LIMIT || groups >= LIMIT * 4) break;
        if (!Array.isArray(list)) continue;
        const facts = list.filter((q) => q && q.question && q.answer).map((q) => ({ id: q.id, q: clean(q.question).replace(/_{3,}/g, '____'), a: clean(q.answer) })).filter((f) => f.q.length > 15 && f.a);
        for (let i = 0; i + BATCH <= facts.length && made < LIMIT && groups < LIMIT * 4; i += BATCH) {
          if ((Date.now() - startedAt) / 60000 > DEADLINE_MIN) break;
          const grp = facts.slice(i, i + BATCH);
          const key = hash(subject + '|' + sub + '|' + grp.map((g) => g.id).join(','));
          if (state.groups[key]) continue;
          groups++;
          const res = await mergeGroup(subject, sub, grp);
          if (res.err) { failed++; continue; }
          state.groups[key] = 'done';
          if (res.skip) { skipped++; continue; }
          var kwNew = keywords(res.question);
          if (kwNew.size >= 10 && existingKw.some(function (k) { return containment(kwNew, k) >= 0.7; })) { state.groups[key] = 'dup'; skipped++; continue; }
          existingKw.push(kwNew);
          const item = {
            id: 'am-' + key, type: 'mcq', category: subject, region: '', source: 'merged', pubDate: new Date().toISOString(),
            subject: subject, subSubject: sub, emoji: '', question: res.question, answer: res.answer,
            hint: '', fact: res.fact, opts: res.opts, lesson: '', set: 'merged',
            relevance: res.relevance, exams: res.exams,
            mergedFrom: grp.map((g) => g.id),
          };
          (store[subject] = store[subject] || { subSubjects: {} });
          (store[subject].subSubjects[sub] = store[subject].subSubjects[sub] || []).push(item);
          made++;
        }
      }
    }
  }
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(store));
  fs.writeFileSync(STATE, JSON.stringify(state));
  console.log('archive-merge-mcq: ' + groups + ' group(s) tried -> ' + made + ' MCQ(s), ' + skipped + ' skipped, ' + failed + ' failed');
  console.log('LANE_DONE=' + made);
  process.exit(0);
}
main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exit(1); });