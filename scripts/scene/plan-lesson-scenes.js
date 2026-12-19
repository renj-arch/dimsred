#!/usr/bin/env node
'use strict';
/**
 * plan-lesson-scenes.js — enrich a lesson scene spec so the picture follows the
 * narration.
 *
 * lesson-scenes.js splits a lesson into parts, but each part became ONE scene
 * with a title box (or one static cartoon) — which is why the videos looked
 * empty. This takes that spec and, for every part, splits the narration into
 * ~3-sentence beats and asks the model to depict each beat: a person for a
 * named figure, a map/icon for a place, a dateline for a year, a callout for a
 * key term, and a motion element for any process — each cued to the words that
 * call it up. Narration is copied from the lesson verbatim; the model only
 * writes visuals, so it cannot invent facts.
 *
 *   node scripts/scene/plan-lesson-scenes.js --spec data/scenes/<id>.json
 *   node scripts/scene/plan-lesson-scenes.js --spec ... --out ... --group 3 --max 30
 */
const fs = require('fs');
const path = require('path');
const hosted = require('../lib/hosted');
const { normalize, extractJson } = require('./plan-scenes');

const ROOT = path.resolve(__dirname, '..', '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const GROUP = Math.max(1, parseInt(arg('group', '3'), 10) || 3);
const MAX = Math.max(1, parseInt(arg('max', '30'), 10) || 30);
const DEADLINE_MIN = parseInt(process.env.PLAN_DEADLINE_MIN || '60', 10) || 60;
const CALL_MS = parseInt(process.env.PLAN_CALL_MS || '180000', 10) || 180000;

const SYSTEM = [
  'You are the visual director of a 2D hand-drawn educational video.',
  'You receive a few narration sentences. Return ONLY the visual elements for ONE scene that depicts what is being said.',
  'JSON only: {"scenes":[{"topic":"short heading","caption":"one line","elements":[ELEMENT, ...]}]}.',
  'Canvas is 1000 x 560; keep x in 40..960, y in 60..500.',
  'ELEMENT kinds:',
  '  {"kind":"box","id":"x","x":400,"y":80,"w":200,"h":64,"label":"...","tone":"navy","size":20}',
  '  {"kind":"arrow","from":"x","to":"a"}',
  '  {"kind":"label","x":500,"y":360,"text":"...","size":18,"tone":"muted"}',
  '  {"kind":"hr","x1":120,"y1":300,"x2":880,"y2":300,"tone":"muted"}',
  '  {"kind":"icon","icon":"map|book|temple|flame|coin|scroll|dot","x":90,"y":110,"size":60,"tone":"ink"}',
  '  {"kind":"person","x":200,"y":240,"size":150,"name":"Albert Einstein","tone":"ink"}',
  '  {"kind":"dateline","x":500,"y":120,"text":"1919","size":40,"tone":"gold"}',
  '  {"kind":"callout","x":500,"y":360,"text":"a key term","size":26,"tone":"gold"}',
  '  {"kind":"motion","svg":"<a small polygon/path shape>","dx":120,"dy":0,"rot":0,"scale":0,"dur":0.6}',
  'DEPICT EVERYTHING: every named person -> person; every place -> map icon; every year/number -> dateline; every key term -> callout or label; every object -> icon; every process (movement, cause, change) -> motion with dx/dy/rot/scale. Do not narrate a movement without showing it move.',
  'WORD CUES: put "word":"<a phrase copied verbatim from the narration>" on each element so it appears exactly when that phrase is spoken.',
  'GROUNDING: add no fact, name, number or date that is not in the narration; the narration itself is supplied and is not yours to rewrite.',
  'Use 3 to 9 elements. No prose, no narration text in the output.'
].join('\n');

function withTimeout(p, ms, label) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]); }
function chunk(arr, n) { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; }

async function planGroup(group) {
  const user = 'NARRATION:\n' + group.join(' ') + '\n\nReturn the JSON for ONE scene.';
  const raw = await withTimeout(hosted.chat(SYSTEM, user, { numPredict: 2200, temperature: 0.4 }), CALL_MS, 'plan');
  const spec = normalize(extractJson(raw));
  const sc = spec.scenes && spec.scenes[0];
  return sc && sc.elements && sc.elements.length ? sc : null;
}

async function main() {
  const specPath = arg('spec', '');
  if (!specPath) { console.error('need --spec <path>'); process.exit(2); }
  const abs = path.resolve(ROOT, specPath);
  if (!fs.existsSync(abs)) { console.error('no spec at ' + specPath); process.exit(0); }
  const spec = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!Array.isArray(spec.scenes) || !spec.scenes.length) { console.log('no scenes'); return; }

  if (!hosted.enabled()) {
    console.log('no model route — leaving the deterministic scene spec unchanged');
    return;
  }

  const started = Date.now();
  const outScenes = [];
  let planned = 0, fellBack = 0;
  for (const scene of spec.scenes) {
    if (outScenes.length >= MAX) { outScenes.push(scene); continue; }
    if ((Date.now() - started) / 60000 > DEADLINE_MIN) { outScenes.push(scene); continue; }
    const nar = Array.isArray(scene.narration) ? scene.narration : [];
    const groups = chunk(nar, GROUP);
    for (let gi = 0; gi < groups.length; gi++) {
      if (outScenes.length >= MAX) { outScenes.push({ topic: scene.topic, caption: scene.caption, narration: groups.slice(gi).flat(), elements: scene.elements }); break; }
      const g = groups[gi];
      let sc = null;
      try { sc = await planGroup(g); } catch (e) { /* fall through */ }
      if (sc) {
        const items = [{ topic: (g[0] || scene.topic || '').slice(0, 60), caption: sc.caption || scene.topic || '', narration: g, elements: sc.elements }];
        if (gi === 0 && scene.illustration) items[0].illustration = scene.illustration;
        outScenes.push(...items);
        planned++;
      } else {
        fellBack++;
        outScenes.push({ topic: scene.topic, caption: scene.caption, narration: g, elements: scene.elements, ...(gi === 0 && scene.illustration ? { illustration: scene.illustration } : {}) });
      }
    }
  }

  spec.scenes = outScenes.filter((s) => s.narration && s.narration.length);
  const out = arg('out', specPath);
  fs.writeFileSync(path.resolve(ROOT, out), JSON.stringify(spec, null, 2) + '\n', 'utf8');
  console.log('plan-lesson-scenes: ' + spec.scenes.length + ' scene(s) (' + planned + ' model-planned, ' + fellBack + ' fell back) -> ' + out);
  console.log('LANE_DONE=' + planned);
}

main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });