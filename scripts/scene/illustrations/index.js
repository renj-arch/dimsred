'use strict';
/**
 * illustrations/index.js — the reusable illustration library.
 *
 * An illustration is a function that returns an ordered list of pieces:
 *   { mode: 'fill' | 'ink' | 'write', svg: '<markup>', at?: 0..1, tone? }
 *
 *   fill  — fades + rises into place (panels, blocks of colour)
 *   ink   — draws on with a stroke-dash (pen lines, arrows, rules, figures)
 *   write — clip-reveals left-to-right, as if being written (headings, names)
 *
 * The renderer places them on the 1000x560 scene canvas and animates each on its
 * own cue, so an illustration assembles itself rather than appearing whole.
 */
const registry = {
  manuscript: require('./manuscript'),
};

function pieces(spec) {
  if (!spec) return [];
  const name = typeof spec === 'string' ? spec : spec.name;
  const fn = registry[name];
  if (!fn) throw new Error('unknown illustration: ' + name);
  const out = fn(typeof spec === 'string' ? {} : spec);
  return Array.isArray(out) ? out : (out.pieces || []);
}

module.exports = { pieces, registry };
