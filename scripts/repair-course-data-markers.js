#!/usr/bin/env node
'use strict';
// Repair merge-conflict marker lines in scripts/course-data.json before a lane
// tries to parse it. Removes marker lines; if the file still does not parse it
// leaves it untouched and exits non-zero (fail loud, do not corrupt).
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'scripts', 'course-data.json');
let raw;
try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { process.exit(0); }
try { JSON.parse(raw); process.exit(0); } catch (e) {}
const cleaned = raw.split(/\r?\n/).filter((l) => !/^(<<<<<<< |=======\s*$|>>>>>>> |\|\|\|\|\|\|\| )/.test(l)).join('\n');
try {
  const doc = JSON.parse(cleaned);
  fs.writeFileSync(file, JSON.stringify(doc), 'utf8');
  console.log('repair-course-data-markers: removed conflict markers from course-data.json');
} catch (e) {
  console.error('repair-course-data-markers: still invalid after marker removal: ' + e.message);
  process.exit(1);
}
