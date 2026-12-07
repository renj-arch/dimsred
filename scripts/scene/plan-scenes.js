#!/usr/bin/env node
'use strict';
/**
 * plan-scenes.js — turn a documentary brief into a scene spec.
 *
 * The same prompt the owner writes by hand is given to the model, which returns
 * the scene JSON that render-scene.js / build-playlist.js consume. One scene =
 * one part of the playlist, with its own hand-drawn SVG and animation cues.
 *
 *   node scripts/scene/plan-scenes.js --topic "The Eighteen Mahāpurāṇas ..." \
 *        --id puranas --scenes 12 --out data/scenes/puranas.json
 *   node scripts/scene/plan-scenes.js --prompt-file data/scenes/prompts/puranas.md ...
 *
 * Hosted when a route flag is set (NVAPI/GROQ/OPENROUTER/GEMINI/GH_MODELS=1);
 * otherwise it talks to a local Ollama. No keys are read here.
 */
const fs = require('fs');
const path = require('path');
const hosted = require('../lib/hosted');

const ROOT = path.resolve(__dirname, '..', '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }

const SYSTEM = [
  'You are the visual director of a 2D educational history explainer channel.',
  'You write scene plans as strict JSON. No prose, no markdown, no code fences.',
  '',
  'STYLE — every scene is a hand-drawn 2D infographic on a cream sheet: black ink',
  'outlines, muted antique gold / navy / muted red, clear labels, arrows connecting',
  'ideas, maps for geography, timelines for chronology. No photorealism, no 3D, no',
  'clutter. Each object, arrow and label must be a separate element so the renderer',
  'can animate them independently (never one flat image).',
  '',
  'ACADEMIC RULES (must hold in the narration):',
  '- "Eighteen Mahāpurāṇas and eighteen Upapurāṇas" is a traditional classification,',
  '  not a closed canon; texts have layered composition and recensions from different periods.',
  '- The Vaiṣṇava/Śaiva/Śākta groupings are useful teaching categories, not rigid boundaries.',
  '- Distinguish theological association from the historical growth of pilgrimage networks.',
  '- Distinguish ideology and ritual geography from verifiable political history; corroborate',
  '  political claims with epigraphy, numismatics and archaeology.',
  '',
  'OUTPUT SCHEMA (exactly this shape):',
  '{ "id": "slug", "series": "string", "title": "string", "scenes": [',
  '  { "topic": "short heading", "caption": "one-line subtitle",',
  '    "narration": ["sentence", "sentence"],',
  '    "illustration": { "name": "manuscript" },',
  '    "elements": [ ELEMENT, ... ] } ] }',
  '',
  'ELEMENT kinds (canvas is 1000 x 560; keep x in 40..960, y in 60..500):',
  '  {"kind":"row","y":140,"h":120,"boxes":[{"id":"a","label":"Line\\nBreak","tone":"gold","size":20}, ...]}',
  '  {"kind":"box","id":"x","x":400,"y":80,"w":200,"h":64,"label":"...","tone":"navy","size":20}',
  '  {"kind":"arrow","from":"x","to":"a"}',
  '  {"kind":"label","x":500,"y":360,"text":"...","size":18,"tone":"muted","anchor":"start"}',
  '  {"kind":"hr","x1":120,"y1":300,"x2":880,"y2":300,"tone":"muted"}',
  '  {"kind":"icon","icon":"map|book|temple|flame|coin|scroll|dot","x":90,"y":110,"size":60,"tone":"ink"}',
  '  {"kind":"illustration","illustration":{"name":"manuscript|vishnu|shiva|devi|temple|india-map","x":500,"y":300,"size":200}}',
  '  {"kind":"person","x":200,"y":240,"size":150,"name":"Albert Einstein","tone":"ink"}',
  '  {"kind":"dateline","x":500,"y":120,"text":"early 20th century","size":40,"tone":"gold"}',
  '  {"kind":"callout","x":500,"y":360,"text":"relativity","size":26,"tone":"gold"}',
  '  {"kind":"motion","svg":"<a plate/polygon shape>","dx":120,"dy":0,"rot":0,"scale":0,"dur":0.6}',
  '',
  'WORD CUES: any element may carry "word":"<phrase from the narration>". The renderer',
  'shows it exactly when that phrase is spoken. Use it so the picture follows the words.',
  '',
  'DEPICT EVERYTHING: every person, place, date, number and concrete noun in the',
  'narration must appear on screen — a person element for a named figure, a dateline',
  'for an era/year, a callout for a key term, an icon/illustration for an object, and',
  'a motion element (two shapes moving together/apart, one rotating down) for any',
  'process such as plates converging, a supply curve shifting, or an army advancing.',
  'Do not narrate a movement without showing it move.',
  '',
  'RULES: tone is one of ink|gold|navy|red|muted. Arrows may only reference ids of',
  'boxes defined earlier in the same scene. Use "illustration" only on the first',
  'scene (name "manuscript"). Each scene: 2 to 5 narration sentences, 3 to 9 elements.',
  'Narration sentences are short and speakable. Return 8 to 12 scenes ordered as a story.'
].join('\n');

function buildUser(topic, scenes) {
  return 'TOPIC / BRIEF:\n' + String(topic).trim() + '\n\n' +
    'Produce the scene plan as JSON. Aim for about ' + (scenes || 12) + ' scenes. ' +
    'First scene opens on the manuscript illustration; the last scene is a synthesis. ' +
    'Return ONLY the JSON object.';
}

async function callModel(system, user) {
  if (hosted.enabled()) {
    return hosted.chat(system, user, { numPredict: 6000, temperature: 0.5, timeoutMs: 900000 });
  }
  const HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
  const MODEL = process.env.OLLAMA_MODEL || 'qwen3.5:9b';
  const res = await fetch(HOST.replace(/\/$/, '') + '/api/chat', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, stream: false, think: false, options: { temperature: 0.5, num_predict: 6000 },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }] })
  });
  if (!res.ok) throw new Error('ollama HTTP ' + res.status);
  const j = await res.json();
  return (j.message && j.message.content) || j.response || '';
}

