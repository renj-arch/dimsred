const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/Renjith/Desktop/icode (2)/study';

const PHRASES = [
  /\bRemove the duplicate sentence\.?\s*/gi,
  /\bThis is a factual error\.?\s*/gi,
  /\bAccording to the lesson\s*\??\s*/gi,
  /\bAccording to the passage\s*\??\s*/gi
];

function walk(dir, out) {
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.github') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f);
  }
  return out;
}
const files = walk(ROOT, []);
let changed = 0, hits = 0;
for (const f of files) {
  let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  // Preserve script/style regions untouched.
  const parts = html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/i);
  let c = 0;
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) continue; // script/style
    const before = parts[i];
    for (const re of PHRASES) parts[i] = parts[i].replace(re, () => { c++; return ''; });
  }
  if (c > 0) {
    fs.writeFileSync(f, parts.join(''), 'utf8');
    changed++; hits += c;
    console.log('cleaned ' + c + '  ' + path.relative(ROOT, f).replace(/\\/g, '/'));
  }
}
console.log('cleanup-leaks: ' + changed + ' file(s), ' + hits + ' phrase(s) removed');