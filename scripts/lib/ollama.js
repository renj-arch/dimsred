// Server-side model client shared by the model-only paper lanes.
//
// A lane always has a working local path (Ollama on the runner). Hosted
// backends are optional upgrades: each is opt-in, each is free-tier only, and
// any failure falls through to the next one and finally to the local model.
// The order is strongest-first, because a 9B local model is not good enough for
// authored lesson prose and the owner asked for the hosted models to lead.
const { spawn } = require('child_process');
const opencodeZen = require('./opencode-zen');

const HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
const MODEL = process.env.OLLAMA_MODEL || 'qwen3.5:9b';
const FAKE = process.env.OD_FAKE_TEXT || '';

// Transport guards for a single local-model call. These were hard-coded at
// 55/25/12 minutes, which killed the 27B CPU lane two minutes before it would
// have finished: deep-rewrite.yml documents 60-120 min per lesson, but the
// fixed 55-minute cap aborted the call (run 43457466546, "transport: hard cap
// 55min"). The caps exist to catch a genuinely hung stream, so they are now
// per-lane environment values rather than a fixed ceiling; the idle guard is
// what actually detects a stall, and it is unchanged by default.
//   OLLAMA_HARD_CAP_MIN    total wall clock for one call   (default 55)
//   OLLAMA_FIRST_BYTE_MIN  time allowed before first byte  (default 25)
//   OLLAMA_IDLE_MIN        time allowed between bytes      (default 12)
const HARD_CAP_MIN = Math.max(1, parseInt(process.env.OLLAMA_HARD_CAP_MIN || '55', 10) || 55);
const FIRST_BYTE_MIN = Math.max(1, parseInt(process.env.OLLAMA_FIRST_BYTE_MIN || '25', 10) || 25);
const IDLE_MIN = Math.max(1, parseInt(process.env.OLLAMA_IDLE_MIN || '12', 10) || 12);
// curl must not give up before the guard does, or a slow-but-alive stream would
// die with a bare "curl exit 28" instead of a readable reason.
const CURL_MAX_TIME = String(Math.max(5400, (HARD_CAP_MIN + 5) * 60));

function transportGuards() {
  return { hardCapMin: HARD_CAP_MIN, firstByteMin: FIRST_BYTE_MIN, idleMin: IDLE_MIN, curlMaxTime: CURL_MAX_TIME };
}

// Optional GitHub Models backend (free tier, OpenAI-compatible). A lane opts in
// with GH_MODELS=1 and GH_MODELS_TOKEN; every call then tries the hosted model
// first and falls back to the local Ollama model on any error, so an exhausted
// rate limit or outage degrades quality instead of stalling the chain.
const GH_MODELS = process.env.GH_MODELS === '1';
const GH_MODEL = process.env.GH_MODELS_MODEL || 'gpt-4o-mini';
const GH_TOKEN = process.env.GH_MODELS_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const GH_URL = 'https://models.github.ai/inference/chat/completions';

// Optional NVIDIA NIM backend (free prototyping tier, OpenAI-compatible).
// Opt in per lane with NVAPI=1 and NVIDIA_API_KEY; never required, and any
// failure falls through to the local Ollama model exactly like GH Models does.
//
// Model choice lives in ./nvidia-models.js, where every entry was verified with
// a real call. NVIDIA's own docs page was stale on 2026-11-13 (it listed models
// that return 410 end-of-life), so do not add an id from the docs alone.
// moonshotai/kimi-k3.1-pro is playground-only and 404s with any key.
const NVAPI = process.env.NVAPI === '1';
// Short aliases (nemotron-3-ultra, glm-5.3-flash, ...) resolve through the
// curated catalogue in ./nvidia-models.js. A full id passes through untouched,
// so a model NVIDIA adds tomorrow works without a code change. An empty value
// resolves to the catalogue default; every catalogue entry answered a live
// call on 2026-11-13 (see that file - the docs page was stale).
const _nvModel = require('./nvidia-models').resolve(process.env.NVIDIA_MODEL);
const NVIDIA_MODEL = _nvModel.id;
const NVIDIA_MODEL_TIER = _nvModel.tier;
let LAST_MODEL_ID = NVIDIA_MODEL;
const NVIDIA_KEY = process.env.NVIDIA_API_KEY || '';
// Several NVIDIA keys may live in the one secret; rotate so one rate-limited
// key does not stop the lane.
const NVIDIA_KEYS = String(NVIDIA_KEY).split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
const NVIDIA_URL = process.env.NVIDIA_URL || 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_MAX_TOKENS = 16384;
let warnedUnknownNvidia = false;
// The actual backend/model that answered the most recent call. Provenance
// fields must use this, not OLLAMA_MODEL, or hosted questions are mislabelled
// as qwen3.5:9b.
let LAST_SERVED = '';

// Optional Groq backend (free tier, OpenAI-compatible, very low latency).
// Verified live on 2026-11-14: the account exposes openai/gpt-oss-120b and
// qwen/qwen3.8-27b; llama-3.3-70b-versatile is gone (404 model_not_found), so
// do not copy an old model name from a blog post.
const GROQ = process.env.GROQ === '1';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const GROQ_KEY = process.env.GROQ_API_KEY || '';
const GROQ_URL = process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';

// Optional OpenRouter backend (free models only). The default is the same
// Nemotron 550B that NVIDIA serves directly, reached through a second provider
// so one outage or rate limit does not stop a lane. Free ids carry the ":free"
// suffix; a paid id here would violate the no-paid-keys rule in AGENTS.md.
const OPENROUTER = process.env.OPENROUTER === '1';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'deepseek/deepseek-chat';
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';
// Several OpenRouter keys may live in the one secret (comma/space separated).
// Rotate across them so one exhausted/orphaned key does not stop the lane.
const OPENROUTER_KEYS = String(OPENROUTER_KEY).split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
let _orRR = 0;
const OPENROUTER_URL = process.env.OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions';

