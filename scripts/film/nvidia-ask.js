#!/usr/bin/env node
/*
 * One model call behind a provider chain, same shape as the original
 * scripts/film/nvidia-ask.js ask():
 *   ask({ system, prompt, schema, tokens, outDir, label })
 * returns { value, attempt, wallMs, stderr }.
 *
 * Why a chain and why discovery: the storyboard author used to fail with
 * "expected five lines, got none" because NVIDIA's reasoning model spent the
 * whole token budget thinking and returned an empty `content`. Pinning one
 * model per provider only moved the failure around -- the free tiers rotate
 * (429 on the big model), and a hard-coded slug gets retired (Groq's
 * llama-3.3-70b-versatile and OpenRouter's :free llama slug both 404 now).
 *
 * So this version:
 *   1. asks NIM to skip thinking (the empty-content cause) and reads
 *      `reasoning_content` when `content` is blank;
 *   2. lists each provider's models with the key it already has, and picks
 *      real, text-capable ids in a preference order;
 *   3. walks the candidates, moving past 429/404/5xx, across NVIDIA, Groq
 *      and OpenRouter, so one throttled model or one retired slug is not
 *      fatal.
 *
 * No weights download, no local binary, no llama.cpp.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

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

/* Ids that are embeddings, guards, audio or vision -- never a text writer. */
const NOT_A_WRITER = /embed|guard|safety|detect|nvclip|whisper|riva|arctic-embed|nemoretriever|ising|cosmos|gliner|pii|nemoguard|prompt-guard|translate|starcoder|video-detector|calibration|rerank/i;

