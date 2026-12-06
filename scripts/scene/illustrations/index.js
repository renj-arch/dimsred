'use strict';
/**
 * illustrations/index.js — reusable illustration library.
 *
 * Each module exports a function(opts) -> ordered pieces:
 *   { mode: 'fill' | 'ink' | 'write', svg: '<markup>', at?: 0..1 }
 *   fill  — fades + rises into place (panels, seats, halos)
 *   ink   — draws on with stroke-dash (pen lines, figures, arrows)
 *   write — clip-reveals left-to-right (headings, names, labels)
 *
 * The renderer places each piece on the 1000x560 scene canvas and animates it
 * on its own `at` cue, timed to the narration — never a flat image.
 */
const registry = {
  manuscript: require('./manuscript'),
  vishnu: require('./vishnu'),
  shiva: require('./shiva'),
  devi: require('./devi'),
  temple: require('./temple'),
  'india-map': require('./india-map'),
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