// Additional DeepSeek-capable OpenAI-compatible gateways the owner supplied.
// A route is attempted only when its key is present (the workflows pass the
// secret through), so adding these never breaks a lane that lacks the key.
// Verified live 2026-12-12:
//   FastRouter   -> deepseek/deepseek-v4.1-flash  HTTP 200
//   BazaarLink   -> deepseek-flash-free           HTTP 200
//   Abliteration -> abliterated-model             HTTP 200
const FASTROUTER_KEY = process.env.FASTROUTER_API_KEY || '';
const FASTROUTER_MODEL = process.env.FASTROUTER_MODEL || 'deepseek/deepseek-v4.1-flash';
const FASTROUTER_URL = process.env.FASTROUTER_URL || 'https://api.fastrouter.ai/v1/chat/completions';
const BAZAARLINK_KEY = process.env.BAZAARLINK_API_KEY || '';
const BAZAARLINK_MODEL = process.env.BAZAARLINK_MODEL || 'deepseek-flash-free';
const BAZAARLINK_URL = process.env.BAZAARLINK_URL || 'https://api.bazaarlink.ai/v1/chat/completions';
const ABLITERATION_KEY = process.env.ABLITERATION_API_KEY || '';
const ABLITERATION_MODEL = process.env.ABLITERATION_MODEL || 'abliterated-model';
const ABLITERATION_URL = process.env.ABLITERATION_URL || 'https://api.abliteration.ai/v1/chat/completions';
const SANDBASE_KEY = process.env.SANDBASE_API_KEY || '';
const SANDBASE_MODEL = process.env.SANDBASE_MODEL || 'deepseek/deepseek-v4.1-flash';
const SANDBASE_URL = process.env.SANDBASE_URL || 'https://api.sandbase.ai/v1/chat/completions';

// TokenRouter (owner-supplied). A second FREE DeepSeek V4.1 Flash gateway,
// OpenAI-compatible. Verified live 2026-12-14: GET /v1/models lists
// deepseek/deepseek-v4.1-flash-1017-free and a chat call answers HTTP 200
// (returns reasoning_content). It leads the owner gateways because it serves
// the real deepseek-v4.1-flash weights on a free tier. A route is attempted
// only when TOKENROUTER_API_KEY is present, so lanes that lack the secret are
// unaffected.
const TOKENROUTER_KEY = process.env.TOKENROUTER_API_KEY || '';
// Several keys may live in the one secret (comma / semicolon / whitespace
// separated). Rotate across them so one exhausted key does not stop the lane.
const TOKENROUTER_KEYS = String(TOKENROUTER_KEY).split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
const TOKENROUTER_MODEL = process.env.TOKENROUTER_MODEL || 'deepseek/deepseek-v4.1-flash-1017-free';
const TOKENROUTER_URL = process.env.TOKENROUTER_URL || 'https://api.tokenrouter.com/v1/chat/completions';
// Round-robin start key so several live keys share the load instead of the
// first working one hitting its cap while the rest sit idle.
let _trRR = 0;

