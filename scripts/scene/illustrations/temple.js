'use strict';
/**
 * temple.js — hand-drawn temple: vimana tower, mandapa porch, entrance, wall.
 * Assembles tower first, then porch, then entrance.
 */
const INK = '#1f2937';
const GOLD = '#a9762f';
const SHEET = '#fffdf7';

function line(x1, y1, x2, y2, c, w) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}
function path(d, c, w) {
  return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w +
    '" stroke-linecap="round" stroke-linejoin="round"/>';
}
function rect(x, y, w, h, c, fill) {
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
    '" stroke="' + c + '" stroke-width="2.4" fill="' + fill + '"/>';
}

function temple(opts) {
  opts = opts || {};
  const cx = opts.x != null ? opts.x : 500;
  const cy = opts.y != null ? opts.y : 340;
  const s = opts.size || 240;
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  // Boundary wall
  add('ink', line(cx - s * 0.45, cy + s * 0.10, cx + s * 0.45, cy + s * 0.10, INK, 2.6), 0.06);

  // Vimana tower (central, drawn in tiers)
  add('fill', rect(cx - s * 0.10, cy + s * 0.10, s * 0.20, s * 0.34, GOLD, 'rgba(169,118,47,0.12)'), 0.14);
  add('ink', path('M' + (cx - s * 0.12) + ' ' + (cy + s * 0.10) + ' L' + cx + ' ' + (cy - s * 0.06) + ' L' + (cx + s * 0.12) + ' ' + (cy + s * 0.10) + ' Z', INK, 2.6), 0.18);
  add('fill', rect(cx - s * 0.06, cy + s * 0.10, s * 0.12, s * 0.14, INK, 'rgba(169,118,47,0.20)'), 0.20);
  add('ink', path('M' + (cx - s * 0.07) + ' ' + (cy + s * 0.10) + ' L' + cx + ' ' + (cy + s * 0.02) + ' L' + (cx + s * 0.07) + ' ' + (cy + s * 0.10) + ' Z', INK, 2.2), 0.22);

  // Mandapa porch
  add('fill', rect(cx - s * 0.24, cy + s * 0.34, s * 0.48, s * 0.20, 'none', SHEET), 0.26);
  add('ink', '<rect x="' + (cx - s * 0.24) + '" y="' + (cy + s * 0.34) + '" width="' + s * 0.48 + '" height="' + s * 0.20 + '" fill="none" stroke="' + INK + '" stroke-width="2.4"/>', 0.30);

  // Pillars of porch
  add('ink', line(cx - s * 0.18, cy + s * 0.34, cx - s * 0.18, cy + s * 0.50, INK, 2.2), 0.34);
  add('ink', line(cx - s * 0.06, cy + s * 0.34, cx - s * 0.06, cy + s * 0.50, INK, 2.2), 0.36);
  add('ink', line(cx + s * 0.06, cy + s * 0.34, cx + s * 0.06, cy + s * 0.50, INK, 2.2), 0.38);
  add('ink', line(cx + s * 0.18, cy + s * 0.34, cx + s * 0.18, cy + s * 0.50, INK, 2.2), 0.40);

  // Entrance arch
  add('ink', path('M' + (cx - s * 0.07) + ' ' + (cy + s * 0.42) + ' Q' + cx + ' ' + (cy + s * 0.28) + ' ' + (cx + s * 0.07) + ' ' + (cy + s * 0.42), INK, 2.6), 0.44);

  return p;
}

module.exports = temple;
