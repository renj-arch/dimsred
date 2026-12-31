#!/usr/bin/env node
'use strict';
// Union two versions of a course-state JSON file by key so concurrent expand
// lanes never drop each other's lessons. Called by ci-push.sh:
//   node scripts/merge-course-state.js remote.json ours.json out.json
const fs = require('fs');

function read(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}
function later(a, b) {
  // Return whichever object has the newer updated/at timestamp.
  const ta = String((a && (a.updated || a.at)) || '');
  const tb = String((b && (b.updated || b.at)) || '');
  if (ta && tb) return ta >= tb ? a : b;
  if (ta) return a;
  if (tb) return b;
  return b;
}
function merge(remote, ours) {
  if (Array.isArray(remote) && Array.isArray(ours)) {
    const seen = new Set();
    const out = [];
    for (const x of remote.concat(ours)) {
      const k = JSON.stringify(x);
      if (!seen.has(k)) { seen.add(k); out.push(x); }
    }
    return out;
  }
  if (remote && ours && typeof remote === 'object' && typeof ours === 'object' && !Array.isArray(remote) && !Array.isArray(ours)) {
    const out = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(ours)])) {
      if (!(k in remote)) { out[k] = ours[k]; continue; }
      if (!(k in ours)) { out[k] = remote[k]; continue; }
      const a = remote[k], b = ours[k];
      if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
        const m = merge(a, b);
        if (typeof a.passes === 'number' && typeof b.passes === 'number' && a.passes !== b.passes) {
          m.passes = Math.max(a.passes, b.passes);
          // Keep the metadata of whichever side has the higher pass count.
          if (a.passes > b.passes) { if (a.at) m.at = a.at; if (a.role) m.role = a.role; }
        }
        out[k] = m;
      } else if (typeof a === 'string' && typeof b === 'string') {
        if (/^\d{4}-\d{2}-\d{2}T/.test(a) && /^\d{4}-\d{2}-\d{2}T/.test(b)) out[k] = a >= b ? a : b;
        else out[k] = b.length >= a.length ? b : a;
      } else {
        out[k] = later(a, b);
      }
    }
    return out;
  }
  return later(remote, ours);
}
const remotePath = process.argv[2], oursPath = process.argv[3], outPath = process.argv[4];
if (!remotePath || !oursPath || !outPath) {
  console.error('usage: node scripts/merge-course-state.js remote.json ours.json out.json');
  process.exit(1);
}
const remote = read(remotePath), ours = read(oursPath);
if (remote == null || ours == null) {
  console.error('merge-course-state: one side is not valid JSON; leaving ours unchanged');
  process.exit(0);
}
const merged = merge(remote, ours);
fs.writeFileSync(outPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
console.log('merge-course-state: merged ' + remotePath + ' + ' + oursPath + ' -> ' + outPath);