// Owner-supplied free gateways (verified live 2026-12-30). All three are
// OpenAI-compatible and were tested with a real chat completion before being
// wired in. Each route is used only when its key is present.
//   Vaaya            https://vaaya.ai/api/llm/v1        (200k free tokens/day, resets midnight IST)
//   Inferdex         https://inferdex.dev/v1             (free DeepSeek/Muse models)
//   HundredMillionSeek https://100milionseek.top/v1      (deepseek-v4.1-flash-free)
const VAAYA_KEY = process.env.VAAYA_API_KEY || '';
const VAAYA_URL = process.env.VAAYA_URL || 'https://vaaya.ai/api/llm/v1/chat/completions';
const VAAYA_DEFAULT_MODELS = ['vaaya/free', 'deepseek/deepseek-v4.1-flash:free', 'openai/gpt-oss-120b:free', 'google/gemma-4-26b-a4b-it:free', 'openai/gpt-oss-20b:free'];
const VAAYA_MODELS = (function () {
  const env = String(process.env.VAAYA_MODEL || '').trim();
  const list = [];
  if (env) list.push(env);
  VAAYA_DEFAULT_MODELS.forEach(function (m) { if (list.indexOf(m) === -1) list.push(m); });
  return list;
})();
let VAAYA_MODEL = VAAYA_MODELS[0];
async function callVaaya(messages, opts) {
  let lastErr = null;
  const order = [VAAYA_MODEL].concat(VAAYA_MODELS.filter(function (m) { return m !== VAAYA_MODEL; }));
  for (let i = 0; i < order.length; i++) {
    const model = order[i];
    try {
      const out = await callOpenAICompatible('Vaaya', VAAYA_URL, VAAYA_KEY, model, messages, opts, null, null);
      if (VAAYA_MODEL !== model) log('Vaaya: using ' + model + ' (reliable/latest available)');
      VAAYA_MODEL = model;
      return out;
    } catch (e) {
      lastErr = e;
      const msg = String(e.message || '');
      if (/404|429|rate.?limit|quota|resource.?exhausted|not found|no longer available|not available|unsupported|no text|reasoning/i.test(msg)) {
        log('Vaaya model ' + model + ' unavailable - trying next model');
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('Vaaya: no available model');
}

const INFERDEX_KEY = process.env.INFERDEX_API_KEY || '';
const INFERDEX_URL = process.env.INFERDEX_URL || 'https://inferdex.dev/v1/chat/completions';
const INFERDEX_DEFAULT_MODELS = ['inferdex/deepseek-v4.1-flash-1214-batch:free', 'inferdex/muse-ember-1.1:free', 'inferdex/deepseek-v4.1-flash-1214-flex:free'];
const INFERDEX_MODELS = (function () {
  const env = String(process.env.INFERDEX_MODEL || '').trim();
  const list = [];
  if (env) list.push(env);
  INFERDEX_DEFAULT_MODELS.forEach(function (m) { if (list.indexOf(m) === -1) list.push(m); });
  return list;
})();
let INFERDEX_MODEL = INFERDEX_MODELS[0];
async function callInferdex(messages, opts) {
  let lastErr = null;
  const order = [INFERDEX_MODEL].concat(INFERDEX_MODELS.filter(function (m) { return m !== INFERDEX_MODEL; }));
  for (let i = 0; i < order.length; i++) {
    const model = order[i];
    try {
      const out = await callOpenAICompatible('Inferdex', INFERDEX_URL, INFERDEX_KEY, model, messages, opts, null, null);
      if (INFERDEX_MODEL !== model) log('Inferdex: using ' + model + ' (reliable/latest available)');
      INFERDEX_MODEL = model;
      return out;
    } catch (e) {
      lastErr = e;
      const msg = String(e.message || '');
      if (/404|429|rate.?limit|quota|resource.?exhausted|not found|no longer available|not available|unsupported|no text|reasoning|402/i.test(msg)) {
        log('Inferdex model ' + model + ' unavailable - trying next model');
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('Inferdex: no available model');
}

const HUNDREDMSEEK_KEY = process.env.HUNDREDMSEEK_API_KEY || process.env.HUNDRED_MILLION_SEEK_API_KEY || '';
const HUNDREDMSEEK_URL = process.env.HUNDREDMSEEK_URL || 'https://100milionseek.top/v1/chat/completions';
const HUNDREDMSEEK_MODEL = process.env.HUNDREDMSEEK_MODEL || 'deepseek-v4.1-flash-free';
function callHundredMseek(messages, opts) {
  return callOpenAICompatible('HundredMillionSeek', HUNDREDMSEEK_URL, HUNDREDMSEEK_KEY, HUNDREDMSEEK_MODEL, messages, opts, null, null);
}

// Optional Google Gemini backend. GEMINI_API_KEY has been configured since
// 2026-05-29 but only weekly-pdfs.yml ever used it; the shared router never
// asked, so every writer lane ignored a key it already had. The Free Tier is
// a separate daily quota from Groq/OpenRouter, and Gemini's OpenAI-compatible
// endpoint means this is the same call shape as the other hosted routes.
// Opt in per lane with GEMINI=1.
const GEMINI = process.env.GEMINI === '1';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
// Ordered model fallback: if one Gemini model is retired (404 / no longer
// available), the router automatically tries the next reliable/newest model
// and remembers the working one for the rest of the run. Set GEMINI_MODEL
// to pin a model if needed; it is tried first and falls back on retirement.
const GEMINI_DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash', 'gemini-3.8-flash'];
const GEMINI_MODELS = (function () {
  const env = String(process.env.GEMINI_MODEL || '').trim();
  const list = [];
  if (env) list.push(env);
  GEMINI_DEFAULT_MODELS.forEach(function (m) { if (list.indexOf(m) === -1) list.push(m); });
  return list;
})();
let GEMINI_MODEL = GEMINI_MODELS[0];
const GEMINI_URL = process.env.GEMINI_URL ||
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
async function callGemini(messages, opts) {
  let lastErr = null;
  const order = [GEMINI_MODEL].concat(GEMINI_MODELS.filter(function (m) { return m !== GEMINI_MODEL; }));
  for (let i = 0; i < order.length; i++) {
    const model = order[i];
    try {
      const out = await callOpenAICompatible('Gemini', GEMINI_URL, GEMINI_KEY, model, messages, opts, null, null);
      if (GEMINI_MODEL !== model) log('Gemini: using ' + model + ' (reliable/latest available)');
      GEMINI_MODEL = model;
      return out;
    } catch (e) {
      lastErr = e;
      const msg = String(e.message || '');
      if (/404|429|rate.?limit|quota|resource.?exhausted|not found|no longer available|not available|models\/gemini|unsupported/i.test(msg)) {
        log('Gemini model ' + model + ' unavailable - trying next model');
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('Gemini: no available model');
}

// Optional Refuseless backend (credit-based, OpenAI-compatible). Gated behind
// REFUSELESS=1 because it is PAID, unlike the other hosted routes. It sits last
// before the local model so a free route is always tried first. Current live
// state of the owner's key on 2026-11-15: /v1/models works, the free model
// (deepseek-v4.1-flash-abliterated-free) answers 429 "free slots at capacity",
// and paid models answer 402 "insufficient credits". Enable it after a top-up.
const REFUSELESS = process.env.REFUSELESS === '1';
const REFUSELESS_KEY = process.env.REFUSELESS_API_KEY || '';
const REFUSELESS_MODEL = process.env.REFUSELESS_MODEL || 'deepseek-v4.1-flash-fast';
const REFUSELESS_URL = process.env.REFUSELESS_URL || 'https://api.refuseless.com/v1/chat/completions';
function callRefuseless(messages, opts) {
  return callOpenAICompatible('Refuseless', REFUSELESS_URL, REFUSELESS_KEY, REFUSELESS_MODEL, messages, opts, null, {
    reasoning_effort: opts.reasoningEffort || 'low'
  });
}

// Optional Token Harbor backend (OpenAI-compatible). The owner runs the free
// DeepSeek V4.1 Flash through it locally; this makes the same route available to
// the CI lanes. Nothing is hardcoded and nothing is guessed: it is skipped unless
// TOKENHARBOR=1 AND TOKENHARBOR_API_KEY AND TOKENHARBOR_URL are all set. The URL
// must be the full chat-completions endpoint (…/v1/chat/completions).
const TOKENHARBOR = process.env.TOKENHARBOR === '1';
const TOKENHARBOR_KEY = process.env.TOKENHARBOR_API_KEY || '';
// Several keys may live in the one secret (comma / semicolon / whitespace
// separated). Rotate across them so one exhausted key does not stop the lane.
const TOKENHARBOR_KEYS = String(TOKENHARBOR_KEY).split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
const TOKENHARBOR_MODEL = process.env.TOKENHARBOR_MODEL || 'deepseek-v4.1-flash';
const TOKENHARBOR_URL = process.env.TOKENHARBOR_URL || '';
const TOKENHARBOR_MAX_TOKENS = parseInt(process.env.TOKENHARBOR_MAX_TOKENS || '14000', 10);
// Round-robin start key: with several live keys we must not send every call to
// the first working one (it would hit its per-period cap while the rest idle).
let _thRR = 0;
async function callTokenHarbor(messages, opts) {
  // deepseek-v4.1-flash is a reasoning model: a small max_tokens is spent
  // entirely on hidden reasoning and returns no answer, which fails the call
  // (correctly) and pushes the lane onto the next backend. Give it a floor big
  // enough to reason AND answer, so an enabled route actually serves.
  const o = Object.assign({}, opts, { numPredict: Math.max((opts && opts.numPredict) || 0, TOKENHARBOR_MAX_TOKENS) });
  let lastErr = null;
  const n = TOKENHARBOR_KEYS.length;
  const start = n ? (_thRR++ % n) : 0;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    try {
      return await callOpenAICompatible('TokenHarbor', TOKENHARBOR_URL, TOKENHARBOR_KEYS[i], TOKENHARBOR_MODEL, messages, o, null, null);
    } catch (e) {
      lastErr = e;
      log('TokenHarbor key #' + (i + 1) + '/' + n + ' failed (' + e.message + ')');
    }
  }
  throw lastErr || new Error('TokenHarbor: no usable key');
}

function log(msg) { console.log('[model] ' + msg); }

function curlChat(payload) {
  const args = ['-sS', '--max-time', CURL_MAX_TIME, '-w', '\\n%{http_code}',
    HOST + '/api/chat', '-H', 'Content-Type: application/json', '-d', '@-'];
  return new Promise(function (resolve, reject) {
    const child = spawn('curl', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', settled = false;
    const startedAt = Date.now();
    let firstByteAt = 0, lastByteAt = Date.now();
    const mon = setInterval(function () {
      const now = Date.now();
      if (now - startedAt > HARD_CAP_MIN * 60000) return fail('hard cap ' + HARD_CAP_MIN + 'min');
      if (!firstByteAt) {
        if (now - startedAt > FIRST_BYTE_MIN * 60000) return fail('no first byte in ' + FIRST_BYTE_MIN + 'min');
      } else if (now - lastByteAt > IDLE_MIN * 60000) return fail('no byte for ' + IDLE_MIN + 'min');
    }, 5000);
    function fail(why) {
      if (settled) return;
      settled = true; clearInterval(mon);
      try { child.kill('SIGKILL'); } catch (e) {}
      reject(new Error('transport: ' + why));
    }
    child.stdout.on('data', function (d) {
      if (!firstByteAt) { firstByteAt = Date.now(); log('first byte at ' + Math.round((firstByteAt - startedAt) / 1000) + 's'); }
      lastByteAt = Date.now(); out += d.toString('utf8');
      if (out.length > 32 * 1024 * 1024) fail('buffer cap');
    });
    child.stderr.on('data', function (d) { err += d.toString('utf8'); });
    child.on('error', function (e) { if (!settled) { settled = true; clearInterval(mon); reject(e); } });
    child.on('close', function (code) {
      if (settled) return;
      settled = true; clearInterval(mon);
      if (code === 0) resolve(out);
      else if (code === 7) reject(new Error('local Ollama is not reachable at 127.0.0.1:11434 (this runner has no local model installed)'));
      else reject(new Error('curl exit ' + code + ' ' + err.slice(0, 300)));
    });
    child.stdin.on('error', function () {});
    child.stdin.write(payload); child.stdin.end();
  });
}

function parseChatStream(out) {
  const lines = String(out || '').split('\n');
  let httpCode = '';
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length && /^\d{3}$/.test(lines[lines.length - 1].trim())) httpCode = lines.pop().trim();
  let text = '', thinking = '', doneReason = '';
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.charAt(0) !== '{') continue;
    try {
      const j = JSON.parse(t);
      if (j.message) {
        if (typeof j.message.content === 'string') text += j.message.content;
        if (typeof j.message.thinking === 'string') thinking += j.message.thinking;
      }
      if (typeof j.response === 'string') text += j.response;
      if (j.done && j.done_reason) doneReason = String(j.done_reason);
    } catch (e) { /* partial line */ }
  }
  return { text: text.trim() || thinking.trim(), httpCode: httpCode, doneReason: doneReason };
}

// Reasoning models (Nemotron, gpt-oss) put chain-of-thought in
// message.reasoning_content or message.reasoning and the actual answer in
// message.content. When max_tokens is too small the whole budget is spent on
// reasoning, content is empty, and finish_reason is "length". Returning the
// reasoning text would splice the model's private deliberation into a lesson,
// so that case must fail loudly and fall through to the next backend instead.
function answerText(j, label) {
  const choice = j && j.choices && j.choices[0];
  const msg = choice && choice.message;
  if (!msg) throw new Error(label + ' returned no message');
  const content = typeof msg.content === 'string' ? msg.content.trim() : '';
  if (content) return content;
  const reasoning = msg.reasoning_content || msg.reasoning;
  if (reasoning) {
    throw new Error(
      label + ' spent its whole token budget on reasoning before answering ' +
      '(finish_reason=' + (choice.finish_reason || 'unknown') + ') - raise the token budget'
    );
  }
  throw new Error(label + ' returned no text');
}

async function callGHModels(messages, opts) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, opts.timeoutMs || 240000);
  try {
    const res = await fetch(GH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + GH_TOKEN,
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: JSON.stringify({
        model: GH_MODEL,
        messages: messages,
        temperature: opts.temperature == null ? 0.4 : opts.temperature,
        max_tokens: opts.numPredict || 2400
      }),
      signal: ctrl.signal
    });
    if (!res.ok) {
      const detail = await res.text().catch(function () { return ''; });
      throw new Error('GitHub Models HTTP ' + res.status + ' ' + detail.slice(0, 200));
    }
    const j = await res.json();
    return { text: answerText(j, 'GitHub Models'), httpCode: '200', doneReason: 'stop' };
  } finally {
    clearTimeout(timer);
  }
}

async function callNvidia(messages, opts) {
  if (!_nvModel.known && !warnedUnknownNvidia) {
    warnedUnknownNvidia = true;
    log('NVIDIA_MODEL "' + NVIDIA_MODEL + '" is not in the curated catalogue (docs/model-backends.md) - sending it anyway');
  }
  const wanted = opts && opts.model ? require('./nvidia-models').resolve(opts.model) : null;
  const modelId = (wanted && wanted.id) ? wanted.id : NVIDIA_MODEL;
  LAST_MODEL_ID = modelId;
  const budget = Math.min(opts.numPredict || 2400, NVIDIA_MAX_TOKENS);
  const keys = NVIDIA_KEYS.length ? NVIDIA_KEYS : [''];
  let lastErr = null;
  for (let ki = 0; ki < keys.length; ki++) {
    // First try the requested budget; if the model still spends it all on
    // reasoning (finish_reason=length with empty content), one retry with the
    // full budget. That is the same failure that emptied the storyboard author.
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { ctrl.abort(); }, opts.timeoutMs || 240000);
      try {
        const res = await fetch(NVIDIA_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': 'Bearer ' + keys[ki]
          },
          body: JSON.stringify({
            model: modelId,
            messages: messages,
            temperature: opts.temperature == null ? 0.4 : opts.temperature,
            max_tokens: attempt === 0 ? budget : NVIDIA_MAX_TOKENS,
            // Nemotron is a reasoning model. Without this, a question batch spends
            // its whole max_tokens on private reasoning and returns empty content
            // with finish_reason=length. reasoning_effort alone was not enough:
            // the 550B still ran to `length`, so also ask the chat template to skip
            // the thinking channel outright.
            reasoning_effort: opts.reasoningEffort || 'none',
            chat_template_kwargs: { thinking: false },
            stream: false
          }),
          signal: ctrl.signal
        });
        if (!res.ok) {
          const detail = await res.text().catch(function () { return ''; });
          // A 404 here almost always means NVIDIA has the model in playground but
          // not behind the API. Say so instead of letting it look like a bad key.
          const hint = res.status === 404 || res.status === 403
            ? ' (model may be playground-only on build.nvidia.com - check NVIDIA_MODEL)'
            : '';
          throw new Error('NVIDIA NIM HTTP ' + res.status + hint + ' ' + detail.slice(0, 200));
        }
        const j = await res.json();
        try {
          return { text: answerText(j, 'NVIDIA NIM'), httpCode: '200', doneReason: 'stop' };
        } catch (e) {
          // Only the "ran out of budget thinking" case is worth a second call.
          if (attempt === 0 && /budget on reasoning/.test(String(e.message))) {
            log('NVIDIA NIM ran to length on reasoning; retrying with the full token budget');
            continue;
          }
          lastErr = e;
          break;
        }
      } catch (e) {
        lastErr = e;
        if (keys.length > 1) log('NVIDIA NIM key #' + (ki + 1) + '/' + keys.length + ' failed (' + e.message + ')');
        break; // try the next key
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw lastErr || new Error('NVIDIA: no usable key');
}

// One OpenAI-compatible chat call, used by the Groq and OpenRouter backends.
// Their payloads are identical to NVIDIA's; only the URL, key and headers
// differ, so a single function keeps the three routes honest about limits.
async function callOpenAICompatible(label, url, key, model, messages, opts, extraHeaders, extraBody) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, opts.timeoutMs || 240000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': 'Bearer ' + key,
        ...(extraHeaders || {})
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: opts.temperature == null ? 0.4 : opts.temperature,
        max_tokens: opts.numPredict || 2400,
        stream: false,
        ...(extraBody || {})
      }),
      signal: ctrl.signal
    });
    if (!res.ok) {
      const detail = await res.text().catch(function () { return ''; });
      throw new Error(label + ' HTTP ' + res.status + ' ' + detail.slice(0, 200));
    }
    const j = await res.json();
    return { text: answerText(j, label), httpCode: '200', doneReason: 'stop' };
  } finally {
    clearTimeout(timer);
  }
}

