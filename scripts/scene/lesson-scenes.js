#!/usr/bin/env node
'use strict';
/**
 * lesson-scenes.js — turn a course lesson into a playlist of parts.
 *
 * A lesson is a long page (e.g. world physical geography). We divide it into
 * parts by heading and by a word budget, and each part becomes one scene: the
 * narration is the passage's own sentences, the illustration is the passage's
 * own hand-drawn cartoon SVG where it has one. build-playlist.js then renders
 * every part and concatenates them into one continuous film.
 *
 * FACTS FIRST: the lesson must be fact-audited clean for its current prose hash,
 * or nothing is planned. --audit runs the auditor on this exact lesson first and
 * then re-checks; --allow-unaudited is the explicit, loud override.
 *
 *   node scripts/scene/lesson-scenes.js --lesson upsc/course/mains-gs1/lesson-geography-world-physical.html --audit
 *   node scripts/scene/lesson-scenes.js --lesson ... --parts 4 --out data/scenes/demo.json
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseLesson } = require('../lib/lesson-doc');
const { sentences, words } = require('../lesson-video/plan');
const { status } = require('../lesson-video/audit-gate');

const ROOT = path.resolve(__dirname, '..', '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
function has(n) { return process.argv.indexOf('--' + n) !== -1; }
function slugify(rel) { return rel.replace(/^upsc\/course\//, '').replace(/\.html$/, '').replace(/[\\/]+/g, '-').replace(/[^a-z0-9-]/gi, '-').toLowerCase(); }

function buildParts(doc, opts) {
  const maxWords = opts.maxWords, maxSent = opts.maxSent;
  const parts = [];
  let cur = null;
  const counts = {};
  const start = (topic) => { if (cur && cur.narration.length) parts.push(cur); cur = { topic: topic || '', base: topic || '', narration: [], words: 0, cartoon: null, cartoonCaption: '' }; };
  start(doc.title || 'Introduction');
  const takeCartoon = (svg, caption) => { if (cur && !cur.cartoon && svg) { cur.cartoon = svg; cur.cartoonCaption = caption || ''; } };

  for (const b of doc.blocks) {
    if (b.type === 'h2' || b.type === 'h3' || b.type === 'h4') { start(b.text); continue; }
    if (b.type === 'cartoon') { takeCartoon(b.svg, b.caption); continue; }
    const text = b.text || (b.items || []).join('. ');
    if (!text) { if (b.svg) takeCartoon(b.svg, b.caption); continue; }
    for (const s of sentences(text)) {
      const w = words(s);
      const over = cur.narration.length >= 2 && (cur.words + w > maxWords || cur.narration.length >= maxSent);
      if (over) {
        const base = cur.base || cur.topic;
        counts[base] = (counts[base] || 1) + 1;
        parts.push(cur);
        cur = { topic: base + ' (part ' + counts[base] + ')', base: base, narration: [], words: 0, cartoon: null, cartoonCaption: '' };
      }
      cur.narration.push(s); cur.words += w;
    }
    if (b.svg) takeCartoon(b.svg, b.caption);
  }
  if (cur && cur.narration.length) parts.push(cur);
  return parts;
}

function toScenes(parts) {
  return parts.map((p) => {
    const scene = {
      topic: p.topic || 'Part',
      caption: p.cartoonCaption || (p.narration[0] || p.topic || '').replace(/\s+/g, ' ').slice(0, 100),
      narration: p.narration
    };
    if (p.cartoon) scene.illustration = { svg: p.cartoon, x: 150, y: 55, w: 700, h: 400 };
    else scene.elements = [
      { kind: 'box', id: 't', x: 140, y: 150, w: 720, h: 96, label: p.topic || 'Part', tone: 'navy', size: 20 },
      { kind: 'hr', x1: 140, y1: 320, x2: 860, y2: 320, tone: 'muted' }
    ];
    return scene;
  });
}

function main() {
  const rel = String(arg('lesson', '')).replace(/\\/g, '/');
  if (!rel) { console.error('need --lesson <path>'); process.exit(2); }
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) { console.error('lesson not found: ' + rel); process.exit(2); }

  // Optional: run the auditor on this exact lesson first.
  if (has('audit')) {
    console.log('fact-audit before video: ' + rel);
    const r = spawnSync(process.execPath, ['scripts/audit-lesson-facts.js', '--file', rel, '--apply'], { cwd: ROOT, stdio: 'inherit' });
    if (r.error) console.error('  audit could not start: ' + r.error.message);
    else if (r.status !== 0) console.log('  audit exited ' + r.status + ' (the gate below decides)');
  }

  const doc = parseLesson(fs.readFileSync(abs, 'utf8'), { rel });
  const gate = status(rel, doc);
  console.log('fact gate [' + rel + ']: ' + (gate.eligible ? 'CLEAN' : 'NOT CLEAN') +
    ' (audited ' + (gate.auditedAt || 'never') + ', ' + (gate.unresolved || 0) + ' unresolved)');
  if (!gate.eligible && !has('allow-unaudited')) {
    console.error('refusing to plan video from an unaudited lesson:');
    (gate.reasons || []).forEach((x) => console.error('  - ' + x));
    // Record the skip so the auto-chain moves on to the next lesson instead of
    // stopping, and so next-lesson.js never picks this one again.
    const skipFile = path.join(ROOT, 'data', 'scenes', '_skipped.json');
    let sk = {};
    try { sk = JSON.parse(fs.readFileSync(skipFile, 'utf8')); } catch (e) {}
    sk[slugify(rel)] = { lesson: rel, reason: 'fact audit not clean', at: new Date().toISOString(), reasons: gate.reasons || [] };
    try { fs.writeFileSync(skipFile, JSON.stringify(sk, null, 2) + '\n'); } catch (e) {}
    console.log('SKIPPED ' + rel + ' (recorded in data/scenes/_skipped.json)');
    process.exit(0);
  }

  let parts = buildParts(doc, {
    maxWords: parseInt(arg('words', '520'), 10) || 520,
    maxSent: parseInt(arg('sentences', '60'), 10) || 60
  });
  const limit = parseInt(arg('parts', '0'), 10) || 0;
  if (limit > 0) parts = parts.slice(0, limit);
  const scenes = toScenes(parts).filter((s) => s.narration.length);
  if (!scenes.length) { console.error('no speakable parts found'); process.exit(2); }

  const id = arg('id', '') || slugify(rel);
  const spec = {
    id,
    series: doc.title || rel,
    title: doc.title || rel,
    source: rel,
    factAudit: { eligible: !!gate.eligible, auditedAt: gate.auditedAt || null, unresolved: gate.unresolved || 0, clean: gate.clean !== false },
    scenes
  };
  const out = arg('out', path.join('data', 'scenes', id + '.json'));
  fs.writeFileSync(path.join(ROOT, out), JSON.stringify(spec, null, 2) + '\n');

  const totalWords = scenes.reduce((n, s) => n + s.narration.join(' ').split(/\s+/).length, 0);
  console.log('wrote ' + out + ': ' + scenes.length + ' part(s), ~' + totalWords + ' words (~' + Math.round(totalWords / 2.5) + 's)');
  console.log('next: node scripts/scene/build-playlist.js --spec ' + out.replace(/\\/g, '/') + ' --tts piper');
}
main();