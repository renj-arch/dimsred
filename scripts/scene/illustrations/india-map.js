'use strict';
/**
 * india-map.js — stylised subcontinent with animated location markers.
 * Markers pulse in on their own `at` cue (narration-driven), each with a label.
 * Markers can pulse (grow/shrink) across the scene duration.
 */
const INK = '#1f2937';
const RED = '#8f2d2d';
const NAVY = '#1b3a5b';
const GOLD = '#a9762f';
const SHEET = '#fffdf7';

function path(d, c, w) {
  return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w +
    '" stroke-linecap="round" stroke-linejoin="round"/>';
}
function circle(cx, cy, r, c, fill) {
  return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" stroke="' + c +
    '" stroke-width="2.4" fill="' + fill + '"/>';
}

function indiaMap(opts) {
  opts = opts || {};
  const cx = opts.cx != null ? opts.cx : 150;
  const cy = opts.cy != null ? opts.cy : 320;
  const s = opts.size || 330;
  const markers = opts.markers || [
    { id: 'puri', x: 300, y: 160, label: 'Jagannātha · Purī', tone: 'red' },
    { id: 'tirupati', x: 235, y: 300, label: 'Veṅkaṭeśvara · Tirupati', tone: 'navy' },
    { id: 'pandharpur', x: 170, y: 430, label: 'Vithobā · Paṇḍharpur', tone: 'gold' }
  ];
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  // Subcontinent outline (drawn once)
  add('ink', path('M' + (cx + s * 0.5) + ' ' + (cy - s * 0.30) +
    ' Q' + (cx + s * 0.95) + ' ' + (cy - s * 0.05) + ' ' + (cx + s * 0.70) + ' ' + (cy + s * 0.20) +
    ' Q' + (cx + s * 0.52) + ' ' + (cy + s * 0.55) + ' ' + (cx + s * 0.28) + ' ' + (cy + s * 0.30) +
    ' Q' + (cx - s * 0.05) + ' ' + (cy - s * 0.05) + ' ' + (cx + s * 0.5) + ' ' + (cy - s * 0.30), INK, 2.6), 0.04);

  // Markers pulse in sequence, each labelled
  markers.forEach((m, i) => {
    const at = 0.14 + i * 0.13;
    const c = m.tone === 'red' ? RED : m.tone === 'navy' ? NAVY : GOLD;
    add('fill', '<circle cx="' + m.x + '" cy="' + m.y + '" r="' + s * 0.022 + '" fill="' + c + '" stroke="none"/>', at);
    add('fill', '<circle cx="' + m.x + '" cy="' + m.y + '" r="' + s * 0.036 + '" fill="none" stroke="' + c + '" stroke-width="2"/>', at);
    add('write', writeText(m.label, m.x + s * 0.07, m.y + 3, 15, INK, s * 0.32), at + 0.03);
  });

  return p;
}

let wseq = 0;
function writeText(text, x, y, size, colour, width) {
  const id = 'cw' + (wseq++);
  const w = width || Math.max(120, text.length * size * 0.62);
  return '<defs><clipPath id="' + id + '"><rect x="' + x + '" y="' + (y - size) + '" width="0" height="' + (size * 1.5) +
    '" data-w="' + w + '"/></clipPath></defs>' +
    '<g clip-path="url(#' + id + ')"><text x="' + x + '" y="' + y + '" font-size="' + size + '" font-weight="700" fill="' +
    colour + '" font-family="' + "'Segoe Print','Bradley Hand','Chalkboard SE','Comic Sans MS',cursive" + '">' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text></g>';
}

module.exports = indiaMap;
