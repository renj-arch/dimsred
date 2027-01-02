#!/usr/bin/env node
/*
 * The addenda store: generated lesson sections that are injected into
 * hand-built pages at deploy time.
 *
 * It used to be one file, scripts/course-addons.json, and it grew to 100.04 MB
 * -- past GitHub's per-file limit. Every publish then failed with
 * "GH001: Large files detected", so expanded lessons could not be committed at
 * all. The store is now the same logical map split across shards in
 * scripts/course-addons/part-NN.json, each a few megabytes, keyed by a stable
 * hash so a key always lands in the same shard.
 *
 *   const addons = require('./lib/course-addons');
 *   const { keys } = addons.load();      // merged map: key -> { html, files, ... }
 *   addons.save({ keys });               // rewrite every shard from the map
 *
 * The legacy monolithic file is still read when present (so a checkout that
 * predates the migration keeps working) and shards win on conflict.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const SCRIPTS = path.join(ROOT, 'scripts');
const LEGACY = path.join(SCRIPTS, 'course-addons.json');
const DIR = path.join(SCRIPTS, 'course-addons');
const SHARDS = 24;
const PART_RE = /^part-\d+\.json$/;

function shardFor(key) {
  const digest = crypto.createHash('sha1').update(String(key)).digest();
  return digest.readUInt16BE(0) % SHARDS;
}

function shardPath(i) {
  return path.join(DIR, 'part-' + String(i).padStart(2, '0') + '.json');
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function shardFiles(dir) {
  const base = dir || DIR;
  try {
    return fs.readdirSync(base).filter((f) => PART_RE.test(f)).sort().map((f) => path.join(base, f));
  } catch {
    return [];
  }
}

function load(opts) {
  const keys = {};
  const options = opts || {};
  if (options.legacy !== false) {
    const legacy = readJson(LEGACY);
    if (legacy && legacy.keys && typeof legacy.keys === 'object') Object.assign(keys, legacy.keys);
  }
  for (const file of shardFiles(options.dir)) {
    const shard = readJson(file);
    if (shard && shard.keys && typeof shard.keys === 'object') Object.assign(keys, shard.keys);
  }
  return { keys };
}

/*
 * Rewrite every shard from a complete map. Writing all shards (rather than the
 * touched ones) is what keeps a key deleted on main from being resurrected by
 * a stale in-flight run, and it drops any shard that has become empty.
 */
function save(doc, opts) {
  const keys = (doc && doc.keys) || {};
  const dir = (opts && opts.dir) || DIR;
  fs.mkdirSync(dir, { recursive: true });
  const buckets = Array.from({ length: SHARDS }, () => ({}));
  for (const key of Object.keys(keys)) buckets[shardFor(key)][key] = keys[key];
  for (let i = 0; i < SHARDS; i++) {
    const file = path.join(dir, 'part-' + String(i).padStart(2, '0') + '.json');
    if (!Object.keys(buckets[i]).length) {
      try { fs.unlinkSync(file); } catch { /* already absent */ }
      continue;
    }
    fs.writeFileSync(file, JSON.stringify({ keys: buckets[i] }), 'utf8');
  }
  return dir;
}

function legacyExists() {
  return fs.existsSync(LEGACY);
}

module.exports = {
  load,
  save,
  shardFor,
  shardFiles,
  legacyExists,
  SHARDS,
  DIR,
  LEGACY,
};