function preferred(ids, order) {
  const out = [];
  for (const re of order) {
    for (const id of ids) {
      if (re.test(id) && !NOT_A_WRITER.test(id) && !out.includes(id)) out.push(id);
    }
  }
  // Anything else that still looks like a chat model, last.
  for (const id of ids) {
    if (!NOT_A_WRITER.test(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const modelCache = new Map();

async function discover(backend) {
  if (modelCache.has(backend.name)) return modelCache.get(backend.name);
  let ids = [];
  try {
    const res = await fetch(backend.modelsUrl, {
      headers: { authorization: 'Bearer ' + backend.key, accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const j = await res.json();
      const data = Array.isArray(j.data) ? j.data : [];
      ids = data
        .filter((m) => {
          if (!m || typeof m.id !== 'string') return false;
          // OpenRouter marks modality; keep text-out only.
          const out = m.architecture && m.architecture.output_modalities;
          if (Array.isArray(out) && !out.includes('text')) return false;
          return true;
        })
        .map((m) => m.id);
    }
  } catch { /* fall through to the static list */ }

  const ordered = preferred(ids, backend.order);
  for (const forced of backend.fallback) if (!ordered.includes(forced)) ordered.push(forced);
  modelCache.set(backend.name, ordered);
  return ordered;
}

function backends() {
  const list = [];
  if (process.env.NVIDIA_API_KEY) {
    list.push({
      name: 'nvidia',
      url: 'https://integrate.api.nvidia.com/v1/chat/completions',
      modelsUrl: 'https://integrate.api.nvidia.com/v1/models',
      key: process.env.NVIDIA_API_KEY,
      // Thinking suppression is what stopped the empty replies.
      thinking: { chat_template_kwargs: { thinking: false }, reasoning_effort: 'none' },
      // mistral-large-4 is the catalog's preferred writer; ultra is often 429.
      order: [/mistral-large-4/i, /nemotron-3-ultra/i, /glm-5\.3-flash/i, /minimax-m3\.1-flash/i, /nemotron-3\.5-lightning/i, /step-5/i],
      fallback: [
        process.env.NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b',
        'mistralai/mistral-large-4-1t-a52b',
        'z-ai/glm-5.3-flash',
        'nvidia/nemotron-3.5-lightning-30b-a3b',
      ],
      // The configured model goes first, as a plain id (a wrapper object here
      // turned into the literal string "[object Object]" and every call 400ed).
      head: () => [process.env.NVIDIA_MODEL].filter(Boolean),
    });
  }
  if (process.env.GROQ_API_KEY) {
    list.push({
      name: 'groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      modelsUrl: 'https://api.groq.com/openai/v1/models',
      key: process.env.GROQ_API_KEY,
      jsonMode: true,
      order: [/gpt-oss-120b/i, /qwen3/i, /gpt-oss-20b/i],
      fallback: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
    });
  }
  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      name: 'openrouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      modelsUrl: 'https://openrouter.ai/api/v1/models',
      key: process.env.OPENROUTER_API_KEY,
      jsonMode: true,
      headers: { 'HTTP-Referer': 'https://vlymbooq.qzz.io', 'X-Title': 'vlymbooq film' },
      order: [/llama-3\.3-70b/i, /qwen3.*(free|235b)/i, /deepseek.*(chat|v3)/i, /gpt-oss-120b/i],
      fallback: [],
    });
  }
  return list;
}

function contentOf(data) {
  const msg = (data && data.choices && data.choices[0] && data.choices[0].message) || {};
  const direct = typeof msg.content === 'string' ? msg.content : '';
  if (direct.trim()) return direct;
  if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) return msg.reasoning_content;
  return direct;
}

async function callOnce(backend, model, messages, tokens, opts, outDir, label) {
  const body = {
    model,
    messages,
    temperature: 0.3,
    top_p: 0.9,
    // 1200 was eaten whole by reasoning tokens on NIM; keep a floor.
    max_tokens: Math.max(Number(tokens) || 0, 2048),
    stream: false,
  };
  if (backend.jsonMode && opts.jsonMode) body.response_format = { type: 'json_object' };
  if (opts.thinking && backend.thinking) Object.assign(body, backend.thinking);

  const res = await fetch(backend.url, {
    method: 'POST',
    headers: Object.assign({
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + backend.key,
      'Accept': 'application/json',
    }, backend.headers || {}),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150000),
  });
  const text = await res.text();
  const safe = String(model).replace(/[^a-z0-9]+/gi, '-').slice(-40);
  try {
    fs.writeFileSync(path.join(outDir, `out-${backend.name}-${safe}-${label}.txt`), text);
  } catch { /* evidence is best-effort */ }

  if (!res.ok) {
    const err = new Error(`${backend.name}/${model} HTTP ${res.status}: ${text.slice(0, 160)}`);
    err.status = res.status;
    throw err;
  }
  let data;
  try { data = JSON.parse(text); } catch (e) {
    throw new Error(`${backend.name}/${model} non-JSON: ${e.message}`);
  }
  const content = contentOf(data);
  const value = extractJson(content);
  if (value) return { value, backend: backend.name, model };
  throw new Error(`${backend.name}/${model} no JSON in reply (${content.trim().length} chars)`);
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
  let calls = 0;
  const MAX_CALLS = 10;

  for (const backend of chain) {
    const models = (await discover(backend)).slice(0, 4);
    // Always try the configured model first, even if discovery missed it.
    const tried = new Set();
    const queue = [];
    for (const m of (backend.head ? backend.head() : [])) queue.push(m);
    for (const m of models) queue.push(m);

    for (const model of queue) {
      if (calls >= MAX_CALLS) break;
      if (!model || tried.has(model)) continue;
      tried.add(model);
      // NVIDIA: thinking suppressed first, then the same model with no extra
      // fields (mistral-large rejects chat_template_kwargs with a 400).
      // JSON-mode providers: json first, then plain.
      const variants = [];
      if (backend.thinking) variants.push({ thinking: true, jsonMode: false });
      if (backend.jsonMode) variants.push({ thinking: false, jsonMode: true });
      variants.push({ thinking: false, jsonMode: false });

      let fatal = false;
      for (const opts of variants) {
        if (calls >= MAX_CALLS || fatal) break;
        calls++;
        try {
          const hit = await callOnce(backend, model, messages, tokens, opts, dir, label);
          return {
            value: hit.value,
            attempt: `${hit.backend}:${hit.model}${opts.thinking ? ':think0' : ''}${opts.jsonMode ? ':json' : ''}`,
            wallMs: Date.now() - started,
            stderr: '',
          };
        } catch (e) {
          errors.push(e.message);
          // 400/422 usually means this variant's extra field is unsupported:
          // try the other variant. 429/404/5xx: give up on this model.
          if (e.status && e.status !== 400 && e.status !== 422) fatal = true;
        }
      }
    }
    if (calls >= MAX_CALLS) break;
  }
  throw new Error(`no model produced JSON after ${calls} call(s): ${errors.join(' | ')}`);
}

module.exports = { ask, extractJson };