'use strict';
/**
 * manuscript.js — a hand-drawn ancient Indian manuscript, drawn stroke by
 * stroke. Used for the opening scene; the same contract serves any illustration.
 *
 * Canvas: 1000 x 560. Everything is a pen line or a block of sheet colour, so it
 * reads as ink on cream rather than as clip-art.
 */
const INK = '#1f2937';
const SHEET = '#fffdf7';
const GOLD = '#a9762f';
const RED = '#8f2d2d';
const FONT = "'Segoe Print','Bradley Hand','Chalkboard SE','Comic Sans MS',cursive";

function line(x1, y1, x2, y2, w, c) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + (c || INK) + '" stroke-width="' + (w || 2.2) + '" stroke-linecap="round"/>';
}
function rulings(x, y0, y1, step) {
  const out = [];
  for (let y = y0; y <= y1; y += step) out.push(line(x, y, x + 210, y, 2.1));
  return out;
}

function manuscript(opts) {
  opts = opts || {};
  const showTitle = opts.title !== false;
  const p = [];
  const add = (mode, svg, at) => p.push({ mode, svg, at });

  // Backing board
  add('fill', '<rect x="196" y="120" width="608" height="320" rx="16" fill="rgba(169,118,47,0.07)" stroke="' + GOLD + '" stroke-width="3"/>', 0.02);
  // Two pages
  add('fill', '<path d="M224 150 Q218 150 218 158 L218 406 Q218 414 226 414 L488 414 L488 150 Z" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.6"/>', 0.06);
  add('fill', '<path d="M776 150 Q782 150 782 158 L782 406 Q782 414 774 414 L512 414 L512 150 Z" fill="' + SHEET + '" stroke="' + INK + '" stroke-width="2.6"/>', 0.10);
  // Spine
  add('ink', line(500, 150, 500, 414, 3), 0.14);
  // Inner ruled frames
  add('ink', '<rect x="238" y="164" width="240" height="236" rx="6" fill="none" stroke="' + GOLD + '" stroke-width="1.8"/>', 0.18);
  add('ink', '<rect x="522" y="164" width="240" height="236" rx="6" fill="none" stroke="' + GOLD + '" stroke-width="1.8"/>', 0.21);
  // Ruled text lines — left page, drawn one by one
  rulings(256, 236, 384, 26).forEach((l, i) => add('ink', l, 0.26 + i * 0.018));
  // Ruled text lines — right page (title sits above these)
  rulings(540, 300, 384, 26).forEach((l, i) => add('ink', l, 0.36 + i * 0.018));
  // Illuminated drop-cap on the left page
  add('fill', '<rect x="250" y="182" width="42" height="42" rx="4" fill="rgba(143,45,45,0.10)" stroke="' + RED + '" stroke-width="2.2"/>', 0.44);
  add('write', writeText('प', 271, 216, 40, RED, 34), 0.47);
  // Title written by hand on the right page
  if (showTitle) {
    add('write', writeText('The Purāṇas', 530, 232, 34, INK, 232), 0.52);
    add('write', writeText('18 Mahā · 18 Upa', 540, 268, 18, GOLD, 218), 0.60);
  }
  // Lotus motif under the book (drawn)
  add('ink', '<path d="M500 470 Q470 440 440 470 Q470 492 500 470 Z" fill="' + SHEET + '" stroke="' + GOLD + '" stroke-width="2.2"/>', 0.74);
  add('ink', '<path d="M500 470 Q530 440 560 470 Q530 492 500 470 Z" fill="' + SHEET + '" stroke="' + GOLD + '" stroke-width="2.2"/>', 0.77);
  add('ink', '<path d="M500 452 Q484 484 500 500 Q516 484 500 452 Z" fill="' + SHEET + '" stroke="' + RED + '" stroke-width="2.2"/>', 0.80);
  return p;
}

// A clip-revealed text line, so a title looks written rather than pasted.
let wseq = 0;
function writeText(text, x, y, size, colour, width) {
  const id = 'cw' + (wseq++);
  const w = width || Math.max(120, text.length * size * 0.62);
  return '<defs><clipPath id="' + id + '"><rect x="' + x + '" y="' + (y - size) + '" width="0" height="' + (size * 1.5) +
    '" data-w="' + w + '"/></clipPath></defs>' +
    '<g clip-path="url(#' + id + ')"><text x="' + x + '" y="' + y + '" font-size="' + size + '" font-weight="700" fill="' +
    colour + '" font-family="' + FONT + '">' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text></g>';
}

module.exports = manuscript;
module.exports.writeText = writeText;
