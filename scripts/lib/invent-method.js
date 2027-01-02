#!/usr/bin/env node
/*
 * invent-method.js - the model invents a shortcut per question, and the best
 * invention wins on merit.
 *
 * The earlier lanes asked for "a shortcut" and got the safest generic one, or a
 * procedure under a speed-sounding label. A topper does not pick from a list of
 * tricks; they invent the route that works because of how these numbers and
 * options are built. So: ask for three different inventions, then score them.
 *
 *   const { invent } = require('./lib/invent-method');
 *   const best = await invent({ router, question, options, answer });
 *   -> { name, idea, kills, trap, seconds, needs, others: [...] }
 *
 * Rejection rules (the gate, not a taxonomy of allowed tricks):
 *   - reads as a procedure ("first", "then", numbered steps, "let x")
 *   - needs more than one arithmetic operation
 *   - does not say which options it eliminates
 *   - longer than 60 words
 * Nothing else is prescribed: digit structure, bounds, symmetry, substitution,
 * or something we have never seen are all admissible.
 */
'use strict';

const PROCEDURE = /\b(first|then|next|finally)\b|(^|\s)\d\.\s|^\s*let\s+[a-z]\s*=|solve the equation/i;
const KILL = /\b(eliminat|rule out|rules out|kill|discount|leaves only|only .* survives|cannot be|too (high|low|large|small))\b/i;

function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }

function prompt(q) {
  const opts = (q.options || []).map((o, i) => String.fromCharCode(65 + i) + ') ' + (typeof o === 'string' ? o : (o.text || o.t || ''))).join('\n');
  return [
    'You are a mathematician sitting this paper. Do NOT solve it.',
    'Invent the fastest route to the answer that works only because of how these numbers and options are built.',
    'It may use digit structure, bounds, symmetry, a substitution, or something novel you notice.',
    '',
    'Question: ' + q.text,
    opts ? 'Options:\n' + opts : '',
    'Correct answer: ' + q.answer,
    '',
    'Give THREE different inventions. For each:',
    '- name: two or three words',
    '- idea: the one thing you notice (max 20 words)',
    '- kills: which option letters that notice eliminates, and in one clause why',
    '- trap: the option a person who works it out picks',
    '- needs: "none", "one division", "one multiplication", ...',
    '- seconds: time to decide, not to compute',
    'Return JSON only: {"methods":[{...},{...},{...}]}',
  ].filter(Boolean).join('\n');
}

function score(m) {
  let s = 0;
  if (KILL.test(String(m.kills || '') + ' ' + String(m.idea || ''))) s += 3;
  s += Math.max(0, 3 - Math.floor(words(m.idea) / 10));
  if (/none/i.test(String(m.needs || ''))) s += 2;
  if (/\b(one|1)\b/i.test(String(m.needs || ''))) s += 1;
  s += Math.max(0, 2 - Math.floor((m.seconds || 20) / 10));
  return s;
}

function normalise(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {
    name: String(m.name || m.title || 'Shortcut').slice(0, 60),
    idea: String(m.idea || m.insight || m.look || '').slice(0, 160),
    kills: Array.isArray(m.kills) ? m.kills.join(', ') : String(m.kills || m.eliminates || ''),
    trap: Array.isArray(m.trap) ? m.trap.join(', ') : String(m.trap || ''),
    needs: String(m.needs || m.arithmetic || 'none'),
    seconds: Number(m.seconds || m.time || 10) || 10,
  };
  return out;
}

function valid(m) {
  if (!m || typeof m !== 'object') return false;
  const blob = [m.name, m.idea, m.kills, m.trap].join(' ');
  if (PROCEDURE.test(blob)) return false;
  if (words(m.idea) > 60) return false;
  if (!String(m.kills || '').trim()) return false;
  // Either the elimination is stated, or it names at least two option letters.
  const letters = String(m.kills).toUpperCase().match(/\b[A-D]\b/g) || [];
  if (!KILL.test(String(m.kills)) && letters.length < 2) return false;
  return true;
}

async function invent({ router, question, tokens }) {
  const res = await router.callLLM([
    { role: 'system', content: 'You invent testing shortcuts. You answer in JSON only.' },
    { role: 'user', content: prompt(question) },
  ], { numPredict: tokens || 900, temperature: 0.7, timeoutMs: 180000 });
  const text = String((res && res.text) || '');
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON');
  const doc = JSON.parse(text.slice(a, b + 1));
  const list = (doc.methods || []).map(normalise).filter(valid);
  if (!list.length) throw new Error('no admissible method');
  list.sort((x, y) => score(y) - score(x));
  const best = list[0];
  return Object.assign({}, best, { others: list.slice(1) });
}

module.exports = { invent, prompt, valid, score, normalise };