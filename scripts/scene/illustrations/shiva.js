'use strict';
/**
 * shiva.js — hand-drawn Shiva: head, matted hair (jata), trishul, damaru,
 * third eye, crescent moon. Assembles stroke by stroke.
 */
const INK = '#1f2937';
const NAVY = '#1b3a5b';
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

function shiva(opts) {
  opts = opts || {};
  const cx = opts.x != null ? opts.x : 500;
  const cy = opts.y != null ? opts.y : 300;
  const s = opts.size || 220;
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  add('fill', '<circle cx="' + cx + '" cy="' + cy + '" r="' + s * 0.34 + '" fill="rgba(27,58,85,0.07)" stroke="' + NAVY + '" stroke-width="2.4"/>', 0.06);

  // Matted hair (jata) - wild arcs above head
  add('ink', path('M' + (cx - s * 0.16) + ' ' + (cy - s * 0.18) + ' Q' + (cx - s * 0.10) + ' ' + (cy - s * 0.40) + ' ' + cx + ' ' + (cy - s * 0.26), INK, 2.6), 0.10);
  add('ink', path('M' + cx + ' ' + (cy - s * 0.26) + ' Q' + (cx + s * 0.10) + ' ' + (cy - s * 0.40) + ' ' + (cx + s * 0.16) + ' ' + (cy - s * 0.18), INK, 2.6), 0.14);
  add('ink', path('M' + (cx - s * 0.08) + ' ' + (cy - s * 0.12) + ' Q' + cx + ' ' + (cy - s * 0.34) + ' ' + (cx + s * 0.08) + ' ' + (cy - s * 0.12), INK, 2.6), 0.16);

  // Crescent moon in hair
  add('fill', '<path d="M' + (cx - s * 0.06) + ' ' + (cy - s * 0.32) + ' Q' + (cx - s * 0.02) + ' ' + (cy - s * 0.40) + ' ' + (cx + s * 0.02) + ' ' + (cy - s * 0.32) +
    ' Q' + (cx - s * 0.01) + ' ' + (cy - s * 0.36) + ' ' + (cx - s * 0.06) + ' ' + (cy - s * 0.32) + ' Z" fill="' + SHEET + '" stroke="' + NAVY + '" stroke-width="1.8"/>', 0.18);

  // Head
  add('fill', '<circle cx="' + cx + '" cy="' + cy + '" r="' + s * 0.11 + '" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.4"/>', 0.22);
  add('fill', '<circle cx="' + (cx - s * 0.03) + '" cy="' + (cy - s * 0.04) + '" r="' + s * 0.015 + '" fill="' + INK + '" stroke="none"/>', 0.26);
  add('fill', '<circle cx="' + (cx + s * 0.03) + '" cy="' + (cy - s * 0.04) + '" r="' + s * 0.015 + '" fill="' + INK + '" stroke="none"/>', 0.28);
  add('fill', '<circle cx="' + (cx - s * 0.07) + '" cy="' + cy + '" r="' + s * 0.012 + '" fill="' + INK + '" stroke="none"/>', 0.30); // third eye

  // Torso
  add('fill', '<path d="M' + (cx - s * 0.16) + ' ' + (cy + s * 0.08) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx + s * 0.16) + ' ' + (cy + s * 0.08) + ' Z" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.6"/>', 0.34);

  // Ash marks on torso
  add('ink', '<path d="M' + (cx - s * 0.08) + ' ' + (cy + s * 0.14) + ' Q' + cx + ' ' + (cy + s * 0.26) + ' ' + (cx + s * 0.08) + ' ' + (cy + s * 0.14) + ' Z" fill="none" stroke="' + INK + '" stroke-width="1.6"/>', 0.38);

  // Arms raised
  add('ink', line(cx - s * 0.16, cy + s * 0.12, cx - s * 0.44, cy - s * 0.02, INK, 2.6), 0.42);
  add('ink', line(cx + s * 0.16, cy + s * 0.12, cx + s * 0.44, cy - s * 0.02, INK, 2.6), 0.46);

  // Trishul (trident) held in right hand
  add('ink', '<path d="M' + (cx + s * 0.40) + ' ' + (cy - s * 0.04) + ' L' + (cx + s * 0.55) + ' ' + (cy - s * 0.34) +
    ' M' + (cx + s * 0.48) + ' ' + (cy - s * 0.14) + ' L' + (cx + s * 0.55) + ' ' + (cy - s * 0.30) +
    ' M' + (cx + s * 0.32) + ' ' + (cy - s * 0.04) + ' L' + (cx + s * 0.38) + ' ' + (cy - s * 0.28) + '" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>', 0.50);

  // Damaru (drum) held in left hand
  add('fill', '<ellipse cx="' + (cx - s * 0.44) + '" cy="' + (cy + s * 0.06) + '" rx="' + s * 0.05 + '" ry="' + s * 0.022 + '" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="1.8"/>', 0.52);
  add('ink', '<path d="M' + (cx - s * 0.49) + ' ' + (cy + s * 0.02) + ' Q' + (cx - s * 0.44) + ' ' + (cy + s * 0.06) + ' ' + (cx - s * 0.39) + ' ' + (cy + s * 0.02) + '" stroke="' + INK + '" stroke-width="1.8"/>', 0.54);

  // Lower garment
  add('fill', '<path d="M' + (cx - s * 0.20) + ' ' + (cy + s * 0.44) +
    ' L' + (cx - s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.62) +
    ' L' + (cx + s * 0.20) + ' ' + (cy + s * 0.44) + ' Z" fill="rgba(27,58,85,0.10)" stroke="' + NAVY + '" stroke-width="2.4"/>', 0.58);

  return p;
}

module.exports = shiva;
