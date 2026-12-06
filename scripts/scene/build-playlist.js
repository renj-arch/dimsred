#!/usr/bin/env node
'use strict';
/**
 * build-playlist.js — render a scene spec as a playlist of parts.
 *
 * Each scene becomes its own MP4 under media/scenes/<id>/part-NN.mp4 (so the
 * film can be watched part by part), the whole thing is concatenated to
 * media/scenes/<id>.mp4, and data/scenes/<id>.playlist.json lists the parts.
 *
 *   node scripts/scene/build-playlist.js --spec data/scenes/puranas.json --tts piper
 */
const fs = require('fs');
const path = require('path');
const { renderScenes } = require('./render-scene');

const ROOT = path.resolve(__dirname, '..', '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }

async function main() {
  const specPath = arg('spec');
  if (!specPath) { console.error('need --spec <scene.json>'); process.exit(2); }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const id = spec.id || path.basename(specPath, '.json');
  const partsDir = path.join(ROOT, 'media', 'scenes', id);
  const outDir = path.join(ROOT, 'out', 'playlist-' + id);
  fs.mkdirSync(partsDir, { recursive: true });

  const res = await renderScenes(spec, {
    outDir,
    partsDir,
    width: parseInt(arg('width', '1920'), 10),
    height: parseInt(arg('height', '1080'), 10),
    fps: parseInt(arg('fps', '12'), 10),
    tts: arg('tts', process.env.SCENE_TTS || 'none'),
    piperModel: arg('piper-model', process.env.PIPER_MODEL || ''),
    voice: arg('voice', process.env.PIPER_VOICE || 'en_US-lessac-medium'),
    piperData: process.env.PIPER_DATA_DIR || '',
    outFile: path.join(ROOT, 'media', 'scenes', id + '.mp4'),
    onProgress: (n, tot, s, dur) => console.log('  [' + n + '/' + tot + '] ' + (s.topic || '') + '  (' + dur.toFixed(1) + 's)')
  });

  // Ship the captions sidecars + chapters alongside the parts so the site
  // player can serve real subtitles and chapters.
  if (res.captions) {
    for (const side of ['captions.srt', 'captions.vtt', 'chapters.txt']) {
      const src = path.join(outDir, side);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(partsDir, side));
    }
  }

  const playlist = {
    id,
    series: spec.series || '',
    title: spec.title || '',
    factAudit: spec.factAudit || null,
    generatedAt: new Date().toISOString(),
    durationSec: res.durationSec,
    captions: res.captions ? {
      srt: path.relative(ROOT, res.captions.srt).replace(/\\/g, '/'),
      vtt: path.relative(ROOT, res.captions.vtt).replace(/\\/g, '/')
    } : null,
    chapters: res.captions ? path.relative(ROOT, path.join(path.dirname(res.captions.srt), 'chapters.txt')).replace(/\\/g, '/') : null,
    parts: res.parts.map((p) => ({
      n: p.n, topic: p.topic, duration: p.duration,
      file: path.relative(ROOT, p.file).replace(/\\/g, '/')
    }))
  };
  const plPath = path.join(ROOT, 'data', 'scenes', id + '.playlist.json');
  fs.writeFileSync(plPath, JSON.stringify(playlist, null, 2) + '\n');

  console.log('PLAYLIST ' + id + ': ' + res.parts.length + ' parts, ' + res.durationSec + 's');
  console.log('  full film: ' + path.relative(ROOT, res.video).replace(/\\/g, '/'));
  console.log('  manifest : data/scenes/' + id + '.playlist.json');
}
main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
