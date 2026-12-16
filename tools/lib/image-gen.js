'use strict';
// US-0299: image generation for agents, local first with an optional cloud fallback.
//
// Local: any OpenAI-compatible /v1/images/generations endpoint; the default is
// Osaurus (https://osaurus.ai) on 127.0.0.1:1337 running Qwen-Image 2.1.
// Cloud fallback: Google Gemini (generateContent) or OpenAI (images API).
// API keys are read from the environment only (GEMINI_API_KEY / OPENAI_API_KEY
// by default) and are never written to config files or logs.
//
// Config lives in plan-visualizer.config.json under "imageGeneration"; the
// IMAGE_* environment variables override it. Zero dependencies.

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = Object.freeze({
  local: {
    provider: 'osaurus',
    url: 'http://127.0.0.1:1337',
    fastModel: 'Qwen-Image-2.1-Turbo-mflux-8bit',
    bestModel: 'Qwen-Image-2.1-mflux-8bit',
  },
  fallback: { provider: 'none', model: null, apiKeyEnv: null, url: null },
  outputDir: 'generated-images',
  timeoutMs: 15 * 60 * 1000,
});

const LOCAL_PROVIDERS = ['osaurus', 'openai-compatible', 'none'];
const FALLBACK_PROVIDERS = ['gemini', 'openai', 'none'];
const DEFAULT_KEY_ENV = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY' };
const DEFAULT_CLOUD_URL = {
  gemini: 'https://generativelanguage.googleapis.com',
  openai: 'https://api.openai.com',
};

// Qwen-Image 2.1 needs multiples of 32 and at most ~1 megapixel.
const SIZES = Object.freeze({
  '1:1': [1024, 1024],
  '16:9': [1344, 768],
  '9:16': [768, 1344],
  '4:3': [1152, 864],
  '3:4': [864, 1152],
  '3:2': [1216, 800],
  '2:3': [800, 1216],
});

// About a quarter of the pixels, still multiples of 32: drafts and mock-up comparisons.
const THUMB_SIZES = Object.freeze({
  '1:1': [512, 512],
  '16:9': [672, 384],
  '9:16': [384, 672],
  '4:3': [576, 448],
  '3:4': [448, 576],
  '3:2': [576, 384],
  '2:3': [384, 576],
});

// The three sizes every GPT image model accepts.
const OPENAI_SIZES = Object.freeze({
  '1:1': '1024x1024',
  '16:9': '1536x1024',
  '4:3': '1536x1024',
  '3:2': '1536x1024',
  '9:16': '1024x1536',
  '3:4': '1024x1536',
  '2:3': '1024x1536',
});

const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp' };

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function stripSlash(url) {
  return String(url).replace(/\/+$/, '');
}

/** Merge defaults, the config file block and IMAGE_* env overrides into one validated config. */
function resolveConfig(fileCfg, env) {
  const f = isObject(fileCfg) ? fileCfg : {};
  const e = env || {};
  const fl = isObject(f.local) ? f.local : {};
  const ff = isObject(f.fallback) ? f.fallback : {};
  const local = {
    provider: e.IMAGE_LOCAL_PROVIDER || fl.provider || DEFAULT_CONFIG.local.provider,
    url: stripSlash(e.IMAGE_API_URL || fl.url || DEFAULT_CONFIG.local.url),
    fastModel: e.IMAGE_MODEL_FAST || fl.fastModel || DEFAULT_CONFIG.local.fastModel,
    bestModel: e.IMAGE_MODEL_BEST || fl.bestModel || fl.fastModel || DEFAULT_CONFIG.local.bestModel,
    apiKeyEnv: fl.apiKeyEnv || null,
  };
  if (!LOCAL_PROVIDERS.includes(local.provider)) {
    throw new Error(`imageGeneration.local.provider must be one of ${LOCAL_PROVIDERS.join(', ')}`);
  }
  const fbProvider = e.IMAGE_FALLBACK_PROVIDER || ff.provider || 'none';
  if (!FALLBACK_PROVIDERS.includes(fbProvider)) {
    throw new Error(`imageGeneration.fallback.provider must be one of ${FALLBACK_PROVIDERS.join(', ')}`);
  }
  const fallback = {
    provider: fbProvider,
    model: e.IMAGE_FALLBACK_MODEL || ff.model || null,
    apiKeyEnv: ff.apiKeyEnv || DEFAULT_KEY_ENV[fbProvider] || null,
    url: stripSlash(ff.url || DEFAULT_CLOUD_URL[fbProvider] || ''),
  };
  if (fallback.provider !== 'none' && !fallback.model) {
    throw new Error('imageGeneration.fallback.model is required when a fallback provider is set');
  }
  const timeoutMs = Number(e.IMAGE_TIMEOUT_MS || f.timeoutMs || DEFAULT_CONFIG.timeoutMs);
  return {
    local,
    fallback,
    outputDir: e.IMAGE_OUTPUT_DIR || f.outputDir || DEFAULT_CONFIG.outputDir,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_CONFIG.timeoutMs,
  };
}