function callGroq(messages, opts) {
  return callOpenAICompatible('Groq', GROQ_URL, GROQ_KEY, GROQ_MODEL, messages, opts, null, {
    reasoning_effort: opts.reasoningEffort || 'low'
  });
}

async function callOpenRouter(messages, opts) {
  // OpenRouter asks for an identifying referer/title; they are attribution, not
  // authentication, and are safe to send from CI. Rotate keys (a 402 on a
  // zero-credit key falls through to the next).
  const n = OPENROUTER_KEYS.length;
  const start = n ? (_orRR++ % n) : 0;
  let lastErr = null;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    try {
      return await callOpenAICompatible('OpenRouter', OPENROUTER_URL, OPENROUTER_KEYS[i], OPENROUTER_MODEL, messages, opts, {
        'HTTP-Referer': 'https://vlymbooq.qzz.io',
        'X-Title': 'vlymbooq study course'
      }, {
        reasoning: { effort: opts.reasoningEffort || 'low' }
      });
    } catch (e) {
      lastErr = e;
      log('OpenRouter key #' + (i + 1) + '/' + n + ' failed (' + e.message + ')');
    }
  }
  throw lastErr || new Error('OpenRouter: no usable key');
}

function callFastRouter(messages, opts) {
  return callOpenAICompatible('FastRouter', FASTROUTER_URL, FASTROUTER_KEY, FASTROUTER_MODEL, messages, opts, null, {
    reasoning: { effort: opts.reasoningEffort || 'low' }
  });
}

