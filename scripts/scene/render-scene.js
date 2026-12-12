#!/usr/bin/env node
'use strict';
/**
 * render-scene.js — the 2D scene renderer.
 *
 * Turns a scene spec into a hand-drawn infographic video. The style is the
 * pen-and-ink figure kit (cream sheet, one black ink, muted gold/navy/red,
 * hand-lettered stack): the illustrations are SVG, not AI raster art, because
 * the toolchain has no image model — and SVG is the right choice anyway, since
 * every object, arrow and label is its own group and can be animated on its own
 * cue instead of a slideshow.
 *
 * Each element carries an `at` (0..1 of the scene). `window.__seek(p)` reveals
 * elements in order (fade + rise) and draws connectors on (stroke-dashoffset),
 * so the diagram assemblies itself as the narration plays.
 *
 *   node scripts/scene/render-scene.js --spec data/scenes/puranas.json \
 *        --out out/scene-puranas --tts sapi
 *
 * Exports: buildSceneSvg, sceneHtml, renderScenes.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { sapi, piper, ffprobeDuration } = require('../lesson-video/render');
const illustrations = require('./illustrations');

const ROOT = path.resolve(__dirname, '..', '..');

function sh(cmd, args, opts) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...(opts || {}) });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(cmd + ' failed (' + r.status + '): ' + (r.stderr || '').slice(-500));
  return (r.stdout || '').trim();
}

// Batch-synthesise every scene with the repo's Piper wrapper (keeps the voice
// loaded and downloads it on first use). Used on CI, where the `piper` binary
// is not on PATH but python -m piper is. Returns [{file,duration}] and writes a
// durations sidecar. Mirrors lesson-video/build.js.
function synthesize(scenes, outDir, opts) {
  const texts = scenes.map((s) => ttsText(Array.isArray(s.narration) ? s.narration.join(' ') : String(s.narration || '')).trim());
  const input = path.join(outDir, 'narration.json');
  const vdir = path.join(outDir, 'vo');
  fs.mkdirSync(vdir, { recursive: true });
  fs.writeFileSync(input, JSON.stringify({ texts }, null, 1), 'utf8');
  const PYTHON = opts.python || process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const voice = opts.voice || process.env.PIPER_VOICE || 'en_US-lessac-medium';
  const dataDir = opts.piperData || process.env.PIPER_DATA_DIR || path.join(ROOT, '.cache', 'piper');
  const r = spawnSync(PYTHON, ['scripts/film/piper-tts.py', '--input', input, '--out-dir', vdir, '--voice', voice, '--data-dir', dataDir],
    { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error('piper synthesis failed (' + r.status + ')');
  const durations = JSON.parse(fs.readFileSync(path.join(vdir, 'durations.json'), 'utf8')).durations;
  return texts.map((t, i) => ({ file: path.join(vdir, 'audio-' + String(i).padStart(4, '0') + '.wav'), duration: durations[i] || 0 }));
}

// Music bed: loops a source file to `duration` seconds with fade in/out, used
// as a low bed under the narration on the final film. Parts keep clean speech.
function musicBed(duration, musicPath, outWav) {
  // Loop the source enough to cover `duration`, then trim exactly to it.
  sh('ffmpeg', ['-y', '-stream_loop', '99', '-i', musicPath, '-t', duration.toFixed(3),
    '-c:a', 'pcm_s16le', outWav]);
  // Fade in first 1.5s, fade out last 1.5s so it sits under speech cleanly.
  const fin = Math.min(1.5, duration / 3);
  const foutStart = Math.max(0, duration - fin);
  sh('ffmpeg', ['-y', '-i', outWav, '-af',
    'afade=t=in:st=0:d=' + fin.toFixed(2) + ',afade=t=out:st=' + foutStart.toFixed(2) + ':d=' + fin.toFixed(2),
    outWav + '.fade', '-c:a', 'pcm_s16le']);
  fs.renameSync(outWav + '.fade', outWav);
  return outWav;
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// TTS-only pronunciation: Sanskrit diacritics and key terms are respelled for
// the voice, while the captions keep the correct spelling. Piper mispronounces
// "ā/ṣ/ṇ/ś" badly, so this is what the ears hear; the eyes read the original.
const PRON = [
  [/Mahāpurāṇas/gi, 'Mahaapuraanas'], [/Upapurāṇas/gi, 'Upapuraanas'], [/Purāṇic/gi, 'Puraanic'], [/Purāṇas?/gi, 'Puraanas'],
  [/Viṣṇu/gi, 'Vishnu'], [/Vaiṣṇava/gi, 'Vaishnava'], [/Śaiva/gi, 'Shaiva'], [/Śākta/gi, 'Shaakta'], [/Śiva/gi, 'Shiva'],
  [/Devī/gi, 'Devee'], [/Kṛṣṇa/gi, 'Krishna'], [/liṅga/gi, 'linga'], [/pīṭhas?/gi, 'peethas'], [/Bhāgavata/gi, 'Bhaagavata'],
  [/Garuḍa/gi, 'Garuda'], [/Mārkaṇḍeya/gi, 'Maarkandeya'], [/Kālikā/gi, 'Kaalikaa'], [/Gauḍīya/gi, 'Gaudiya'],
  [/Ikṣvāku/gi, 'Ikshvaaku'], [/Sūrya-vaṃśa/gi, 'Soorya vamsha'], [/Veṅkaṭeśvara/gi, 'Venkateshwara'],
  [/Jagannātha/gi, 'Jagannaath'], [/Paṇḍharpur/gi, 'Pandharpur'], [/Rāma/gi, 'Raama'], [/Sadāśiva/gi, 'Sadaashiva'],
  [/Maheśvara/gi, 'Maheshvara'], [/Rudra/gi, 'Rudra'], [/Vijayanagara/gi, 'Vijayanagara'],
  [/ā/g, 'aa'], [/ī/g, 'ee'], [/ū/g, 'oo'], [/ṛ/g, 'ri'], [/ṣ/g, 'sh'], [/ś/g, 'sh'], [/ṇ/g, 'n'], [/ṃ/g, 'm'], [/ḥ/g, 'h'], [/ṭ/g, 't'], [/ḍ/g, 'd']
];
function ttsText(s) { let t = String(s == null ? '' : s); for (const pair of PRON) t = t.replace(pair[0], pair[1]); return t; }

// Proportional sentence timings → SRT. Good enough for a narrated explainer:
// each sentence owns the slice of the scene proportional to its words.
function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  const p = (n, w) => String(n).padStart(w || 2, '0');
  return p(h) + ':' + p(m) + ':' + p(s) + ',' + p(r, 3);
}
function sceneCues(sentences, duration) {
  const list = (sentences || []).map((x) => String(x || '').trim()).filter(Boolean);
  if (!list.length) return [];
  const totalWords = list.reduce((n, s) => n + s.split(/\s+/).length, 0) || 1;
  let cum = 0; const cues = [];
  for (const s of list) {
    const w = s.split(/\s+/).length;
    const start = (cum / totalWords) * duration;
    cum += w;
    const end = (cum / totalWords) * duration;
    cues.push({ start, end, text: s });
  }
  return cues;
}
function buildSrt(cues) {
  return cues.map((c, i) => (i + 1) + '\r\n' + srtTime(c.start) + ' --> ' + srtTime(c.end) + '\r\n' + c.text + '\r\n').join('\r\n');
}
function buildVtt(cues) {
  const vocab = cues.map((c, i) => (i + 1) + '\n' + srtTime(c.start).replace(',', '.') + ' --> ' + srtTime(c.end).replace(',', '.') + '\n' + c.text + '\n');
  return 'WEBVTT\n\n' + vocab.join('\n');
}

// ---- hand-drawn palette (from scripts/lib/upsc-svg-figures.js) ----
const INK = '#1f2937';
const SHEET = '#fffdf7';
const MUTED = '#6b7280';
const FONT = "'Segoe Print','Bradley Hand','Chalkboard SE','Comic Sans MS',cursive";
const TONES = { ink: INK, gold: '#a9762f', navy: '#1b3a5b', red: '#8f2d2d', muted: MUTED };
function tone(t) { return TONES[t] || INK; }

const W = 1000, H = 560;            // scene canvas (viewBox)
const MARGIN = 40;

function textLines(lines, cx, cy, opts) {
  opts = opts || {};
  const size = opts.size || 17, fill = opts.fill || INK, weight = opts.weight || 650;
  const anchor = opts.anchor || 'middle';
  const lh = size * 1.25;
  const arr = Array.isArray(lines) ? lines : String(lines == null ? '' : lines).split('\n');
  const x = anchor === 'start' ? cx : anchor === 'end' ? cx : cx;
  const out = ['<text x="' + x + '" y="' + (cy - ((arr.length - 1) * lh) / 2) + '" text-anchor="' + anchor +
    '" font-size="' + size + '" font-weight="' + weight + '" fill="' + fill + '" font-family="' + FONT + '">'];
  arr.forEach((ln, i) => { out.push('<tspan x="' + x + '" dy="' + (i === 0 ? 0 : lh) + '">' + esc(ln) + '</tspan>'); });
  out.push('</text>');
  return out.join('');
}

// Resolve a spec's elements into ordered, absolutely-positioned shapes.
// Map a spoken phrase to a 0..1 position in the scene, by word count. This is
// how an element is cued to appear exactly when its words are spoken.
function narrationWords(narration) {
  return (Array.isArray(narration) ? narration.join(' ') : String(narration || ''))
    .toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(Boolean);
}
function wordFraction(phrase, narration) {
  const words = narrationWords(narration);
  const target = String(phrase || '').toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length || !target.length) return 0.2;
  for (let i = 0; i <= words.length - target.length; i++) {
    let ok = true;
    for (let j = 0; j < target.length; j++) { if (words[i + j] !== target[j]) { ok = false; break; } }
    if (ok) return Math.max(0.02, Math.min(0.96, i / words.length));
  }
  const idx = words.indexOf(target[0]);
  return idx >= 0 ? Math.max(0.02, Math.min(0.96, idx / words.length)) : 0.2;
}

function layout(scene) {
  const shapes = [];           // { inner, draw, box? , id? }
  const boxes = {};            // id -> {x,y,w,h}
  const seq = [];

  const push = (o) => {
    o.mode = o.mode || (o.drawEl ? 'ink' : (/clip-path=/.test(o.inner) ? 'write' : 'fill'));
    shapes.push(o); seq.push(o); return o;
  };

  // An illustration contributes ordered pieces first. It is either a library
  // illustration by name, or an inline SVG (a lesson's own passage cartoon).
  if (scene.illustration) {
    if (scene.illustration.svg) {
      const s = scene.illustration;
      const vb = (/viewBox="([^"]+)"/i.exec(s.svg) || [])[1] || '0 0 560 320';
      const inner = String(s.svg).replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
      const x = s.x != null ? s.x : 150, y = s.y != null ? s.y : 55, w = s.w || 700, h = s.h || 400;
      push({ mode: 'fill', at: 0.03, inner: '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
        '" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet">' + inner + '</svg>' });
    } else {
      for (const pc of illustrations.pieces(scene.illustration)) {
        push({ mode: pc.mode, drawEl: pc.mode === 'ink', inner: pc.svg, at: pc.at });
      }
    }
  }

  for (const el of (scene.elements || [])) {
    const wAt = el.word ? wordFraction(el.word, scene.narration) : null;
    if (el.kind === 'row') {
      const row = el;
      const n = row.boxes.length;
      const gap = row.gap == null ? 26 : row.gap;
      const availW = W - 2 * MARGIN;
      const defW = (availW - gap * (n - 1)) / n;
      let x = MARGIN;
      const h = row.h || 92;
      const y = row.y == null ? 120 : row.y;
      row.boxes.forEach((b, i) => {
        const w = b.w || (b.flex ? defW * b.flex : defW);
        boxes[b.id] = { x, y, w, h };
        const col = tone(b.tone);
        const fill = b.tone ? 'rgba(0,0,0,0.03)' : 'none';
        push({
          draw: false, id: b.id, at: wAt != null ? wAt : undefined,
          inner: '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="' + fill +
            '" stroke="' + col + '" stroke-width="2.4"/>' +
            textLines(b.label, x + w / 2, y + h / 2, { size: b.size || 16, fill: col })
        });
        x += w + gap;
      });
      continue;
    }
    if (el.kind === 'box') {
      const col = tone(el.tone);
      boxes[el.id] = { x: el.x, y: el.y, w: el.w, h: el.h };
      push({
        draw: false, id: el.id, at: wAt != null ? wAt : undefined,
        inner: '<rect x="' + el.x + '" y="' + el.y + '" width="' + el.w + '" height="' + el.h + '" rx="8" fill="' +
          (el.tone ? 'rgba(0,0,0,0.03)' : 'none') + '" stroke="' + col + '" stroke-width="2.4"/>' +
          textLines(el.label, el.x + el.w / 2, el.y + el.h / 2, { size: el.size || 16, fill: col })
      });
      continue;
    }
    if (el.kind === 'arrow') {
      const a = boxes[el.from], b = boxes[el.to];
      if (!a || !b) continue;
      const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      // trim to edge of the target on the dominant axis
      let x2 = bx, y2 = by;
      const dx = bx - ax, dy = by - ay;
      if (Math.abs(dx) > Math.abs(dy)) x2 = bx - Math.sign(dx) * (b.w / 2 + 4);
      else y2 = by - Math.sign(dy) * (b.h / 2 + 4);
      push({
        draw: true, drawEl: true, at: wAt != null ? wAt : undefined,
        inner: '<line x1="' + ax + '" y1="' + ay + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + INK +
          '" stroke-width="2.2" marker-end="url(#arw)"/>' +
          (el.label ? textLines(el.label, (ax + x2) / 2, (ay + y2) / 2 - 10, { size: 14, fill: MUTED }) : '')
      });
      continue;
    }
    if (el.kind === 'label') {
      push({ draw: false, at: wAt != null ? wAt : undefined, inner: textLines(el.text, el.x, el.y, { size: el.size || 18, fill: tone(el.tone), anchor: el.anchor, weight: el.weight }) });
      continue;
    }
    if (el.kind === 'hr') {
      push({ draw: true, drawEl: true, at: wAt != null ? wAt : undefined, inner: '<line x1="' + el.x1 + '" y1="' + el.y1 + '" x2="' + el.x2 + '" y2="' + el.y2 + '" stroke="' + (el.tone ? tone(el.tone) : INK) + '" stroke-width="2"/>' });
      continue;
    }
    if (el.kind === 'icon') {
      push({ draw: true, drawEl: true, at: wAt != null ? wAt : undefined, inner: iconMarkup(el) });
      continue;
    }
    if (el.kind === 'illustration') {
      // A full drawn figure (Vishnu, Shiva, Devi, temple…) — each stroke is its
      // own animated piece on its own `at` cue. A `word` on the element shifts
      // the whole figure to the beat where it is spoken.
      const base = wAt != null ? wAt : null;
      for (const pc of illustrations.pieces(el.illustration)) {
        const a = base != null ? Math.min(0.95, base + (pc.at || 0) * 0.12) : pc.at;
        push({ mode: pc.mode, drawEl: pc.mode === 'ink', inner: pc.svg, at: a, anim: pc.anim });
      }
      continue;
    }
    if (el.kind === 'motion') {
      // A sketch that physically moves/rotates/scales as the narration runs —
      // e.g. two plates sliding toward each other, a slab rotating down.
      const base = wAt != null ? wAt : (el.at != null ? el.at : 0.1);
      push({
        mode: el.mode || 'fill', at: base,
        anim: { dx: el.dx || 0, dy: el.dy || 0, rot: el.rot || 0, scale: el.scale || 0, dur: el.dur != null ? el.dur : 0.6 },
        inner: el.svg || (el.icon ? iconMarkup(el) : '')
      });
      continue;
    }
    if (el.kind === 'dateline') {
      // A year/era card, e.g. "early 20th century" or "1919".
      const base = wAt != null ? wAt : (el.at != null ? el.at : 0.1);
      push({ mode: 'write', at: base, inner: writeText(el.text || '', el.x || 500, el.y || 120, el.size || 40, tone(el.tone || 'gold'), el.w) });
      continue;
    }
    if (el.kind === 'person') {
      // A portrait bust with a name plate — enough to depict "Albert" etc.
      const base = wAt != null ? wAt : (el.at != null ? el.at : 0.1);
      push({ mode: 'fill', at: base, inner: portrait(el) });
      continue;
    }
    if (el.kind === 'callout') {
      // A highlighted key term with a hand-drawn underline.
      const base = wAt != null ? wAt : (el.at != null ? el.at : 0.1);
      push({ mode: 'fill', at: base, inner: callout(el) });
      continue;
    }
  }
  return { shapes, boxes };
}

let _wt = 0;
function writeText(text, x, y, size, colour, width) {
  const id = 'cw' + (_wt++);
  const w = width || Math.max(140, String(text).length * size * 0.6);
  return '<defs><clipPath id="' + id + '"><rect x="' + (x - w / 2) + '" y="' + (y - size) + '" width="0" height="' + (size * 1.5) +
    '" data-w="' + w + '"/></clipPath></defs>' +
    '<g clip-path="url(#' + id + ')"><text x="' + x + '" y="' + y + '" font-size="' + size + '" font-weight="700" fill="' + colour +
    '" font-family="' + FONT + '" text-anchor="middle">' + esc(text) + '</text></g>';
}
function portrait(el) {
  const x = el.x != null ? el.x : 500, y = el.y != null ? el.y : 250, s = el.size || 150;
  const c = tone(el.tone || 'ink');
  let out = '<circle cx="' + x + '" cy="' + (y - s * 0.05) + '" r="' + s * 0.16 + '" fill="' + SHEET + '" stroke="' + c + '" stroke-width="2.6"/>';
  out += '<path d="M' + (x - s * 0.30) + ' ' + (y + s * 0.42) + ' Q' + x + ' ' + (y + s * 0.02) + ' ' + (x + s * 0.30) + ' ' + (y + s * 0.42) +
    ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="2.6"/>';
  if (el.name) out += writeText(el.name, x, y + s * 0.62, 20, c, s * 0.9);
  return out;
}
function callout(el) {
  const x = el.x != null ? el.x : 500, y = el.y != null ? el.y : 300, size = el.size || 26;
  const c = tone(el.tone || 'gold');
  const w = Math.max(120, String(el.text || '').length * size * 0.5);
  return textLines(el.text || '', x, y, { size: size, fill: INK, weight: 700 }) +
    '<path d="M' + (x - w / 2) + ' ' + (y + size * 0.7) + ' Q' + x + ' ' + (y + size * 0.95) + ' ' + (x + w / 2) + ' ' + (y + size * 0.7) +
    '" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/>';
}

// A few simple line icons drawn with the pen (objects stay separate so they animate).
function iconMarkup(el) {
  const x = el.x, y = el.y, s = el.size || 60, c = tone(el.tone);
  const sw = 2.4;
  if (el.icon === 'book') {
    return '<path d="M' + x + ' ' + (y + s) + ' L' + x + ' ' + y + ' Q' + (x + s / 2) + ' ' + (y - s * 0.12) + ' ' + (x + s) + ' ' + y +
      ' L' + (x + s) + ' ' + (y + s) + ' Q' + (x + s / 2) + ' ' + (y + s * 0.88) + ' ' + x + ' ' + (y + s) + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<line x1="' + (x + s / 2) + '" y1="' + (y - s * 0.08) + '" x2="' + (x + s / 2) + '" y2="' + (y + s * 0.9) + '" stroke="' + c + '" stroke-width="' + sw + '"/>';
  }
  if (el.icon === 'scroll') {
    return '<rect x="' + (x + s * 0.12) + '" y="' + (y + s * 0.12) + '" width="' + s * 0.76 + '" height="' + s * 0.76 + '" rx="4" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<line x1="' + (x + s * 0.28) + '" y1="' + (y + s * 0.36) + '" x2="' + (x + s * 0.72) + '" y2="' + (y + s * 0.36) + '" stroke="' + c + '" stroke-width="2"/>' +
      '<line x1="' + (x + s * 0.28) + '" y1="' + (y + s * 0.52) + '" x2="' + (x + s * 0.72) + '" y2="' + (y + s * 0.52) + '" stroke="' + c + '" stroke-width="2"/>' +
      '<line x1="' + (x + s * 0.28) + '" y1="' + (y + s * 0.68) + '" x2="' + (x + s * 0.6) + '" y2="' + (y + s * 0.68) + '" stroke="' + c + '" stroke-width="2"/>';
  }
  if (el.icon === 'temple') {
    return '<path d="M' + (x + s / 2) + ' ' + y + ' L' + (x + s * 0.9) + ' ' + (y + s * 0.42) + ' L' + (x + s * 0.1) + ' ' + (y + s * 0.42) + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<rect x="' + (x + s * 0.2) + '" y="' + (y + s * 0.42) + '" width="' + s * 0.6 + '" height="' + s * 0.5 + '" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<line x1="' + (x + s / 2) + '" y1="' + (y - s * 0.06) + '" x2="' + (x + s / 2) + '" y2="' + y + '" stroke="' + c + '" stroke-width="' + sw + '"/>';
  }
  if (el.icon === 'flame') {
    return '<path d="M' + (x + s / 2) + ' ' + y + ' Q' + (x + s * 0.95) + ' ' + (y + s * 0.5) + ' ' + (x + s / 2) + ' ' + (y + s) +
      ' Q' + (x + s * 0.05) + ' ' + (y + s * 0.5) + ' ' + (x + s / 2) + ' ' + y + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>';
  }
  if (el.icon === 'coin') {
    return '<circle cx="' + (x + s / 2) + '" cy="' + (y + s / 2) + '" r="' + s * 0.42 + '" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      textLines(el.text || '₹', x + s / 2, y + s / 2 + 1, { size: s * 0.42, fill: c });
  }
  if (el.icon === 'map') {
    // a rough subcontinent outline (stylised, not geographic)
    return '<path d="M' + (x + s * 0.5) + ' ' + y + ' Q' + (x + s * 0.95) + ' ' + (y + s * 0.35) + ' ' + (x + s * 0.68) + ' ' + (y + s * 0.68) +
      ' Q' + (x + s * 0.5) + ' ' + (y + s * 0.98) + ' ' + (x + s * 0.3) + ' ' + (y + s * 0.62) +
      ' Q' + (x + s * 0.05) + ' ' + (y + s * 0.3) + ' ' + (x + s * 0.5) + ' ' + y + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>';
  }
  if (el.icon === 'dot') {
    return '<circle cx="' + (x + s / 2) + '" cy="' + (y + s / 2) + '" r="' + s * 0.2 + '" fill="' + c + '" stroke="none"/>';
  }
  if (el.icon === 'sun') {
    let g = '<circle cx="' + (x + s / 2) + '" cy="' + (y + s / 2) + '" r="' + s * 0.22 + '" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>';
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, r1 = s * 0.28, r2 = s * 0.42;
      g += '<line x1="' + (x + s / 2 + Math.cos(a) * r1) + '" y1="' + (y + s / 2 + Math.sin(a) * r1) + '" x2="' + (x + s / 2 + Math.cos(a) * r2) + '" y2="' + (y + s / 2 + Math.sin(a) * r2) + '" stroke="' + c + '" stroke-width="' + sw + '" stroke-linecap="round"/>';
    }
    return g;
  }
  if (el.icon === 'wind') {
    return '<path d="M' + x + ' ' + (y + s * 0.3) + ' Q' + (x + s * 0.5) + ' ' + (y + s * 0.15) + ' ' + (x + s) + ' ' + (y + s * 0.3) + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linecap="round"/>' +
      '<path d="M' + x + ' ' + (y + s * 0.55) + ' Q' + (x + s * 0.5) + ' ' + (y + s * 0.4) + ' ' + (x + s * 0.85) + ' ' + (y + s * 0.55) + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linecap="round"/>';
  }
  if (el.icon === 'fish') {
    return '<path d="M' + x + ' ' + (y + s * 0.5) + ' Q' + (x + s * 0.4) + ' ' + (y + s * 0.15) + ' ' + (x + s * 0.8) + ' ' + (y + s * 0.5) + ' Q' + (x + s * 0.4) + ' ' + (y + s * 0.85) + ' ' + x + ' ' + (y + s * 0.5) + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<path d="M' + x + ' ' + (y + s * 0.5) + ' L' + (x - s * 0.2) + ' ' + (y + s * 0.3) + ' L' + (x - s * 0.2) + ' ' + (y + s * 0.7) + ' Z" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      '<circle cx="' + (x + s * 0.62) + '" cy="' + (y + s * 0.42) + '" r="' + s * 0.03 + '" fill="' + c + '"/>';
  }
  if (el.icon === 'plant') {
    let g = '<circle cx="' + (x + s / 2) + '" cy="' + (y + s / 2) + '" r="' + s * 0.42 + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '"/>';
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; g += '<circle cx="' + (x + s / 2 + Math.cos(a) * s * 0.22) + '" cy="' + (y + s / 2 + Math.sin(a) * s * 0.22) + '" r="' + s * 0.05 + '" fill="' + c + '"/>'; }
    return g;
  }
  if (el.icon === 'co2') {
    return '<circle cx="' + (x + s / 2) + '" cy="' + (y + s / 2) + '" r="' + s * 0.4 + '" fill="' + SHEET + '" stroke="' + c + '" stroke-width="' + sw + '"/>' +
      textLines('CO₂', x + s / 2, y + s / 2 + 1, { size: s * 0.34, fill: c });
  }
  if (el.icon === 'wave') {
    return '<path d="M' + x + ' ' + (y + s * 0.5) + ' Q' + (x + s * 0.2) + ' ' + (y + s * 0.2) + ' ' + (x + s * 0.4) + ' ' + (y + s * 0.5) + ' Q' + (x + s * 0.6) + ' ' + (y + s * 0.8) + ' ' + (x + s * 0.8) + ' ' + (y + s * 0.5) + ' Q' + (x + s * 0.9) + ' ' + (y + s * 0.3) + ' ' + (x + s) + ' ' + (y + s * 0.5) + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linecap="round"/>';
  }
  if (el.icon === 'arrow-r' || el.icon === 'arrow-l' || el.icon === 'arrow-up' || el.icon === 'arrow-down') {
    const Y = y + s / 2;
    if (el.icon === 'arrow-r') return '<line x1="' + x + '" y1="' + Y + '" x2="' + (x + s) + '" y2="' + Y + '" stroke="' + c + '" stroke-width="' + sw + '" marker-end="url(#arw)"/>';
    if (el.icon === 'arrow-l') return '<line x1="' + (x + s) + '" y1="' + Y + '" x2="' + x + '" y2="' + Y + '" stroke="' + c + '" stroke-width="' + sw + '" marker-end="url(#arw)"/>';
    if (el.icon === 'arrow-up') return '<line x1="' + (x + s / 2) + '" y1="' + (y + s) + '" x2="' + (x + s / 2) + '" y2="' + y + '" stroke="' + c + '" stroke-width="' + sw + '" marker-end="url(#arw)"/>';
    return '<line x1="' + (x + s / 2) + '" y1="' + y + '" x2="' + (x + s / 2) + '" y2="' + (y + s) + '" stroke="' + c + '" stroke-width="' + sw + '" marker-end="url(#arw)"/>';
  }
  return '';
}

function buildSceneSvg(scene) {
  const { shapes } = layout(scene);
  const n = shapes.length;
  const body = shapes.map((s, i) => {
    const at = s.at != null ? s.at : (0.10 + (0.72 * i) / Math.max(1, n));
    const mode = s.mode || 'fill';
    const anim = s.anim;
    let cls = 'el' + (mode === 'ink' ? ' draw' : '') + (mode === 'write' ? ' write' : '') + (anim ? ' motion' : '');
    let extra = '';
    if (anim) {
      extra = ' data-anim="1"' +
        ' data-dx="' + (anim.dx || 0) + '" data-dy="' + (anim.dy || 0) + '"' +
        ' data-rot="' + (anim.rot || 0) + '" data-scale="' + (anim.scale || 0) + '"' +
        ' data-adur="' + (anim.dur != null ? anim.dur : 0.6) + '"';
    }
    return '<g class="' + cls + '" data-at="' + at.toFixed(3) + '" data-dur="0.10"' + extra + '>' + s.inner + '</g>';
  }).join('\n');
  return '<svg class="scene" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><marker id="arw" markerWidth="12" markerHeight="12" refX="9" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="' + INK + '"/></marker></defs>' +
    '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + SHEET + '"/>' +
    body + '</svg>';
}

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:${SHEET};color:${INK};
  font-family:'Segoe UI',system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.stage{position:absolute;inset:0;padding:40px 52px 96px;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid ${INK};
  padding-bottom:12px;margin-bottom:14px}
.top .kick{font-family:${FONT};font-size:22px;font-weight:700;color:${INK}}
.top .num{font-size:15px;letter-spacing:.16em;text-transform:uppercase;color:${MUTED}}
.topic{font-family:${FONT};font-size:30px;font-weight:700;color:${INK};margin:6px 0 2px}
.frame{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.scene{width:100%;height:100%}
.el{opacity:0}
.cap{position:absolute;left:52px;right:52px;bottom:34px;font-family:${FONT};font-size:24px;line-height:1.35;
  color:${INK};text-align:center;border-top:1.5px dashed rgba(31,41,55,.35);padding-top:14px}
.shows{font-family:${FONT};font-size:17px;color:${MUTED};margin:0 0 6px;font-style:italic}
.transcript{position:absolute;left:52px;right:52px;bottom:24px;font-family:${FONT};font-size:22px;line-height:1.35;
  text-align:center;color:${INK}}
.transcript .sent{display:none}
.transcript .sent.on{display:inline}
`;

function sceneHtml(scene, meta) {
  const kick = esc(scene.topic || scene.title || '');
  const num = 'Scene ' + String(meta.index + 1).padStart(2, '0') + ' / ' + String(meta.total).padStart(2, '0');
  const sents = (Array.isArray(scene.narration) ? scene.narration : [String(scene.narration || '')]).map((x) => String(x || '').trim()).filter(Boolean);
  const transcript = sents.map((s, i) => '<span class="sent" data-i="' + i + '">' + esc(s) + '</span>').join(' ');
  const shows = scene.caption ? '<div class="shows">' + esc(scene.caption) + '</div>' : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="stage">
  <div class="top"><span class="kick">${esc(meta.series || scene.series || '')}</span><span class="num">${num}</span></div>
  <div class="topic">${esc(scene.topic || '')}</div>
  ${shows}
  <div class="frame">${buildSceneSvg(scene)}</div>
  <div class="transcript" id="tr">${transcript}</div>
</div>
<script>
(function(){
  function clamp(v){return Math.max(0,Math.min(1,v));}
  var ws = document.querySelectorAll('.transcript .sent');
  function seek(p){
    document.querySelectorAll('.el').forEach(function(el){
      var at=parseFloat(el.dataset.at||'0'), d=parseFloat(el.dataset.dur||'0.1');
      var lp=clamp((p-at)/d);
      if(el.classList.contains('write')){
        var r=el.querySelector('clipPath rect');
        if(r){ var full=parseFloat(r.getAttribute('data-w')||'0'); if(full>0) r.setAttribute('width', (full*lp).toFixed(1)); }
        el.style.opacity = 1;
      } else if(el.classList.contains('motion')){
        var ad=parseFloat(el.dataset.adur||'0.6'); var mp=clamp((p-at)/ad);
        var dx=(parseFloat(el.dataset.dx||'0'))*mp, dy=(parseFloat(el.dataset.dy||'0'))*mp;
        var rot=(parseFloat(el.dataset.rot||'0'))*mp, sc=1+(parseFloat(el.dataset.scale||'0'))*mp;
        el.style.opacity = (p>=at?1:0);
        el.style.transformOrigin='center';
        el.style.transform='translate('+dx+'px,'+dy+'px) rotate('+rot+'deg) scale('+sc+')';
      } else if(el.classList.contains('draw')){
        el.querySelectorAll('path,line,polyline,polygon').forEach(function(s){
          var len=0; try{ len=s.getTotalLength(); }catch(e){}
          if(len>1){ s.style.strokeDasharray=len; s.style.strokeDashoffset=len*(1-lp); }
        });
        el.style.opacity = (p>=at?1:0);
      } else {
        el.style.opacity=lp;
        el.style.transform='translateY('+((1-lp)*14)+'px)';
      }
    });
    // Caption: reveal sentence by sentence as it is spoken (readable, not
    // word-by-word). The VISUALS are what build up phrase by phrase.
    var ss = document.querySelectorAll('.transcript .sent');
    var on = Math.floor((p||0) * ss.length);
    for (var i=0;i<ss.length;i++){ if(i===on) ss[i].classList.add('on'); else ss[i].classList.remove('on'); }
  }
  window.__seek=seek; seek(0);
})();
</script></body></html>`;
}

async function renderScenes(spec, opts) {
  const { chromium } = require('playwright');
  const outDir = path.resolve(opts.outDir);
  const framesRoot = path.join(outDir, 'frames');
  const clipsDir = path.join(outDir, 'clips');
  fs.mkdirSync(framesRoot, { recursive: true });
  fs.mkdirSync(clipsDir, { recursive: true });
  const width = opts.width || 1920, height = opts.height || 1080;
  const fps = opts.fps || 12;
  const scenes = spec.scenes || [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const clips = [];
  const parts = [];
  const allCues = [];
  let total = 0;
  let audioFiles = opts.audioFiles || null;
  if (!audioFiles && opts.tts === 'piper') audioFiles = synthesize(scenes, outDir, opts);
  try {
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const dir = path.join(framesRoot, String(i).padStart(3, '0'));
      fs.mkdirSync(dir, { recursive: true });
      await page.setContent(sceneHtml(scene, { index: i, total: scenes.length, series: spec.series }), { waitUntil: 'load' });

      // Narration first (the scene lasts as long as it is spoken).
      let wav = null, audioDur = 0;
      const nar = (Array.isArray(scene.narration) ? scene.narration.join(' ') : String(scene.narration || '')).trim();
      if (audioFiles && audioFiles[i] && audioFiles[i].duration > 0) {
        wav = audioFiles[i].file;
        audioDur = audioFiles[i].duration;
      } else if (opts.tts && opts.tts !== 'none' && nar) {
        wav = path.join(dir, 'voice.wav');
        try {
          if (opts.tts === 'piper') piper(ttsText(nar), wav, opts.piperModel);
          else sapi(ttsText(nar), wav);
          audioDur = ffprobeDuration(wav);
        } catch (e) { console.error('  tts failed on scene ' + i + ': ' + e.message); wav = null; audioDur = 0; }
      }
      const est = Math.max(6, nar.split(/\s+/).filter(Boolean).length / 2.4);
      const duration = audioDur ? audioDur + 0.5 : est;
      // Captions: sentence cues → an SRT burned into the clip, and saved for
      // the site (a .srt and .vtt sidecar) so the video has real subtitles.
      const cues = sceneCues(scene.narration, duration);
      const srtRel = (opts.captions !== false && cues.length) ? 'captions.srt' : null;
      if (srtRel) fs.writeFileSync(path.join(dir, srtRel), buildSrt(cues));
      for (const c of cues) allCues.push({ start: total + c.start, end: total + c.end, text: c.text });
      // Sample frames across the WHOLE scene (not just the intro) so the
      // word-by-word transcript and motion stay in sync with the narration.
      const MAXFRAMES = parseInt(opts.maxFrames || 0, 10) || 300;
      let sampleFps = fps;
      if (duration * sampleFps > MAXFRAMES) sampleFps = Math.max(1.5, MAXFRAMES / duration);
      const frames = Math.max(2, Math.round(duration * sampleFps));

      for (let f = 0; f < frames; f++) {
        const p = frames === 1 ? 1 : f / (frames - 1);
        await page.evaluate((x) => window.__seek(x), p);
        await page.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.png') });
      }
      const clip = path.join(clipsDir, 'clip-' + String(i).padStart(3, '0') + '.mp4');
      const fadeD = Math.min(0.45, duration / 6);
      const vf = 'fade=t=in:st=0:d=' + fadeD.toFixed(2) +
        ',fade=t=out:st=' + Math.max(0, duration - fadeD).toFixed(2) + ':d=' + fadeD.toFixed(2) +
        ',format=yuv420p';
      const args = ['-y', '-framerate', sampleFps.toFixed(3), '-i', path.join(dir, '%05d.png')];
      if (wav) args.push('-i', wav);
      else args.push('-f', 'lavfi', '-t', duration.toFixed(3), '-i', 'anullsrc=r=44100:cl=stereo');
      args.push('-filter_complex', '[0:v]' + vf + '[v]', '-map', '[v]', '-map', '1:a', '-t', duration.toFixed(3),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '128k', '-shortest', clip);
      sh('ffmpeg', args);
      clips.push(clip);
      // Part = one scene, kept as its own file so the film is a playlist.
      let partFile = clip;
      if (opts.partsDir) {
        fs.mkdirSync(opts.partsDir, { recursive: true });
        partFile = path.join(opts.partsDir, 'part-' + String(i + 1).padStart(2, '0') + '.mp4');
        fs.copyFileSync(clip, partFile);
      }
      parts.push({ n: i + 1, topic: scene.topic || ('Scene ' + (i + 1)), file: partFile, duration: Math.round(duration) });
      total += duration;
      if (opts.onProgress) opts.onProgress(i + 1, scenes.length, scene, duration);
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
  } finally { await browser.close(); }

  const listFile = path.join(outDir, 'clips.txt');
  fs.writeFileSync(listFile, clips.map((c) => "file '" + path.resolve(c).replace(/'/g, "'\\''") + "'").join('\n') + '\n', 'utf8');
  const speechVideo = path.join(outDir, 'speech.mp4');
  sh('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', speechVideo]);

  // Music bed mixed under the narration on the full film. Parts stay clean.
  const video = opts.outFile || path.join(outDir, (spec.id || 'scene') + '.mp4');
  if (opts.musicPath && fs.existsSync(opts.musicPath)) {
    const bed = path.join(outDir, 'music-bed.wav');
    musicBed(total, opts.musicPath, bed);
    sh('ffmpeg', ['-y', '-i', speechVideo, '-i', bed,
      '-filter_complex', '[0:a]volume=1.0[a0];[1:a]volume=0.22[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', video]);
  } else {
    sh('ffmpeg', ['-y', '-i', speechVideo, '-c', 'copy', video]);
  }

  // Sidecars: burned captions are inside the clip; ship a .srt + .vtt so the
  // site player and any downloader have real subtitles, plus a chapters file.
  if (allCues.length && opts.captions !== false) {
    fs.writeFileSync(path.join(outDir, 'captions.srt'), buildSrt(allCues));
    fs.writeFileSync(path.join(outDir, 'captions.vtt'), buildVtt(allCues));
    fs.writeFileSync(path.join(outDir, 'chapters.txt'),
      allCues.map((c, i) => formatChapter(c.start, c.text)).join('\n') + '\n');
  }

  return { video, durationSec: Math.round(total), scenes: scenes.length, parts, captions: allCues.length ? { srt: path.join(outDir, 'captions.srt'), vtt: path.join(outDir, 'captions.vtt') } : null };
}

function formatChapter(t, text) {
  const srt = srtTime(t).replace(',', '.');
  return srt + ' ' + text.slice(0, 60);
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
  const specPath = arg('spec');
  if (!specPath) { console.error('need --spec <scene.json>'); process.exit(2); }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const first = parseInt(arg('first', '0'), 10) || 0;
  const only = parseInt(arg('only', '0'), 10) || 0;
  if (only > 0) spec.scenes = [spec.scenes[only - 1]].filter(Boolean);
  else if (first > 0) spec.scenes = spec.scenes.slice(0, first);
  const outDir = arg('out', path.join('out', 'scene-' + (spec.id || 'untitled')));
  const res = await renderScenes(spec, {
    outDir,
    width: parseInt(arg('width', '1920'), 10),
    height: parseInt(arg('height', '1080'), 10),
    fps: parseInt(arg('fps', '12'), 10),
    tts: arg('tts', process.env.SCENE_TTS || 'none'),
    piperModel: arg('piper-model', process.env.PIPER_MODEL || ''),
    voice: arg('voice', process.env.PIPER_VOICE || 'en_US-lessac-medium'),
    piperData: process.env.PIPER_DATA_DIR || '',
    partsDir: arg('parts', '') || '',
    musicPath: arg('music', '') || '',
    outFile: arg('outfile', path.join(outDir, (spec.id || 'scene') + '.mp4')),
    onProgress: (n, tot, s, dur) => console.log('  [' + n + '/' + tot + '] ' + (s.topic || '') + '  (' + dur.toFixed(1) + 's)')
  });
  console.log('RENDERED ' + res.video + '  (' + res.durationSec + 's, ' + res.scenes + ' scenes)');
}
if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });

module.exports = { buildSceneSvg, sceneHtml, renderScenes, layout };