/** Read the imageGeneration block from <root>/plan-visualizer.config.json (absent file or block → {}). */
function loadImageConfig(root) {
  const file = path.join(root, 'plan-visualizer.config.json');
  if (!fs.existsSync(file)) return {};
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  return isObject(json.imageGeneration) ? json.imageGeneration : {};
}

function slugify(text) {
  const slug = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'image';
}

/** Validate tool arguments and fill defaults. Throws a readable Error on bad input. */
function normalizeArgs(args) {
  const a = isObject(args) ? args : {};
  if (typeof a.prompt !== 'string' || !a.prompt.trim()) throw new Error('prompt is required');
  const aspect = a.aspect_ratio || '1:1';
  if (!SIZES[aspect]) throw new Error(`aspect_ratio must be one of ${Object.keys(SIZES).join(', ')}`);
  const quality = a.quality || 'fast';
  if (quality !== 'fast' && quality !== 'best') throw new Error('quality must be "fast" or "best"');
  const size = a.size || 'full';
  if (size !== 'full' && size !== 'thumbnail') throw new Error('size must be "full" or "thumbnail"');
  const provider = a.provider || 'auto';
  if (!['auto', 'local', 'cloud'].includes(provider)) throw new Error('provider must be "auto", "local" or "cloud"');
  return {
    prompt: a.prompt,
    aspect,
    quality,
    size,
    provider,
    seed: Number.isInteger(a.seed) ? a.seed : null,
    filename: typeof a.filename === 'string' && a.filename.trim() ? a.filename : null,
    outputDir: typeof a.output_dir === 'string' && a.output_dir.trim() ? a.output_dir : null,
  };
}

async function postJson(fetchImpl, url, body, headers, timeoutMs, label) {
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: globalThis.AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const e = new Error(`Could not reach ${label} (${err.message})`);
    e.unreachable = true;
    throw e;
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json && json.error && json.error.message) || `HTTP ${res.status}`;
    throw new Error(`${label} failed: ${msg}`);
  }
  return json;
}

async function callLocal(cfg, a, env, fetchImpl) {
  const model = a.quality === 'best' ? cfg.local.bestModel : cfg.local.fastModel;
  const [width, height] = (a.size === 'thumbnail' ? THUMB_SIZES : SIZES)[a.aspect];
  const body = { model, prompt: a.prompt, size: `${width}x${height}`, response_format: 'b64_json' };
  if (a.seed !== null) body.seed = a.seed;
  const key = cfg.local.apiKeyEnv ? env[cfg.local.apiKeyEnv] : '';
  const label = `the local image endpoint at ${cfg.local.url}`;
  let json;
  try {
    json = await postJson(
      fetchImpl,
      `${cfg.local.url}/v1/images/generations`,
      body,
      key ? { Authorization: `Bearer ${key}` } : {},
      cfg.timeoutMs,
      label,
    );
  } catch (err) {
    if (err.unreachable && cfg.local.provider === 'osaurus') err.message += '. Start Osaurus with: osaurus serve';
    else if (/not found/i.test(err.message)) err.message += `. Check that model "${model}" is installed`;
    throw err;
  }
  const item = json && Array.isArray(json.data) ? json.data[0] : null;
  if (!item || !item.b64_json) throw new Error(`${label} returned no image`);
  return {
    data: Buffer.from(item.b64_json, 'base64'),
    mime: 'image/png',
    model,
    width,
    height,
    seed: item.seed !== undefined ? item.seed : body.seed !== undefined ? body.seed : null,
  };
}

