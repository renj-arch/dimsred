#!/usr/bin/env node
'use strict';
/*
 * patch-router-env.js — propagate the owner-supplied DeepSeek gateway keys into
 * every workflow on origin/main that already passes OPENROUTER_API_KEY, so the
 * shared router (scripts/lib/ollama.js) can use FastRouter / BazaarLink /
 * Abliteration wherever OpenRouter is available.
 *
 * Source of truth is origin/main (read via `git show`), not the possibly-stale
 * local worktree; the patched files are written back to disk so a follow-up
 * api-commit can push them. Idempotent.
 *
 *   node scripts/patch-router-env.js
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const ADD = [
  ['FASTROUTER_API_KEY', '${{ secrets.FASTROUTER_API_KEY }}'],
  ['BAZAARLINK_API_KEY', '${{ secrets.BAZAARLINK_API_KEY }}'],
  ['ABLITERATION_API_KEY', '${{ secrets.ABLITERATION_API_KEY }}']
];
const ANCHOR = 'OPENROUTER_API_KEY:';

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
}

const listed = git(['ls-tree', '-r', '--name-only', 'origin/main', '.github/workflows/'])
  .split('\n').map((s) => s.trim()).filter((f) => f.endsWith('.yml'));

let changed = 0, added = 0;
for (const rel of listed) {
  let src;
  try { src = git(['show', 'origin/main:' + rel]); } catch (e) { continue; }
  if (!src.includes(ANCHOR)) continue;
  const lines = src.split('\n');
  const out = [];
  let touched = false;
  const has = (k) => lines.some((l) => l.trim().startsWith(k + ':'));
  for (const line of lines) {
    out.push(line);
    if (line.includes(ANCHOR)) {
      const indent = line.match(/^\s*/)[0];
      for (const [key, val] of ADD) {
        if (has(key) || out.some((l) => l.trim().startsWith(key + ':'))) continue;
        out.push(indent + key + ': ' + val);
        added++; touched = true;
      }
    }
  }
  if (!touched) continue;
  const dest = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, out.join('\n'), 'utf8');
  changed++;
  console.log('patched ' + rel);
}
console.log('patch-router-env: ' + changed + ' workflow(s), ' + added + ' key line(s) added');