function callBazaarLink(messages, opts) {
  return callOpenAICompatible('BazaarLink', BAZAARLINK_URL, BAZAARLINK_KEY, BAZAARLINK_MODEL, messages, opts, null, null);
}

function callSandbase(messages, opts) {
  return callOpenAICompatible('Sandbase', SANDBASE_URL, SANDBASE_KEY, SANDBASE_MODEL, messages, opts, null, null);
}

// The same Sandbase gateway also serves the open-weight models a local setup
// would run (Llama 3.3 70B, Qwen, GLM). They are fallbacks for the reasoning
// routes: cheap, and independent of the DeepSeek quota.
function callSandbaseModel(model) {
  return function (messages, opts) {
    return callOpenAICompatible('Sandbase ' + model, SANDBASE_URL, SANDBASE_KEY, model, messages, opts, null, null);
  };
}

function callTokenRouter(messages, opts) {
  // deepseek-v4.1-flash is a reasoning model: a small max_tokens is spent
  // entirely on hidden reasoning and returns no answer. Give it enough to
  // reason AND answer, matching the TokenHarbor floor. It is also the last free
  // route when the others are rate-limited/out of credit, so allow a long
  // per-call timeout and retry once before giving up.
  const o = Object.assign({}, opts, {
    numPredict: Math.max((opts && opts.numPredict) || 0, 14000),
    timeoutMs: Math.max((opts && opts.timeoutMs) || 0, 480000)
  });
  let lastErr = null;
  const n = TOKENROUTER_KEYS.length;
  const start = n ? (_trRR++ % n) : 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      try {
        return callOpenAICompatible('TokenRouter', TOKENROUTER_URL, TOKENROUTER_KEYS[i], TOKENROUTER_MODEL, messages, o, null, null);
      } catch (e) {
        lastErr = e;
        log('TokenRouter key #' + (i + 1) + '/' + n + ' failed (' + e.message + ')');
      }
    }
    if (attempt === 0) log('TokenRouter: retrying after a short pause');
  }
  throw lastErr || new Error('TokenRouter: no usable key');
}

