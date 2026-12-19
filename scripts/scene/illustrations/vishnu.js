'use strict';
/**
 * vishnu.js — hand-drawn Vishnu figure assembles stroke by stroke.
 * Crown → head → torso → arms → attributes → lotus seat.
 * Each element is its own SVG piece animated on its own `at` cue.
 */
const INK = '#1f2937';
const GOLD = '#a9762f';
const BLUE = '#1e3a8a';
const SHEET = '#fffdf7';

function line(x1, y1, x2, y2, c, w) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}
function path(d, c, w) {
  return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w +
    '" stroke-linecap="round" stroke-linejoin="round"/>';
}
function circle(cx, cy, r, c, fill) {
  return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" stroke="' + c +
    '" stroke-width="2.4" fill="' + fill + '"/>';
}

function vishnu(opts) {
  opts = opts || {};
  const cx = opts.x != null ? opts.x : 500;
  const cy = opts.y != null ? opts.y : 300;
  const s = opts.size || 220;
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  add('fill', '<circle cx="' + cx + '" cy="' + cy + '" r="' + s * 0.34 + '" fill="rgba(169,118,47,0.08)" stroke="' + GOLD + '" stroke-width="2.4"/>', 0.06);

  // Crown
  add('ink', path('M' + (cx - s * 0.14) + ' ' + (cy - s * 0.28) +
    ' Q' + (cx - s * 0.06) + ' ' + (cy - s * 0.42) + ' ' + cx + ' ' + (cy - s * 0.30) +
    ' Q' + (cx + s * 0.06) + ' ' + (cy - s * 0.42) + ' ' + (cx + s * 0.14) + ' ' + (cy - s * 0.28), INK, 2.6), 0.10);
  add('ink', line(cx - s * 0.14, cy - s * 0.28, cx - s * 0.26, cy - s * 0.10, INK, 2.6), 0.14);
  add('ink', line(cx + s * 0.14, cy - s * 0.28, cx + s * 0.26, cy - s * 0.10, INK, 2.6), 0.17);
  add('fill', '<circle cx="' + cx + '" cy="' + (cy - s * 0.24) + '" r="' + s * 0.045 + '" fill="' + GOLD + '" stroke="none"/>', 0.20);

  // Head
  add('fill', '<circle cx="' + cx + '" cy="' + (cy - s * 0.02) + '" r="' + s * 0.10 + '" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.4"/>', 0.22);
  add('fill', '<circle cx="' + (cx - s * 0.025) + '" cy="' + (cy - s * 0.05) + '" r="' + s * 0.014 + '" fill="' + INK + '" stroke="none"/>', 0.26);
  add('fill', '<circle cx="' + (cx + s * 0.025) + '" cy="' + (cy - s * 0.05) + '" r="' + s * 0.014 + '" fill="' + INK + '" stroke="none"/>', 0.28);
  add('ink', path('M' + (cx - s * 0.04) + ' ' + (cy + s * 0.01) + ' Q' + cx + ' ' + (cy + s * 0.06) + ' ' + (cx + s * 0.04) + ' ' + (cy + s * 0.01), INK, 2.2), 0.30);

  // Torso
  add('fill', '<path d="M' + (cx - s * 0.16) + ' ' + (cy + s * 0.08) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.42) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.42) +
    ' L' + (cx + s * 0.16) + ' ' + (cy + s * 0.08) + ' Z" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.6"/>', 0.34);
  add('fill', '<path d="M' + (cx - s * 0.16) + ' ' + (cy + s * 0.08) +
    ' Q' + (cx - s * 0.16) + ' ' + (cy + s * 0.20) + ' ' + cx + ' ' + (cy + s * 0.24) +
    ' Q' + (cx + s * 0.16) + ' ' + (cy + s * 0.20) + ' ' + (cx + s * 0.16) + ' ' + (cy + s * 0.08) + ' Z" fill="rgba(169,118,47,0.25)" stroke="' + GOLD + '" stroke-width="1.8"/>', 0.38);

  // Arms
  add('ink', line(cx - s * 0.16, cy + s * 0.14, cx - s * 0.42, cy + s * 0.10, INK, 2.6), 0.42);
  add('ink', line(cx + s * 0.16, cy + s * 0.14, cx + s * 0.42, cy + s * 0.10, INK, 2.6), 0.46);

  // Attributes: conch (left), discus (right)
  add('fill', '<ellipse cx="' + (cx - s * 0.44) + '" cy="' + (cy + s * 0.08) + '" rx="' + s * 0.05 + '" ry="' + s * 0.025 + '" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="1.8"/>', 0.50);
  add('fill', '<circle cx="' + (cx + s * 0.44) + '" cy="' + (cy + s * 0.08) + '" r="' + s * 0.045 + '" fill="none" stroke="' + BLUE + '" stroke-width="2.4"/>', 0.52);
  add('fill', '<circle cx="' + (cx + s * 0.44) + '" cy="' + (cy + s * 0.08) + '" r="' + s * 0.014 + '" fill="' + BLUE + '" stroke="none"/>', 0.55);

  // Lower garment + lotus seat
  add('fill', '<path d="M' + (cx - s * 0.20) + ' ' + (cy + s * 0.42) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.42) + ' Z" fill="rgba(143,45,45,0.12)" stroke="' + GOLD + '" stroke-width="2.4"/>', 0.58);
  add('ink', '<path d="M' + (cx - s * 0.22) + ' ' + (cy + s * 0.62) + ' Q' + cx + ' ' + (cy + s * 0.72) + ' ' + (cx + s * 0.22) + ' ' + (cy + s * 0.62) + ' Z" fill="' + SHEET + '" stroke="' + GOLD + '" stroke-width="2.2"/>', 0.62);

  return p;
}

module.exports = vishnu;
