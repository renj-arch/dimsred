#!/usr/bin/env node
// Build data/thin-course-queue.json: the thin course directories, thinnest first,
// so the expand/deepen lane has an explicit "what is missing" queue instead of
// rediscovering it. Reads the inventory written by audit-syllabus.js.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const AUDIT = path.join(ROOT, 'data', 'syllabus-audit.json');
const OUT = path.join(ROOT, 'data', 'thin-course-queue.json');
let inv;
try { inv = JSON.parse(fs.readFileSync(AUDIT, 'utf8')).inventory; } catch (e) { console.error('run audit-syllabus.js first'); process.exit(1); }
const queue = (inv.thin || []).slice().sort((a, b) => a.lessons - b.lessons).map((t) => ({ dir: t.dir, lessons: t.lessons, target: Math.max(6, t.lessons + 6) }));
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: queue.length, queue }, null, 1) + '\n');
console.log('thin-course-queue: ' + queue.length + ' course(s); thinnest ' + (queue[0] ? queue[0].dir : '-'));