function callAbliteration(messages, opts) {
  return callOpenAICompatible('Abliteration', ABLITERATION_URL, ABLITERATION_KEY, ABLITERATION_MODEL, messages, opts, null, null);
}

// Ordered strongest-first: FastRouter serves the real DeepSeek V4.1 Flash, the
// model this site was authored around; the others are DeepSeek-class fallbacks.
// Ordered fastest-first: FastRouter (premium, fast) leads so a paid/quick key
// is used before the slow FREE TokenRouter route. TokenRouter is tried later in
// callLLMOnce, as the reliable fallback when the premium routes are dry.
const GATEWAYS = [
  { name: 'Vaaya', model: VAAYA_MODEL, key: VAAYA_KEY, call: callVaaya },
  { name: 'Inferdex', model: INFERDEX_MODEL, key: INFERDEX_KEY, call: callInferdex },
  { name: 'HundredMillionSeek', model: HUNDREDMSEEK_MODEL, key: HUNDREDMSEEK_KEY, call: callHundredMseek },
  { name: 'Sandbase', model: SANDBASE_MODEL, key: SANDBASE_KEY, call: callSandbase },
  { name: 'Sandbase Llama-3.3-70B', model: 'meta/llama-3.3-70b-instruct', key: SANDBASE_KEY, call: callSandbaseModel('meta/llama-3.3-70b-instruct') },
  { name: 'Sandbase Qwen3.5-35B', model: 'alibaba/qwen3.5-35b-a3b', key: SANDBASE_KEY, call: callSandbaseModel('alibaba/qwen3.5-35b-a3b') },
  { name: 'Sandbase GLM-5.3', model: 'z-ai/glm-5.3', key: SANDBASE_KEY, call: callSandbaseModel('z-ai/glm-5.3') },
  { name: 'FastRouter', model: FASTROUTER_MODEL, key: FASTROUTER_KEY, call: callFastRouter },
  { name: 'BazaarLink', model: BAZAARLINK_MODEL, key: BAZAARLINK_KEY, call: callBazaarLink },
  { name: 'Abliteration', model: ABLITERATION_MODEL, key: ABLITERATION_KEY, call: callAbliteration }
];

// The OpenCode CLI takes one prompt, not a message array. Keep the role labels
// so a system instruction is not silently merged into the user turn.
function flattenPrompt(messages) {
  return (messages || []).map(function (m) {
    const role = m && m.role === 'system' ? 'SYSTEM' : 'USER';
    return role + ':\n' + String((m && m.content) || '');
  }).join('\n\n');
}

async function callLLM(messages, opts) {
  opts = opts || {};
  if (FAKE) return { text: FAKE, doneReason: 'stop' };

  // When every free backend is rate-limited (HTTP 429), retry the whole
  // chain after a backoff instead of failing immediately. Quotas can reset
  // between retries (daily token limits roll at midnight, per-minute limits
  // roll in seconds). Keep the total wall-clock bounded so a lane never
  // hangs waiting for a quota that will not reset in this run.
  const MAX_RETRIES = 3;
  const BACKOFF_BASE_MS = 15000; // 15s, 30s, 45s
  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const waitMs = BACKOFF_BASE_MS * attempt;
      log('all backends failed on attempt ' + attempt + ' (' + String(lastError && lastError.message || '').slice(0, 120) + '); retrying in ' + (waitMs / 1000) + 's...');
      await new Promise(function (resolve) { setTimeout(resolve, waitMs); });
    }
    try {
      return await callLLMOnce(messages, opts);
    } catch (e) {
      lastError = e;
      // Only retry on 429 (rate limit) or 5xx (server error). A 400/401/403
      // means the backend is configured wrong and will not recover.
      const msg = String(e.message || '');
      const isRetryable = /429|5\d\d/.test(msg);
      if (!isRetryable || attempt === MAX_RETRIES) throw e;
    }
  }
  throw new Error('MODEL_UNAVAILABLE: all backends exhausted after ' + (MAX_RETRIES + 1) + ' attempts; last error: ' + String(lastError && lastError.message || '').slice(0, 120));
}