async function callGemini(cfg, a, key, fetchImpl) {
  const model = cfg.fallback.model;
  const body = {
    contents: [{ role: 'user', parts: [{ text: a.prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: a.aspect } },
  };
  const json = await postJson(
    fetchImpl,
    `${cfg.fallback.url}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    body,
    { 'x-goog-api-key': key },
    cfg.timeoutMs,
    'Gemini',
  );
  const parts = ((json && json.candidates && json.candidates[0] && json.candidates[0].content) || {}).parts || [];
  const img = parts.find((p) => p && p.inlineData && p.inlineData.data);
  if (!img) throw new Error('Gemini returned no image');
  return {
    data: Buffer.from(img.inlineData.data, 'base64'),
    mime: img.inlineData.mimeType || 'image/png',
    model,
    width: null,
    height: null,
    seed: null,
  };
}

async function callOpenAI(cfg, a, key, fetchImpl) {
  const model = cfg.fallback.model;
  const size = OPENAI_SIZES[a.aspect];
  const json = await postJson(
    fetchImpl,
    `${cfg.fallback.url}/v1/images/generations`,
    { model, prompt: a.prompt, size },
    { Authorization: `Bearer ${key}` },
    cfg.timeoutMs,
    'OpenAI',
  );
  const item = json && Array.isArray(json.data) ? json.data[0] : null;
  if (!item || !item.b64_json) throw new Error('OpenAI returned no image');
  const [width, height] = size.split('x').map(Number);
  return { data: Buffer.from(item.b64_json, 'base64'), mime: 'image/png', model, width, height, seed: null };
}

async function callCloud(cfg, a, env, fetchImpl) {
  const { provider, apiKeyEnv } = cfg.fallback;
  if (provider === 'none') throw new Error('no cloud fallback is configured');
  const key = env[apiKeyEnv];
  if (!key) throw new Error(`the ${provider} fallback needs the ${apiKeyEnv} environment variable`);
  return provider === 'gemini' ? callGemini(cfg, a, key, fetchImpl) : callOpenAI(cfg, a, key, fetchImpl);
}

function stampOf(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
}

/**
 * Generate one image and save it. provider "auto" tries local then the cloud
 * fallback; "local" and "cloud" use only that one. Returns what was saved.
 */
async function generateImage(args, deps) {
  const d = deps || {};
  const cfg = d.config;
  const env = d.env || {};
  const fetchImpl = d.fetchImpl || globalThis.fetch;
  const now = d.now || (() => new Date());
  const a = normalizeArgs(args);

  const localOn = cfg.local.provider !== 'none';
  const cloudOn = cfg.fallback.provider !== 'none';
  const started = Date.now();
  let result;
  let source;
  let fallbackReason = null;

  if (a.provider === 'cloud') {
    result = await callCloud(cfg, a, env, fetchImpl);
    source = cfg.fallback.provider;
  } else if (a.provider === 'local' || !cloudOn) {
    if (!localOn) throw new Error('no local image model is configured; set provider "cloud" or configure one');
    result = await callLocal(cfg, a, env, fetchImpl);
    source = 'local';
  } else if (!localOn) {
    result = await callCloud(cfg, a, env, fetchImpl);
    source = cfg.fallback.provider;
  } else {
    try {
      result = await callLocal(cfg, a, env, fetchImpl);
      source = 'local';
    } catch (err) {
      fallbackReason = err.message;
      try {
        result = await callCloud(cfg, a, env, fetchImpl);
      } catch (cloudErr) {
        throw new Error(`Local generation failed (${err.message}); cloud fallback also failed (${cloudErr.message})`, {
          cause: cloudErr,
        });
      }
      source = cfg.fallback.provider;
    }
  }

  const ext = MIME_EXT[String(result.mime).toLowerCase()] || 'png';
  const dir = path.resolve(d.root || process.cwd(), a.outputDir || cfg.outputDir);
  fs.mkdirSync(dir, { recursive: true });
  const base = a.filename
    ? slugify(a.filename.replace(/\.(png|jpe?g|webp)$/i, ''))
    : `${slugify(a.prompt)}-${stampOf(now())}`;
  const file = path.join(dir, `${base}.${ext}`);
  fs.writeFileSync(file, result.data);

  return {
    path: file,
    provider: source,
    model: result.model,
    width: result.width,
    height: result.height,
    seconds: Math.round((Date.now() - started) / 1000),
    seed: result.seed,
    billed: source !== 'local',
    fallback_reason: fallbackReason,
  };
}

function toolDefinition(cfg) {
  const fb =
    cfg.fallback.provider === 'none' ? 'none' : `${cfg.fallback.provider} ${cfg.fallback.model} (billed API usage)`;
  const local =
    cfg.local.provider === 'none'
      ? 'no local model'
      : `${cfg.local.provider} at ${cfg.local.url} (${cfg.local.fastModel})`;
  return {
    name: 'generate_image',
    description:
      `Generate an image and save it to a file. Local: ${local}. Cloud fallback: ${fb}. ` +
      'Put any text that must appear in quotes. Returns the saved path, the model and whether it was billed.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['prompt'],
      properties: {
        prompt: { type: 'string', description: 'What to draw. Quote every piece of text that must appear.' },
        aspect_ratio: { type: 'string', enum: Object.keys(SIZES), default: '1:1' },
        quality: {
          type: 'string',
          enum: ['fast', 'best'],
          default: 'fast',
          description: `Local model: fast = ${cfg.local.fastModel}, best = ${cfg.local.bestModel} (slower).`,
        },
        size: {
          type: 'string',
          enum: ['full', 'thumbnail'],
          default: 'full',
          description: 'thumbnail is about a quarter of the pixels, for drafts and comparisons (local only).',
        },
        provider: {
          type: 'string',
          enum: ['auto', 'local', 'cloud'],
          default: 'auto',
          description: 'auto = local, then the cloud fallback if local fails. cloud = the fallback model only.',
        },
        seed: { type: 'integer', description: 'Optional seed for repeatable local results.' },
        filename: { type: 'string', description: 'Optional file name without folder; the extension is added.' },
        output_dir: {
          type: 'string',
          description: `Folder to save into, relative to the project. Default: ${cfg.outputDir}`,
        },
      },
    },
  };
}

/**
 * Handle one MCP JSON-RPC message. Returns the reply object, or null for
 * notifications. ctx: { config, env, fetchImpl, now, root }.
 */
async function handleRpc(msg, ctx) {
  if (!isObject(msg) || msg.id === undefined || msg.id === null) return null;
  const { id, method, params } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') {
    return ok({
      protocolVersion: (params && params.protocolVersion) || '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'plan-visualizer-image', version: '1.0.0' },
    });
  }
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: [toolDefinition(ctx.config)] });
  if (method === 'tools/call') {
    if (!params || params.name !== 'generate_image') {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params && params.name}` } };
    }
    try {
      const out = await generateImage(params.arguments || {}, ctx);
      return ok({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
    } catch (err) {
      return ok({ isError: true, content: [{ type: 'text', text: err.message }] });
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

module.exports = {
  DEFAULT_CONFIG,
  SIZES,
  THUMB_SIZES,
  OPENAI_SIZES,
  resolveConfig,
  loadImageConfig,
  slugify,
  normalizeArgs,
  generateImage,
  toolDefinition,
  handleRpc,
};
