'use strict';
/**
 * devi.js — hand-drawn Devi: head, crown, multiple arms, lotus, trishul.
 * Assembles stroke by stroke.
 */
const INK = '#1f2937';
const RED = '#8f2d2d';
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

function devi(opts) {
  opts = opts || {};
  const cx = opts.x != null ? opts.x : 500;
  const cy = opts.y != null ? opts.y : 300;
  const s = opts.size || 220;
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  add('fill', '<circle cx="' + cx + '" cy="' + cy + '" r="' + s * 0.34 + '" fill="rgba(143,45,45,0.08)" stroke="' + RED + '" stroke-width="2.4"/>', 0.06);

  // Crown
  add('ink', path('M' + (cx - s * 0.14) + ' ' + (cy - s * 0.28) +
    ' Q' + (cx - s * 0.06) + ' ' + (cy - s * 0.40) + ' ' + cx + ' ' + (cy - s * 0.28) +
    ' Q' + (cx + s * 0.06) + ' ' + (cy - s * 0.40) + ' ' + (cx + s * 0.14) + ' ' + (cy - s * 0.28), RED, 2.6), 0.10);
  add('ink', line(cx - s * 0.14, cy - s * 0.28, cx - s * 0.24, cy - s * 0.08, RED, 2.6), 0.14);
  add('ink', line(cx + s * 0.14, cy - s * 0.28, cx + s * 0.24, cy - s * 0.08, RED, 2.6), 0.17);
  add('fill', '<circle cx="' + cx + '" cy="' + (cy - s * 0.22) + '" r="' + s * 0.04 + '" fill="' + RED + '" stroke="none"/>', 0.20);

  // Head
  add('fill', '<circle cx="' + cx + '" cy="' + cy + '" r="' + s * 0.10 + '" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.4"/>', 0.24);
  add('fill', '<circle cx="' + (cx - s * 0.025) + '" cy="' + (cy - s * 0.04) + '" r="' + s * 0.014 + '" fill="' + INK + '" stroke="none"/>', 0.28);
  add('fill', '<circle cx="' + (cx + s * 0.025) + '" cy="' + (cy - s * 0.04) + '" r="' + s * 0.014 + '" fill="' + INK + '" stroke="none"/>', 0.30);
  add('ink', path('M' + (cx - s * 0.04) + ' ' + (cy + s * 0.01) + ' Q' + cx + ' ' + (cy + s * 0.05) + ' ' + (cx + s * 0.04) + ' ' + (cy + s * 0.01), INK, 2.2), 0.32);

  // Torso
  add('fill', '<path d="M' + (cx - s * 0.16) + ' ' + (cy + s * 0.08) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx + s * 0.16) + ' ' + (cy + s * 0.08) + ' Z" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.6"/>', 0.36);

  // Multiple arms - two upper holding trishul & lotus, two lower in blessing
  add('ink', line(cx - s * 0.16, cy + s * 0.12, cx - s * 0.40, cy - s * 0.06, INK, 2.6), 0.40);
  add('ink', line(cx + s * 0.16, cy + s * 0.12, cx + s * 0.40, cy - s * 0.06, INK, 2.6), 0.44);
  add('ink', line(cx - s * 0.10, cy + s * 0.20, cx - s * 0.30, cy + s * 0.10, INK, 2.6), 0.46);
  add('ink', line(cx + s * 0.10, cy + s * 0.20, cx + s * 0.30, cy + s * 0.10, INK, 2.6), 0.48);

  // Trishul (right upper hand)
  add('ink', '<path d="M' + (cx + s * 0.36) + ' ' + (cy - s * 0.08) + ' L' + (cx + s * 0.52) + ' ' + (cy - s * 0.34) +
    ' M' + (cx + s * 0.44) + ' ' + (cy - s * 0.16) + ' L' + (cx + s * 0.52) + ' ' + (cy - s * 0.28) +
    ' M' + (cx + s * 0.28) + ' ' + (cy - s * 0.08) + ' L' + (cx + s * 0.34) + ' ' + (cy - s * 0.26) + '" stroke="' + INK + '" stroke-width="2.0" stroke-linecap="round"/>', 0.52);

  // Lotus (left upper hand)
  add('fill', '<ellipse cx="' + (cx - s * 0.42) + '" cy="' + (cy + s * 0.02) + '" rx="' + s * 0.05 + '" ry="' + s * 0.025 + '" fill="none" stroke="' + RED + '" stroke-width="2.0"/>', 0.54);
  add('fill', '<path d="M' + (cx - s * 0.47) + ' ' + (cy + s * 0.00) + ' Q' + (cx - s * 0.42) + ' ' + (cy + s * 0.06) + ' ' + (cx - s * 0.37) + ' ' + (cy + s * 0.00) + '" fill="none" stroke="' + RED + '" stroke-width="2.0"/>', 0.56);

  // Lower garment
  add('fill', '<path d="M' + (cx - s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.44) + ' Z" fill="rgba(143,45,45,0.12)" stroke="' + RED + '" stroke-width="2.4"/>', 0.58);

  // Lotus seat
  add('ink', '<path d="M' + (cx - s * 0.22) + ' ' + (cy + s * 0.62) + ' Q' + cx + ' ' + (cy + s * 0.72) + ' ' + (cx + s * 0.22) + ' ' + (cy + s * 0.62) + ' Z" fill="' + SHEET + '" stroke="' + RED + '" stroke-width="2.2"/>', 0.62);

  return p;
}

module.exports = devi;
