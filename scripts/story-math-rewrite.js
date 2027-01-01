#!/usr/bin/env node
'use strict';
/**
 * Story-first rewrite lane for the /math concept-map lessons.
 *
 * Reads the lesson links from math.html, finds lessons that are not yet in the
 * vlymbooq "story-first + AHA! moment + diagram" style (the JEE Vector & 3D
 * template), and rewrites them in batches with strict preservation checks:
 *   - every original h2/h3 heading must survive
 *   - >=85% of numeric tokens must survive
 *   - length must be >=85% of the original lesson body
 *   - no scripts/styles/links/images/markdown; inline SVG diagram required
 *   - practice questions and everything outside .lesson-body are untouched
 *
 * State: data/story-math-state.json (done/failed per lesson).
 * Env: STORY_MATH_COUNT (default 2), STORY_MATH_DEADLINE_MIN (default 60).
 */
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');
const ROOT = path.resolve(__dirname, '..');
const HUBS = ['math.html', 'physics.html', 'chemistry.html', 'biology.html'].map((f) => path.join(ROOT, f));
const STATE_FILE = path.join(ROOT, 'data', 'story-math-state.json');
const COUNT = Math.max(1, parseInt(process.env.STORY_MATH_COUNT || '2', 10) || 2);
const DEADLINE_MIN = Math.max(5, parseInt(process.env.STORY_MATH_DEADLINE_MIN || '60', 10) || 60);
const DRY = process.argv.includes('--dry');

const STYLE_SYSTEM = `You are rewriting an Indian competitive-exam mathematics/physics/chemistry lesson into the exact teaching style of vlymbooq's "Vector & 3D Geometry" lesson: story-first, visual, intuitive, with "AHA!" moments — never dry textbook prose.

STYLE REQUIREMENTS:
- Open each major idea with a concrete story, picture or everyday analogy (pirate map, room corner, shadow, railway tracks, door hinge, etc.). Make the reader SEE the idea before the formula.
- Use short, clear paragraphs and friendly language. Explain WHY a formula works and what it means geometrically.
- Keep formulas, symbols and definitions exact and readable (Unicode: × ÷ ≤ ≥ √ π θ ² ³).
- Add at least one inline <svg> diagram in this fragment (simple shapes, arrows, labels). Use <animate> or <animateTransform> for a subtle motion when it helps explain a changing quantity; otherwise a clear static diagram is fine. Keep SVG self-contained.
- Use callout boxes for key insights:
  <div class="tip-box"><div class="tip-title">AHA! Moment</div><div class="tip-text">...</div></div>
- Keep worked examples step-by-step. A "Big Idea" summary after each major concept is welcome.

STRICT FACT & COVERAGE PRESERVATION (NON-NEGOTIABLE):
- Preserve EVERY definition, theorem, formula, condition, exception, numerical value, worked example and exam tip from the original text. Do not delete topics.
- Do NOT invent any new fact, formula, statistic, date, name or claim. If unsure, keep the original sentence's meaning.
- Keep the SAME h2 and h3 headings (exact heading text) and the same overall order, so every syllabus point remains covered.
- Do not shorten away content: the rewritten fragment must be at least as complete as the original.

OUTPUT FORMAT:
- Return ONLY the rewritten HTML fragment for the given part (no <html>, no <body>, no markdown, no code fences, no explanations).
- Allowed tags: h2,h3,h4,p,ul,ol,li,strong,em,sup,sub,br,div,span,table,caption,thead,tbody,tr,th,td,svg,g,path,circle,rect,line,polygon,polyline,text,defs,marker,animate,animateTransform.
- Allowed div classes: tip-box (with tip-title, tip-text), example-box (with ex-title, ex-text, ex-soln), diagram-card (with diagram-caption).
- No <script>, <style>, <a>, <img>, <iframe>, event handlers, or external URLs.`;