function extractJson(text) {
  let s = String(text || '').replace(/```json/gi, '```').replace(/```/g, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('no JSON object in model reply');
  return JSON.parse(s.slice(a, b + 1));
}

const TONES = new Set(['ink', 'gold', 'navy', 'red', 'muted']);
const ICONS = new Set(['map', 'book', 'temple', 'flame', 'coin', 'scroll', 'dot']);

// Repair a model reply into something the renderer is guaranteed to accept.
function normalize(spec) {
  const out = {
    id: String(spec.id || 'scene').replace(/[^a-z0-9-]/gi, '-').toLowerCase(),
    series: String(spec.series || ''),
    title: String(spec.title || spec.series || 'Documentary'),
    scenes: []
  };
  for (const sc of (spec.scenes || [])) {
    const scene = { topic: String(sc.topic || ''), caption: String(sc.caption || sc.topic || ''), narration: [] };
    const nar = Array.isArray(sc.narration) ? sc.narration : [sc.narration];
    scene.narration = nar.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 6);
    if (sc.illustration && sc.illustration.name === 'manuscript') scene.illustration = { name: 'manuscript' };
    const ids = new Set();
    const elements = [];
    const withWord = (o, e) => { if (e && e.word) o.word = String(e.word); return o; };
    for (const el of (sc.elements || [])) {
      if (!el || typeof el !== 'object') continue;
      let o = null;
      if (el.kind === 'row' && Array.isArray(el.boxes) && el.boxes.length) {
        const boxes = el.boxes.slice(0, 5).map((b) => {
          ids.add(String(b.id));
          return { id: String(b.id), label: String(b.label || ''), tone: TONES.has(b.tone) ? b.tone : 'ink', size: Number(b.size) || 18 };
        });
        o = { kind: 'row', y: clampY(el.y), h: Number(el.h) || 100, gap: Number(el.gap) || undefined, boxes };
      } else if (el.kind === 'box' && el.id) {
        ids.add(String(el.id));
        o = { kind: 'box', id: String(el.id), x: clampX(el.x), y: clampY(el.y), w: Number(el.w) || 200, h: Number(el.h) || 64, label: String(el.label || ''), tone: TONES.has(el.tone) ? el.tone : 'ink', size: Number(el.size) || 18 };
      } else if (el.kind === 'arrow') {
        o = { kind: 'arrow', from: String(el.from), to: String(el.to) };
      } else if (el.kind === 'label') {
        o = { kind: 'label', x: clampX(el.x), y: clampY(el.y), text: String(el.text || ''), size: Number(el.size) || 18, tone: TONES.has(el.tone) ? el.tone : 'ink', anchor: el.anchor === 'start' ? 'start' : 'middle' };
      } else if (el.kind === 'hr') {
        o = { kind: 'hr', x1: clampX(el.x1), y1: clampY(el.y1), x2: clampX(el.x2), y2: clampY(el.y2), tone: TONES.has(el.tone) ? el.tone : 'muted' };
      } else if (el.kind === 'icon' && ICONS.has(el.icon)) {
        o = { kind: 'icon', icon: el.icon, x: clampX(el.x), y: clampY(el.y), size: Number(el.size) || 60, tone: TONES.has(el.tone) ? el.tone : 'ink' };
      } else if (el.kind === 'person') {
        o = { kind: 'person', x: clampX(el.x), y: clampY(el.y), size: Number(el.size) || 150, name: String(el.name || ''), tone: TONES.has(el.tone) ? el.tone : 'ink' };
      } else if (el.kind === 'dateline') {
        o = { kind: 'dateline', x: clampX(el.x), y: clampY(el.y), text: String(el.text || ''), size: Number(el.size) || 40, tone: TONES.has(el.tone) ? el.tone : 'gold' };
      } else if (el.kind === 'callout') {
        o = { kind: 'callout', x: clampX(el.x), y: clampY(el.y), text: String(el.text || ''), size: Number(el.size) || 26, tone: TONES.has(el.tone) ? el.tone : 'gold' };
      } else if (el.kind === 'motion') {
        o = { kind: 'motion', svg: String(el.svg || ''), dx: Number(el.dx) || 0, dy: Number(el.dy) || 0, rot: Number(el.rot) || 0, scale: Number(el.scale) || 0, dur: el.dur != null ? Number(el.dur) : 0.6 };
      } else if (el.kind === 'illustration' && el.illustration && el.illustration.name) {
        o = { kind: 'illustration', illustration: { name: String(el.illustration.name), x: clampX(el.illustration.x), y: clampY(el.illustration.y), size: Number(el.illustration.size) || 200 } };
      }
      if (o) elements.push(withWord(o, el));
    }
    // Drop arrows whose endpoints are unknown (would render nothing / crash).
    scene.elements = elements.filter((e) => e.kind !== 'arrow' || (ids.has(e.from) && ids.has(e.to)));
    if (scene.narration.length) out.scenes.push(scene);
  }
  return out;
}
function clampX(v) { const n = Number(v); return isFinite(n) ? Math.max(40, Math.min(960, n)) : 500; }
function clampY(v) { const n = Number(v); return isFinite(n) ? Math.max(60, Math.min(500, n)) : 150; }

async function main() {
  const topic = arg('topic', '') || (arg('prompt-file', '') ? fs.readFileSync(arg('prompt-file'), 'utf8') : '');
  if (!topic) { console.error('need --topic "..." or --prompt-file path'); process.exit(2); }
  const scenes = parseInt(arg('scenes', '12'), 10) || 12;
  console.log('planning ' + scenes + ' scene(s) with ' + (hosted.enabled() ? 'the hosted router' : 'local Ollama') + ' ...');
  const raw = await callModel(SYSTEM, buildUser(topic, scenes));
  const spec = normalize(extractJson(raw));
  if (!spec.scenes.length) throw new Error('model returned no usable scenes');
  spec.id = arg('id', spec.id);
  const out = arg('out', path.join('data', 'scenes', spec.id + '.json'));
  fs.writeFileSync(out, JSON.stringify(spec, null, 2) + '\n');
  console.log('wrote ' + out + ' (' + spec.scenes.length + ' scenes, ' + spec.scenes.reduce((n, s) => n + s.narration.length, 0) + ' lines)');
  console.log('next: node scripts/scene/build-playlist.js --spec ' + out.replace(/\\/g, '/') + ' --tts piper');
}
if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });

module.exports = { normalize, extractJson, SYSTEM };