// Single attempt through the full backend chain. Extracted from the old
// callLLM body so the retry wrapper above can call it repeatedly.
var NVIDIA_DEAD = false;
async function callLLMOnce(messages, opts) {
  // Owner-supplied DeepSeek gateways first (FastRouter leads: it serves the real
  // deepseek-v4.1-flash). Each is tried only if its key is present.
  for (const g of GATEWAYS) {
    if (!g.key) continue;
    try {
      const r = await g.call(messages, opts);
      LAST_SERVED = g.name + ' ' + g.model;
      log('served by ' + g.name + ' ' + g.model);
      return r;
    } catch (e) {
      log(g.name + ' failed (' + e.message + ') - trying the next backend');
    }
  }
  // OpenRouter DeepSeek first: a working, reliable DeepSeek (the free routes —
  // TokenHarbor/Zen — are exhausted, and NVIDIA emits junk). Falls through on
  // any failure.
  if (OPENROUTER && OPENROUTER_KEYS.length) {
    try {
      const or = await callOpenRouter(messages, opts);
      LAST_SERVED = 'OpenRouter ' + OPENROUTER_MODEL;
      log('served by OpenRouter ' + OPENROUTER_MODEL);
      return or;
    } catch (e) {
      log('OpenRouter failed (' + e.message + ') - trying the next backend');
    }
  }
  // TokenRouter (free DeepSeek) — reliable but slow. It is the fallback after the
  // premium routes (FastRouter / BazaarLink / Abliteration / OpenRouter), so a
  // fast paid key is always preferred and the free route only carries the load
  // when nothing better is available.
  if (TOKENROUTER_KEYS.length) {
    try {
      const tr = await callTokenRouter(messages, opts);
      LAST_SERVED = 'TokenRouter ' + TOKENROUTER_MODEL;
      log('served by TokenRouter ' + TOKENROUTER_MODEL);
      return tr;
    } catch (e) {
      log('TokenRouter failed (' + e.message + ') - trying the next backend');
    }
  }
  // The owner asked for the free DeepSeek route first. It runs through the
  // OpenCode CLI because Zen's raw API rejects free models with HTTP 429.
  // A missing CLI, exhausted free quota or any other failure falls through.
  if (opencodeZen.ENABLED && opencodeZen.KEY) {
    try {
      const zen = await opencodeZen.run(flattenPrompt(messages));
      LAST_SERVED = 'OpenCode Zen ' + opencodeZen.MODEL;
      log('served by OpenCode Zen ' + opencodeZen.MODEL);
      return zen;
    } catch (e) {
      log('OpenCode Zen failed (' + e.message + ') - trying the next backend');
    }
  }
  // Token Harbor (free DeepSeek V4.1 Flash), when the URL and key are provided.
  if (TOKENHARBOR && TOKENHARBOR_KEYS.length && TOKENHARBOR_URL) {
    try {
      const th = await callTokenHarbor(messages, opts);
      LAST_SERVED = 'TokenHarbor ' + TOKENHARBOR_MODEL;
      log('served by TokenHarbor ' + TOKENHARBOR_MODEL);
      return th;
    } catch (e) {
      log('TokenHarbor failed (' + e.message + ') - trying the next backend');
    }
  }
  // NVIDIA NIM emits malformed prose for long-form content, so it now sits
  // AFTER the clean DeepSeek/Groq hosts (moved 2026-12-12) and is only reached
  // when every quality route has failed.
  if (GEMINI && GEMINI_KEY) {
    try {
      const gm = await callGemini(messages, opts);
      LAST_SERVED = 'Gemini ' + GEMINI_MODEL;
      log('served by Gemini ' + GEMINI_MODEL);
      return gm;
    } catch (e) {
      log('Gemini failed (' + e.message + ') - trying the next backend');
    }
  }
  if (GROQ && GROQ_KEY) {
    try {
      const gq = await callGroq(messages, opts);
      LAST_SERVED = 'Groq ' + GROQ_MODEL;
      log('served by Groq ' + GROQ_MODEL);
      return gq;
    } catch (e) {
      log('Groq failed (' + e.message + ') - trying the next backend');
    }
  }
  if (NVAPI && NVIDIA_KEY && !NVIDIA_DEAD && process.env.NVIDIA_OFF !== '1') {
    try {
      const nv = await callNvidia(messages, opts);
      LAST_SERVED = 'NVIDIA NIM ' + LAST_MODEL_ID;
      log('served by NVIDIA NIM ' + LAST_MODEL_ID);
      return nv;
    } catch (e) {
      if (/DEGRADED|HTTP 404|playground-only/i.test(String(e.message))) NVIDIA_DEAD = true;
      log('NVIDIA NIM failed (' + e.message + ') - trying the next backend' + (NVIDIA_DEAD ? ' (NVIDIA disabled for this run)' : ''));
    }
  }
  if (GH_MODELS && GH_TOKEN) {
    try {
      const gh = await callGHModels(messages, opts);
      LAST_SERVED = 'GitHub Models ' + GH_MODEL;
      log('served by GitHub Models ' + GH_MODEL);
      return gh;
    } catch (e) {
      log('GitHub Models failed (' + e.message + ') - falling back to Ollama ' + MODEL);
    }
  }
  if (REFUSELESS && REFUSELESS_KEY) {
    try {
      const rf = await callRefuseless(messages, opts);
      LAST_SERVED = 'Refuseless ' + REFUSELESS_MODEL;
      log('served by Refuseless ' + REFUSELESS_MODEL);
      return rf;
    } catch (e) {
      log('Refuseless failed (' + e.message + ') - falling back to Ollama ' + MODEL);
    }
  }
  const body = {
    model: MODEL, stream: true, think: false,
    options: {
      temperature: opts.temperature == null ? 0.4 : opts.temperature,
      top_p: 0.92,
      num_ctx: opts.numCtx || 8192,
      num_predict: opts.numPredict || 2400
    },
    messages: messages
  };
  let out = await curlChat(JSON.stringify(body));
  let parsed = parseChatStream(out);
  if (!parsed.text && parsed.httpCode === '400') {
    delete body.think;
    out = await curlChat(JSON.stringify(body));
    parsed = parseChatStream(out);
  }
  if (parsed.httpCode && parsed.httpCode !== '200') throw new Error('Ollama HTTP ' + parsed.httpCode);
  if (!parsed.text) throw new Error('model returned no text');
  LAST_SERVED = 'Ollama ' + MODEL;
  return parsed;
}