function stripTags(s) {
  return String(s || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}
function wordCount(s) { return stripTags(s).split(/\s+/).filter(Boolean).length; }
function headings(s) {
  return [...String(s).matchAll(/<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => stripTags(m[2]).toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean);
}
function numbers(s) {
  const set = new Set();
  const text = stripTags(s);
  for (const m of text.matchAll(/\b\d+(?:[.,]\d+)?%?\b/g)) set.add(m[0].replace(',', ''));
  return set;
}
function closingDiv(html, openEnd) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = openEnd;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    if (m[0].slice(0, 2) === '</') depth--;
    else depth++;
    if (depth === 0) return m.index;
  }
  return -1;
}
function loadState() {
  try { const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); if (j && typeof j === 'object') return j; } catch (e) {}
  return { generatedAt: null, done: {}, failed: {} };
}
function saveState(state) {
  state.generatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
}
function mathLessons() {
  const out = new Set();
  for (const hubFile of HUBS) {
    if (!fs.existsSync(hubFile)) continue;
    const hub = fs.readFileSync(hubFile, 'utf8');
    for (const m of hub.matchAll(/href\s*:\s*['"]([^'"]+)['"]/g)) {
      const h = m[1];
      if (/\.html$/.test(h) && !/^https?:/.test(h)) out.add(h);
    }
    for (const m of hub.matchAll(/href=["']([^"']*lesson-[^"']+\.html)["']/g)) {
      const h = m[1].replace(/^\.\//, '');
      if (!/^https?:/.test(h)) out.add(h);
    }
  }
  return [...out];
}
function storyScore(html) {
  if (/No formulas\. No memorization/i.test(html)) return 100;
  const text = stripTags(html);
  const markers = (text.match(/\b(story|imagine|analogy|aha!|big idea|picture this|think of|real-life|real life|intuition|magic|secret|journey|meet your|shadow test|pirate)\b/gi) || []).length;
  return markers;
}
function priority(rel) {
  if (/^jee\/course\/maths\//.test(rel)) return 0;
  if (/^lesson-.*\.html$/.test(rel)) return 1;
  if (/^jee\//.test(rel)) return 2;
  return 3;
}
function splitChunks(body, maxChars) {
  const re = /<h2\b[^>]*>/gi;
  const marks = [];
  let m;
  while ((m = re.exec(body))) marks.push(m.index);
  const blocks = [];
  if (!marks.length) blocks.push(body);
  else {
    if (marks[0] > 0) blocks.push(body.slice(0, marks[0]));
    for (let i = 0; i < marks.length; i++) blocks.push(body.slice(marks[i], i + 1 < marks.length ? marks[i + 1] : body.length));
  }
  const chunks = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && cur.length + b.length > maxChars) { chunks.push(cur); cur = ''; }
    cur += b;
  }
  if (cur) chunks.push(cur);
  return chunks;
}
function cleanModelOutput(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  s = s.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  s = s.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '').replace(/<img\b[^>]*>/gi, '');
  s = s.replace(/<a\b[^>]*>/gi, '').replace(/<\/a>/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const lb = s.search(/<div\s+class="lesson-body"/i);
  if (lb === 0) {
    const close = closingDiv(s, s.indexOf('>', lb) + 1);
    if (close > 0) s = s.slice(s.indexOf('>', lb) + 1, close).trim();
  }
  return s;
}
function validateChunk(orig, out) {
  if (!out || out.length < 300) return 'output too short';
  if (/<script\b|<style\b|<iframe\b|<img\b/i.test(out)) return 'forbidden tag';
  if (/```/.test(out)) return 'code fence';
  if ((out.match(/<svg\b/gi) || []).length !== (out.match(/<\/svg>/gi) || []).length) return 'unbalanced svg';
  const origHeads = headings(orig), outHeads = headings(out);
  function _toks(h) { return new Set(h.split(/[^a-z0-9]+/).filter((w) => w.length >= 3)); }
  function _headCovered(h) {
    if (outHeads.includes(h)) return true;
    const A = _toks(h);
    if (!A.size) return outHeads.length > 0;
    for (const o of outHeads) {
      const B = _toks(o); let inter = 0; A.forEach((w) => { if (B.has(w)) inter++; });
      if (inter / A.size >= 0.65) return true;
    }
    return false;
  }
  for (const h of origHeads) if (!_headCovered(h)) return 'missing heading: ' + h.slice(0, 60);
  const origNums = numbers(orig), outNums = new Set([...numbers(out)]);
  if (origNums.size) {
    let kept = 0; origNums.forEach((n) => { if (outNums.has(n)) kept++; });
    if (kept / origNums.size < 0.85) return 'too many numbers lost (' + kept + '/' + origNums.size + ')';
  }
  const ow = wordCount(orig), nw = wordCount(out);
  if (ow > 80 && nw < ow * 0.85) return 'too short (' + nw + ' vs ' + ow + ' words)';
  return '';
}
async function rewriteChunk(rel, part, total, chunk, deadline) {
  const user = `LESSON FILE: ${rel}\nPART ${part} OF ${total}\n\nRewrite ONLY this part of the lesson body into the story-first visual style (preserve any existing interactive/visual content and formulas exactly). Keep every heading, fact, formula, number and example. Add a diagram if none is present in this part. Return only the HTML fragment.\n\nORIGINAL PART:\n${chunk}`;
  const remaining = Math.max(30000, deadline - Date.now());
  const text = await hosted.chat(STYLE_SYSTEM, user, { numPredict: 14000, temperature: 0.35, timeoutMs: Math.min(remaining, 420000) });
  return cleanModelOutput(text);
}

(async () => {
  const state = loadState();
  const all = mathLessons();
  const candidates = [];
  for (const rel of all) {
    const fp = path.join(ROOT, rel);
    if (!fs.existsSync(fp)) continue;
    const html = fs.readFileSync(fp, 'utf8');
    if (storyScore(html) >= 8) continue;
    if (state.done[rel]) continue;
    const failAt = state.failed[rel] && Date.parse(state.failed[rel].at || 0);
    if (failAt && Date.now() - failAt < 24 * 3600 * 1000) continue;
    candidates.push({ rel, score: storyScore(html) });
  }
  candidates.sort((a, b) => priority(a.rel) - priority(b.rel) || a.rel.localeCompare(b.rel));
  console.log('story-math: math lessons=' + all.length + ' candidates=' + candidates.length + ' count=' + COUNT);
  if (DRY) {
    for (const c of candidates.slice(0, 20)) console.log('  next:', c.rel, 'storyScore', c.score);
    return;
  }
  if (!hosted.enabled()) { console.error('story-math: no model route configured'); process.exitCode = 1; return; }
  const deadline = Date.now() + DEADLINE_MIN * 60 * 1000;
  let processed = 0;
  for (const c of candidates) {
    if (processed >= COUNT || Date.now() > deadline) break;
    const fp = path.join(ROOT, c.rel);
    const html = fs.readFileSync(fp, 'utf8');
    const openTag = '<div class="lesson-body">';
    const open = html.indexOf(openTag);
    if (open < 0) { state.failed[c.rel] = { at: new Date().toISOString(), reason: 'no lesson-body container' }; saveState(state); continue; }
    const close = closingDiv(html, open + openTag.length);
    if (close < 0) { state.failed[c.rel] = { at: new Date().toISOString(), reason: 'unbalanced lesson-body' }; saveState(state); continue; }
    const body = html.slice(open + openTag.length, close);
    const oldWords = wordCount(body);
    const chunks = splitChunks(body, 24000);
    const outParts = [];
    let failure = '';
    try {
      for (let i = 0; i < chunks.length; i++) {
        console.log('story-math: ' + c.rel + ' part ' + (i + 1) + '/' + chunks.length + ' (' + chunks[i].length + ' chars)');
        const out = await rewriteChunk(c.rel, i + 1, chunks.length, chunks[i], deadline);
        const bad = validateChunk(chunks[i], out);
        if (bad) { failure = 'part ' + (i + 1) + ': ' + bad; break; }
        outParts.push(out);
      }
      if (!failure) {
        let newBody = outParts.join('\n');
        if (!/<svg[\s>]/i.test(newBody)) failure = 'no inline SVG diagram produced';
        else if (wordCount(newBody) < oldWords * 0.85) failure = 'whole lesson too short (' + wordCount(newBody) + ' vs ' + oldWords + ')';
        else {
          const nextHtml = html.slice(0, open + openTag.length) + '\n' + newBody + '\n' + html.slice(close);
          fs.writeFileSync(fp, nextHtml, 'utf8');
          state.done[c.rel] = { at: new Date().toISOString(), model: 'story-math', oldWords, newWords: wordCount(newBody), chunks: chunks.length };
          delete state.failed[c.rel];
          saveState(state);
          processed++;
          console.log('story-math: DONE ' + c.rel + ' words ' + oldWords + ' -> ' + wordCount(newBody));
          continue;
        }
      }
    } catch (e) {
      failure = String(e.message || e).slice(0, 200);
    }
    state.failed[c.rel] = { at: new Date().toISOString(), reason: failure };
    saveState(state);
    console.log('story-math: SKIP ' + c.rel + ' - ' + failure);
  }
  console.log('story-math: processed ' + processed + ' lesson(s) this run');
})();
