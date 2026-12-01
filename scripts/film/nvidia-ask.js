#!/usr/bin/env node
/*
 * One model call behind a provider chain, same shape as the original
 * scripts/film/nvidia-ask.js ask():
 *   ask({ system, prompt, schema, tokens, outDir, label })
 * returns { value, attempt, wallMs, stderr }.
 *
 * Why a chain: NVIDIA NIM's default model here is a *reasoning* model. On a
 * small max_tokens it spends the whole budget thinking and returns an empty
 * `content` string, so the storyboard author saw "no JSON in reply (0 chars)"
 * for every scene and failed after three attempts. Three fixes, in order:
 *
 *   1. Ask for the model's thinking to be skipped (chat_template_kwargs).
 *      A provider that rejects the field is retried without it.
 *   2. Read `reasoning_content` as well as `content`, so a model that puts
 *      its JSON in the reasoning channel still yields an answer.
 *   3. Fall through to Groq and then OpenRouter when this provider returns
 *      nothing usable -- the free tiers are the real bottleneck, and a dead
 *      NVIDIA quota should not stop the lane.
 *
 * No weights download, no local binary, no llama.cpp. Each backend answers
 * over HTTP in a few seconds.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

let DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
try {
  // The curated catalog is the single source of truth for the default id.
  const catalog = require(path.join(ROOT, 'scripts', 'lib', 'nvidia-models.js'));
  if (catalog && catalog.DEFAULT_ID) DEFAULT_NVIDIA_MODEL = catalog.DEFAULT_ID;
} catch { /* keep the literal default */ }

function extractJson(text) {
  if (!text) return null;
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  let fallback = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start !== -1) {
        const slice = text.slice(start, i + 1);
        try {
          const value = JSON.parse(slice);
          if (value && typeof value === 'object') {
            if (Array.isArray(value.lines) || Array.isArray(value.shots)) return value;
            if (!fallback) fallback = value;
          }
        } catch { /* keep scanning */ }
        start = -1;
      }
    }
  }
  return fallback;
}

/*
 * Backends in preference order. Only those with a key are tried. Every entry
 * speaks the OpenAI chat-completions dialect, so one request body shape works.
 */
function backends() {
  const list = [];
  if (process.env.NVIDIA_API_KEY) {
    list.push({
      name: 'nvidia',
      url: 'https://integrate.api.nvidia.com/v1/chat/completions',
      key: process.env.NVIDIA_API_KEY,
      model: process.env.NVIDIA_MODEL || DEFAULT_NVIDIA_MODEL,
      // Ask NIM to skip the reasoning channel; it is what emptied `content`.
      thinking: { chat_template_kwargs: { thinking: false }, reasoning_effort: 'none' },
    });
  }
  if (process.env.GROQ_API_KEY) {
    list.push({
      name: 'groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      jsonMode: true,
    });
  }
  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      name: 'openrouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
      jsonMode: true,
      headers: { 'HTTP-Referer': 'https://vlymbooq.qzz.io', 'X-Title': 'vlymbooq film' },
    });
  }
  return list;
}

function contentOf(data) {
  const msg = (data && data.choices && data.choices[0] && data.choices[0].message) || {};
  const direct = typeof msg.content === 'string' ? msg.content : '';
  if (direct.trim()) return direct;
  // A reasoning model that only filled the reasoning channel still wrote the
  // JSON there; read it rather than discarding a usable answer.
  if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
    return msg.reasoning_content;
  }
  return direct;
}

async function callOnce(backend, messages, tokens, withThinking, outDir, label) {
  const body = {
    model: backend.model,
    messages,
    temperature: 0.3,
    top_p: 0.9,
    // A floor of 2048: 1200 was eaten whole by reasoning tokens on NIM.
    max_tokens: Math.max(Number(tokens) || 0, 2048),
    stream: false,
  };
  if (backend.jsonMode) body.response_format = { type: 'json_object' };
  if (withThinking && backend.thinking) Object.assign(body, backend.thinking);

  const res = await fetch(backend.url, {
    method: 'POST',
    headers: Object.assign({
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + backend.key,
      'Accept': 'application/json',
    }, backend.headers || {}),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180000),
  });
  const text = await res.text();
  const tag = `${backend.name}-${label}-${withThinking ? 'think0' : 'plain'}`;
  try { fs.writeFileSync(path.join(outDir, `out-${tag}.txt`), text); } catch { /* evidence is best-effort */ }

  if (!res.ok) {
    const err = new Error(`${backend.name} HTTP ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error(`${backend.name} non-JSON: ${e.message}`); }
  const content = contentOf(data);
  const value = extractJson(content);
  if (value) return { value, content, backend: backend.name };
  throw new Error(`${backend.name} no JSON in reply (${content.trim().length} chars)`);
}

async function ask({
  system,
  prompt,
  schema,
  tokens = 800,
  outDir,
  label = 'ask',
}) {
  const dir = outDir || path.join(ROOT, 'out', 'nvidia');
  fs.mkdirSync(dir, { recursive: true });

  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: prompt },
  ];
  if (schema) {
    messages.push({
      role: 'user',
      content: 'Return only a JSON object matching this schema: ' + JSON.stringify(schema) + '\n' + prompt,
    });
  }

  try { fs.writeFileSync(path.join(dir, `prompt-${label}.txt`), prompt); } catch { /* best-effort */ }

  const chain = backends();
  if (!chain.length) {
    throw new Error('no model backend configured (set NVIDIA_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY)');
  }

  const started = Date.now();
  const errors = [];
  for (const backend of chain) {
    // Two shapes per backend: thinking suppressed, then plain (in case the
    // provider rejects the extra fields with a 400).
    const variants = backend.thinking ? [true, false] : [false];
    for (const withThinking of variants) {
      try {
        const hit = await callOnce(backend, messages, tokens, withThinking, dir, label);
        const wall = Date.now() - started;
        return { value: hit.value, attempt: `${hit.backend}${withThinking ? ':think0' : ''}`, wallMs: wall, stderr: '' };
      } catch (e) {
        errors.push(`${backend.name}${withThinking ? ' (thinking off)' : ''}: ${e.message}`);
        if (e.status && e.status !== 400 && e.status !== 422) break; // 401/429/5xx: skip to next backend
      }
    }
  }
  throw new Error(`no model produced JSON; tried ${chain.length} backend(s): ${errors.join(' | ')}`);
}

module.exports = { ask, extractJson };