// Local models occasionally emit JSON with a raw newline inside a string, a
// trailing comma, or a truncated final object. JSON.parse rejects the whole
// batch for one of those defects. Repair the text rather than discard every
// otherwise usable question: escape control characters inside strings, drop
// trailing commas, and close an unterminated string/object/array.
function repairJsonText(text) {
  const s = String(text || '');
  let out = '';
  let inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) { out += c; esc = false; continue; }
      if (c === '\\') { out += c; esc = true; continue; }
      if (c === '"') { out += c; inStr = false; continue; }
      if (c === '\n') { out += '\\n'; continue; }
      if (c === '\r') { out += '\\r'; continue; }
      if (c === '\t') { out += '\\t'; continue; }
      if (c < ' ') { out += ' '; continue; }
      out += c;
      continue;
    }
    if (c === '"') { inStr = true; out += c; continue; }
    out += c;
  }
  out = out.replace(/,\s*([}\]])/g, '$1');
  if (inStr) out += '"';
  // Close whatever nesting the model left open (truncated output).
  const stack = [];
  inStr = false; esc = false;
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '{' || c === '[') stack.push(c);
    else if (c === '}' || c === ']') stack.pop();
  }
  while (stack.length) {
    const open = stack.pop();
    out = out.replace(/,\s*$/, '');
    out += open === '{' ? '}' : ']';
  }
  return out;
}

function parseJsonLoose(text) {
  const s = String(text || '').trim();
  try { return JSON.parse(s); } catch (e) {}
  try { return JSON.parse(repairJsonText(s)); } catch (e) {}
  return null;
}

function extractArray(text) {
  const s = String(text || '');
  const a = s.indexOf('[');
  if (a === -1) throw new Error('no JSON array in model output');
  const b = s.lastIndexOf(']');
  const slice = b > a ? s.slice(a, b + 1) : s.slice(a);
  const parsed = parseJsonLoose(slice);
  if (Array.isArray(parsed)) return parsed;
  // A repaired truncated array may still contain usable complete objects.
  const items = extractLooseItems(slice);
  if (items.length) return items;
  throw new Error('no parseable JSON array in model output');
}

function extractLooseItems(text) {
  const s = String(text || ''), items = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; continue; }
    if (c === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start !== -1) {
        const obj = parseJsonLoose(s.slice(start, i + 1));
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) items.push(obj);
        start = -1;
      }
    }
  }
  // Salvage a final object the model never closed.
  if (depth > 0 && start !== -1) {
    const obj = parseJsonLoose(s.slice(start));
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) items.push(obj);
  }
  return items;
}

async function callArray(messages, opts, tag) {
  const first = await callLLM(messages, opts);
  try {
    const arr = extractArray(first.text);
    if (arr.length) return arr;
    // A reasoning model can obey the JSON instruction yet return []. Treat that
    // as a failed generation, not a valid empty batch: the caller would silently
    // produce a paper with zero model questions.
    log(tag + ': model returned an empty array - retrying. raw=' + String(first.text || '').slice(0, 500));
    const retryEmpty = await callLLM(messages.concat([
      { role: 'assistant', content: String(first.text).slice(0, 500) },
      { role: 'user', content: 'Your previous reply was an empty array. Return a NON-EMPTY JSON array of the requested NEW questions. Never return [].' }
    ]), { temperature: 0.3, numPredict: opts && opts.numPredict });
    const arr2 = extractArray(retryEmpty.text);
    if (arr2.length) return arr2;
    throw new Error('model returned an empty array twice');
  } catch (e) {
    const salvaged = extractLooseItems(first.text);
    if (salvaged.length) { log(tag + ': salvaged ' + salvaged.length + ' item(s)'); return salvaged; }
    const retry = await callLLM(messages.concat([
      { role: 'assistant', content: String(first.text).slice(0, 500) },
      { role: 'user', content: 'Return ONLY a valid JSON array. Start with [ and end with ]. No prose, no markdown.' }
    ]), { temperature: 0.3, numPredict: opts && opts.numPredict });
    try { return extractArray(retry.text); }
    catch (e2) {
      const s2 = extractLooseItems(retry.text);
      if (s2.length) return s2;
      throw e2;
    }
  }
}

const LEAK = [
  [/the question has been updated/i, 'repair note'],
  [/provide a valid question/i, 'repair note'],
  [/let'?s use\s*:/i, 'rewrite marker'],
  [/as an ai (?:language )?model/i, 'AI identity'],
  [/i (?:cannot|can'?t|can not) (?:provide|answer|solve)/i, 'refusal'],
  [/\bwait\s*[,!.…]/i, 'self-correction'],
  [/\blet'?s\s+(?:change|adjust|fix|try|assume|construct|revise)/i, 'rewrite marker'],
  [/\b(?:hmm|okay)\b[,.]/i, 'filler'],
  [/\bon second thought\b/i, 'self-correction'],
  [/\bnot in (?:the )?options\b/i, 'option fitting'],
  [/\bto match (?:the )?options?\b/i, 'option fitting']
];

function leak(text) {
  const s = String(text == null ? '' : text);
  for (const p of LEAK) if (p[0].test(s)) return p[1];
  return '';
}

function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

module.exports = { HOST: HOST, MODEL: MODEL, NVIDIA_MODEL: NVIDIA_MODEL, GROQ_MODEL: GROQ_MODEL, OPENROUTER_MODEL: OPENROUTER_MODEL, transportGuards: transportGuards, log: log, callLLM: callLLM, callArray: callArray, extractArray: extractArray, extractLooseItems: extractLooseItems, parseJsonLoose: parseJsonLoose, repairJsonText: repairJsonText, leak: leak, clean: clean, norm: norm, lastServed: function () { return LAST_SERVED; } };
