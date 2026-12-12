#!/usr/bin/env node
'use strict';
/**
 * author-strike.js — track failed authoring passes so the chain stops looping
 * on an un-authorable brief.
 *
 *   node scripts/film/author-strike.js --pass <id>
 *   node scripts/film/author-strike.js --fail <id> --reason "..." [--reap]
 *
 * After three failures a topic is marked "blocked" and the autopilot skips it.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SLATE = path.join(ROOT, 'data', 'film-slate.json');
const MAX = 3;

const args = process.argv.slice(2);
const val = (n) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : ''; };

function main() {
  let slate;
  try { slate = JSON.parse(fs.readFileSync(SLATE, 'utf8')); } catch (e) { console.error('author-strike: cannot read slate: ' + e.message); process.exitCode = 1; return; }
  slate.topics = slate.topics || [];
  const id = val('pass') || val('fail');

  if (args.includes('--reap')) {
    // Return a topic stuck in 'rendering' for > 7h to the queue.
    const cutoff = Date.now() - 7 * 3600 * 1000;
    let reaped = 0;
    for (const t of slate.topics) {
      if (t.status === 'rendering' && t.renderingAt && Date.parse(t.renderingAt) < cutoff) { t.status = 'research'; reaped++; }
    }
    fs.writeFileSync(SLATE, JSON.stringify(slate, null, 2) + '\n');
    console.log('author-strike reap: ' + reaped + ' topic(s) returned to research');
    return;
  }

  const topic = slate.topics.find((t) => t.id === id);
  if (!topic) { console.log('author-strike: topic not found: ' + id); return; }

  if (val('pass')) {
    topic.strikes = 0;
    topic.status = topic.status === 'ready' ? 'ready' : 'storyboard';
    console.log('author-strike: PASS ' + id);
  } else {
    topic.strikes = (topic.strikes || 0) + 1;
    topic.lastFailure = String(val('reason') || '').slice(0, 200);
    if (topic.strikes >= MAX) { topic.status = 'blocked'; console.log('author-strike: BLOCKED ' + id + ' after ' + topic.strikes + ' failures'); }
    else { topic.status = 'research'; console.log('author-strike: FAIL ' + id + ' (' + topic.strikes + '/' + MAX + ')'); }
  }
  fs.writeFileSync(SLATE, JSON.stringify(slate, null, 2) + '\n');
}

main();