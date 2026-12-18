'use strict';
// US-0299: install-time setup for agent image generation.
//
// Walks the user through: a local model (Osaurus + the newest Qwen-Image Turbo,
// another OpenAI-compatible endpoint, or none), an optional cloud fallback
// (Gemini or OpenAI), then writes the imageGeneration block, the project
// .mcp.json entry and the project skill. Every install or download is
// confirmed first. All side effects go through the injected `io` object so the
// flow is unit-testable.

const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const MCP_SERVER_NAME = 'plan-visualizer-image';
const MCP_TOOL = `mcp__${MCP_SERVER_NAME}__generate_image`;
const SKILL_NAME = 'pv-image-generation';
const SKILL_REL = path.join('.claude', 'skills', SKILL_NAME, 'SKILL.md');
const TEMPLATE_REL = path.join('tools', 'templates', 'image-generation-skill.md');
const DEFAULT_TURBO = 'OsaurusAI/Qwen-Image-2.1-Turbo-mflux-8bit';
const HF = 'https://huggingface.co';

const CLOUD_CHOICES = [
  { label: 'Gemini 3 Pro Image (best for dense text and dashboards)', provider: 'gemini', model: 'gemini-3-pro-image' },
  { label: 'Gemini 3.1 Flash Image (cheaper, faster)', provider: 'gemini', model: 'gemini-3.1-flash-image' },
  { label: 'OpenAI GPT image', provider: 'openai', model: 'gpt-image-2' },
  { label: 'None (local only)', provider: 'none', model: null },
];
const KEY_ENV = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY' };

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Pick the newest Qwen-Image Turbo build at the given bit depth from a Hugging Face model list. */
function pickNewestTurbo(models, bits) {
  const want = String(bits || 8);
  let best = null;
  for (const m of Array.isArray(models) ? models : []) {
    const id = m && m.id;
    const match = typeof id === 'string' && /\/Qwen-Image-(\d+(?:\.\d+)*)-Turbo-mflux-(\d+)bit$/.exec(id);
    if (!match || match[2] !== want) continue;
    const cand = { id, version: match[1], created: String(m.createdAt || '') };
    if (
      !best ||
      compareVersions(cand.version, best.version) > 0 ||
      (compareVersions(cand.version, best.version) === 0 && cand.created > best.created)
    ) {
      best = cand;
    }
  }
  return best ? best.id : null;
}

/** The standard (non-Turbo) repo that matches a Turbo repo. */
function standardFor(turboRepo) {
  return turboRepo.replace('-Turbo-', '-');
}

function modelName(repo) {
  return repo.split('/').pop();
}

async function fetchJson(fetchImpl, url, headers) {
  const res = await fetchImpl(url, { headers: headers || {}, signal: globalThis.AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url.split('?')[0]}`);
  return res.json();
}

async function findNewestTurbo(fetchImpl) {
  try {
    const list = await fetchJson(
      fetchImpl,
      `${HF}/api/models?author=OsaurusAI&search=Qwen-Image&sort=createdAt&direction=-1&limit=50`,
    );
    return pickNewestTurbo(list, 8) || DEFAULT_TURBO;
  } catch {
    return DEFAULT_TURBO;
  }
}

/** Every file in a Hugging Face repo, with sizes (the tree API, recursive). */
async function listRepoFiles(fetchImpl, repo) {
  const tree = await fetchJson(fetchImpl, `${HF}/api/models/${repo}/tree/main?recursive=true`);
  return tree
    .filter((e) => e && e.type === 'file' && typeof e.path === 'string')
    .map((e) => ({ path: e.path, size: Number((e.lfs && e.lfs.size) || e.size || 0) }));
}

function safeJoin(dir, rel) {
  const full = path.resolve(dir, rel);
  if (full !== dir && !full.startsWith(dir + path.sep)) throw new Error(`unsafe path in repo listing: ${rel}`);
  return full;
}

/**
 * Download every file of a repo into destDir and check each size. Files already
 * present at the right size are skipped, so an interrupted download can resume.
 * (osaurus pull can skip small index files; fetching the full tree avoids that.)
 */
async function downloadRepo(fetchImpl, repo, destDir, files, log) {
  const dest = path.resolve(destDir);
  fs.mkdirSync(dest, { recursive: true });
  // model_index.json is the "installed" marker (isModelInstalled), so it goes
  // last: an interrupted download then still looks incomplete and resumes.
  const ordered = [
    ...files.filter((f) => path.basename(f.path) !== 'model_index.json'),
    ...files.filter((f) => path.basename(f.path) === 'model_index.json'),
  ];
  let done = 0;
  for (const f of ordered) {
    const target = safeJoin(dest, f.path);
    done++;
    if (fs.existsSync(target) && fs.statSync(target).size === f.size) continue;
    log(`  [${done}/${files.length}] ${f.path} (${formatBytes(f.size)})`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const res = await fetchImpl(`${HF}/${repo}/resolve/main/${f.path.split('/').map(encodeURIComponent).join('/')}`);
    if (!res.ok || !res.body) throw new Error(`download failed for ${f.path}: HTTP ${res.status}`);
    const tmp = `${target}.part`;
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
    const got = fs.statSync(tmp).size;
    if (f.size && got !== f.size) {
      fs.rmSync(tmp, { force: true });
      throw new Error(`size mismatch for ${f.path}: expected ${f.size} bytes, got ${got}`);
    }
    fs.renameSync(tmp, target);
  }
}

function isModelInstalled(dir) {
  return fs.existsSync(path.join(dir, 'model_index.json'));
}

function formatBytes(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  return `${Math.max(0, Math.round(n / 1e3))} KB`;
}

/** Free bytes from `df -k <dir>` output (the "Available" column of the last line). */
function parseDfAvailable(output) {
  const lines = String(output || '')
    .trim()
    .split('\n');
  const cols = lines[lines.length - 1].trim().split(/\s+/);
  const kb = Number(cols[3]);
  return Number.isFinite(kb) ? kb * 1024 : null;
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

/** Set imageGeneration in plan-visualizer.config.json, keeping every other key. */
function writeImageConfig(root, block) {
  const file = path.join(root, 'plan-visualizer.config.json');
  const cfg = readJson(file, {});
  cfg.imageGeneration = block;
  writeJson(file, cfg);
}

// Claude Code may start project MCP servers from a subfolder, where a relative
// "tools/image-mcp-server.js" would not resolve; this walks up to find it.
const LAUNCHER =
  "const p=require('path'),f=require('fs');let d=process.cwd();" +
  "while(!f.existsSync(p.join(d,'tools','image-mcp-server.js'))){const u=p.dirname(d);" +
  "if(u===d){throw new Error('tools/image-mcp-server.js not found above '+process.cwd())}d=u}" +
  "require(p.join(d,'tools','image-mcp-server.js'))";

/** The .mcp.json entry. Keys are passed by env expansion, never as values. */
function mcpEntry(block) {
  const entry = { command: 'node', args: ['-e', LAUNCHER] };
  const keyEnv = block.fallback && block.fallback.apiKeyEnv;
  if (keyEnv) entry.env = { [keyEnv]: `\${${keyEnv}:-}` };
  return entry;
}

/** Add or replace our server in .mcp.json without touching other servers. Returns true if it changed. */
function mergeMcpJson(root, entry) {
  const file = path.join(root, '.mcp.json');
  const json = readJson(file, {});
  json.mcpServers = json.mcpServers && typeof json.mcpServers === 'object' ? json.mcpServers : {};
  const before = JSON.stringify(json.mcpServers[MCP_SERVER_NAME] || null);
  json.mcpServers[MCP_SERVER_NAME] = entry;
  if (before === JSON.stringify(entry)) return false;
  writeJson(file, json);
  return true;
}

/** Pre-approve our tool in .claude/settings.json (idempotent). */
function allowTool(root) {
  const file = path.join(root, '.claude', 'settings.json');
  const settings = readJson(file, {});
  settings.permissions = settings.permissions || {};
  settings.permissions.allow = settings.permissions.allow || [];
  if (settings.permissions.allow.includes(MCP_TOOL)) return false;
  settings.permissions.allow.push(MCP_TOOL);
  writeJson(file, settings);
  return true;
}

function describeLocal(block) {
  const l = block.local;
  if (l.provider === 'none') return 'none (cloud only)';
  const where = l.provider === 'osaurus' ? `Osaurus at ${l.url}` : `the OpenAI-compatible endpoint at ${l.url}`;
  return `${where}; fast = \`${l.fastModel}\`, best = \`${l.bestModel}\``;
}

function describeFallback(block) {
  const f = block.fallback;
  if (f.provider === 'none') return 'none';
  return `${f.provider === 'gemini' ? 'Google Gemini' : 'OpenAI'} \`${f.model}\` (key from \`${f.apiKeyEnv}\`; billed)`;
}

/** Fill the skill template's {{PLACEHOLDERS}} from the config block. */
function renderSkill(template, block) {
  const vars = {
    SKILL_NAME,
    TOOL: MCP_TOOL,
    LOCAL: describeLocal(block),
    FALLBACK: describeFallback(block),
    FAST_MODEL: block.local.provider === 'none' ? 'the cloud fallback' : block.local.fastModel,
    BEST_MODEL: block.local.provider === 'none' ? 'the cloud fallback' : block.local.bestModel,
    HAS_FALLBACK: block.fallback.provider === 'none' ? 'no' : 'yes',
    HAS_LOCAL: block.local.provider === 'none' ? 'no' : 'yes',
    OUTPUT_DIR: block.outputDir,
  };
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Write config, .mcp.json, permission and skill for a finished choice. */
function applyBlock(root, repoRoot, block, log) {
  writeImageConfig(root, block);
  log('[image] Saved imageGeneration in plan-visualizer.config.json');
  if (mergeMcpJson(root, mcpEntry(block))) log(`[image] Registered the ${MCP_SERVER_NAME} MCP server in .mcp.json`);
  if (allowTool(root)) log(`[image] Pre-approved ${MCP_TOOL} in .claude/settings.json`);
  const template = fs.readFileSync(path.join(repoRoot, TEMPLATE_REL), 'utf8');
  const skillFile = path.join(root, SKILL_REL);
  fs.mkdirSync(path.dirname(skillFile), { recursive: true });
  fs.writeFileSync(skillFile, renderSkill(template, block), 'utf8');
  log(`[image] Wrote the ${SKILL_NAME} skill to ${SKILL_REL}`);
}

/**
 * Non-interactive refresh for update.sh: if the project already has an
 * imageGeneration block, re-render the skill and re-merge .mcp.json.
 */
function refresh(root, repoRoot, log) {
  const cfg = readJson(path.join(root, 'plan-visualizer.config.json'), {});
  if (!cfg.imageGeneration || typeof cfg.imageGeneration !== 'object') return false;
  const { resolveConfig } = require('./image-gen');
  const r = resolveConfig(cfg.imageGeneration, {});
  const block = {
    local: { provider: r.local.provider, url: r.local.url, fastModel: r.local.fastModel, bestModel: r.local.bestModel },
    fallback: { provider: r.fallback.provider, model: r.fallback.model, apiKeyEnv: r.fallback.apiKeyEnv },
    outputDir: r.outputDir,
  };
  if (cfg.imageGeneration.local && cfg.imageGeneration.local.apiKeyEnv) {
    block.local.apiKeyEnv = cfg.imageGeneration.local.apiKeyEnv;
  }
  if (mergeMcpJson(root, mcpEntry(block))) log('[image] Updated the image MCP server entry in .mcp.json');
  const template = fs.readFileSync(path.join(repoRoot, TEMPLATE_REL), 'utf8');
  const skillFile = path.join(root, SKILL_REL);
  fs.mkdirSync(path.dirname(skillFile), { recursive: true });
  fs.writeFileSync(skillFile, renderSkill(template, block), 'utf8');
  log(`[image] Refreshed ${SKILL_REL}`);
  return true;
}

async function choose(io, question, options, defIndex) {
  io.log(question);
  options.forEach((o, i) => io.log(`  ${i + 1}) ${o}`));
  for (let tries = 0; tries < 3; tries++) {
    const raw = String(await io.ask(`Choose 1-${options.length} [${defIndex + 1}]: `)).trim();
    if (raw === '') return defIndex;
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1 && n <= options.length) return n - 1;
    io.log(`  Please enter a number from 1 to ${options.length}.`);
  }
  return defIndex;
}

async function confirm(io, question, def) {
  const raw = String(await io.ask(`${question} (${def ? 'Y/n' : 'y/N'}) `))
    .trim()
    .toLowerCase();
  if (raw === '') return def;
  return raw === 'y' || raw === 'yes';
}

async function askText(io, question, def) {
  const raw = String(await io.ask(`${question}${def ? ` [${def}]` : ''}: `)).trim();
  return raw || def || '';
}

async function setupOsaurus(io) {
  const hasApp = io.exists('/Applications/osaurus.app') || io.exec('which', ['osaurus']).ok;
  if (!hasApp) {
    io.log('[image] Osaurus is not installed.');
    if (io.exec('which', ['brew']).ok) {
      if (await confirm(io, '[image] Install Osaurus now with "brew install --cask osaurus"?', true)) {
        const r = io.exec('brew', ['install', '--cask', 'osaurus'], { inherit: true });
        if (!r.ok) io.log('[image] brew install failed. Install it from https://osaurus.ai and re-run the installer.');
      } else {
        io.log('[image] Skipped. Install it later from https://osaurus.ai or with: brew install --cask osaurus');
      }
    } else {
      io.log('[image] Install it from https://osaurus.ai (Homebrew was not found).');
    }
  } else {
    io.log('[image] Osaurus is installed ✓');
  }

  const turbo = await findNewestTurbo(io.fetchImpl);
  const standard = standardFor(turbo);
  const imageDir = path.join(io.homedir, 'MLXModels', 'image');
  const fast = modelName(turbo);
  let best = fast;

  for (const [repo, label, def] of [
    [turbo, 'fast default (Turbo)', true],
    [standard, 'higher quality, about 4x slower (optional)', false],
  ]) {
    const dir = path.join(imageDir, modelName(repo));
    if (isModelInstalled(dir)) {
      io.log(`[image] ${modelName(repo)} is already downloaded ✓`);
      if (repo === standard) best = modelName(repo);
      continue;
    }
    let files;
    try {
      files = await listRepoFiles(io.fetchImpl, repo);
    } catch (err) {
      io.log(`[image] Could not list ${repo} on Hugging Face (${err.message}). Download it later in Osaurus.`);
      continue;
    }
    const total = files.reduce((s, f) => s + f.size, 0);
    io.log('');
    io.log(`[image] ${repo}: ${label}, ${formatBytes(total)}.`);
    io.log('[image] Licence: Qwen Research License (research and non-commercial use). Use the cloud fallback for');
    io.log('[image] commercial or client work. https://huggingface.co/' + repo);
    const free = parseDfAvailable(io.exec('df', ['-k', io.homedir]).stdout);
    if (free !== null) io.log(`[image] Free disk space: ${formatBytes(free)}.`);
    if (free !== null && free < total + 5e9) {
      io.log('[image] Not enough free space (need the model plus 5 GB headroom). Skipping this download.');
      continue;
    }
    if (!(await confirm(io, `[image] Download ${modelName(repo)} into ${dir}?`, def))) continue;
    try {
      await downloadRepo(io.fetchImpl, repo, dir, files, io.log);
      io.log(`[image] Downloaded ${modelName(repo)} ✓`);
      if (repo === standard) best = modelName(repo);
    } catch (err) {
      io.log(`[image] Download failed: ${err.message}. Re-run the installer to resume.`);
    }
  }
  return { provider: 'osaurus', url: 'http://127.0.0.1:1337', fastModel: fast, bestModel: best };
}

async function listCloudModels(io, provider, key) {
  try {
    if (provider === 'gemini') {
      const j = await fetchJson(io.fetchImpl, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        'x-goog-api-key': key,
      });
      return (j.models || []).map((m) => String(m.name || '').replace(/^models\//, '')).filter((n) => /image/.test(n));
    }
    const j = await fetchJson(io.fetchImpl, 'https://api.openai.com/v1/models', { Authorization: `Bearer ${key}` });
    return (j.data || []).map((m) => String(m.id || '')).filter((n) => /^gpt-image/.test(n));
  } catch {
    return [];
  }
}

async function setupFallback(io) {
  const i = await choose(
    io,
    '[image] Cloud fallback, used when local fails or a sharper text-heavy image is needed (billed API usage):',
    CLOUD_CHOICES.map((c) => c.label),
    0,
  );
  const c = CLOUD_CHOICES[i];
  if (c.provider === 'none') return { provider: 'none', model: null, apiKeyEnv: null };
  const apiKeyEnv = KEY_ENV[c.provider];
  let model = c.model;
  const key = io.env[apiKeyEnv];
  if (key) {
    const models = await listCloudModels(io, c.provider, key);
    if (models.length) io.log(`[image] Image models on your ${apiKeyEnv}: ${models.join(', ')}`);
  } else {
    io.log(`[image] ${apiKeyEnv} is not set. Set it in your shell profile; it is never written to project files.`);
  }
  model = await askText(io, '[image] Model id', model);
  return { provider: c.provider, model, apiKeyEnv };
}

/**
 * Interactive setup. io: { ask, log, exec(file, args, opts) → {ok, stdout}, exists,
 * fetchImpl, platform, arch, homedir, env }. Returns the saved block or null.
 */
async function runSetup(io, root, repoRoot) {
  const appleSilicon = io.platform === 'darwin' && io.arch === 'arm64';
  const options = [];
  if (appleSilicon) options.push(['osaurus', 'Local: Osaurus + Qwen-Image Turbo (free, private; Apple Silicon)']);
  options.push(['openai-compatible', 'Local: another OpenAI-compatible image endpoint']);
  options.push(['none', 'No local model (cloud only)']);
  options.push(['skip', 'Skip image generation setup']);

  io.log('');
  io.log('[image] Agent image generation setup');
  const pick =
    options[
      await choose(
        io,
        '[image] Which image generator should agents use first?',
        options.map((o) => o[1]),
        0,
      )
    ][0];
  if (pick === 'skip') {
    io.log('[image] Skipped. Re-run the installer, or node tools/setup-image-gen.js, to set it up later.');
    return null;
  }

  let local;
  if (pick === 'osaurus') {
    local = await setupOsaurus(io);
  } else if (pick === 'openai-compatible') {
    const url = await askText(io, '[image] Endpoint base URL', 'http://127.0.0.1:8000');
    const fastModel = await askText(io, '[image] Fast model id', '');
    const bestModel = await askText(io, '[image] Higher-quality model id', fastModel);
    const keyEnv = await askText(io, '[image] Env var holding its API key (blank for none)', '');
    local = { provider: 'openai-compatible', url, fastModel, bestModel };
    if (keyEnv) local.apiKeyEnv = keyEnv;
    if (!fastModel) {
      io.log('[image] A model id is required for a custom endpoint. Skipping image setup.');
      return null;
    }
  } else {
    local = { provider: 'none', url: 'http://127.0.0.1:1337', fastModel: null, bestModel: null };
  }

  const fallback = await setupFallback(io);
  if (local.provider === 'none' && fallback.provider === 'none') {
    io.log('[image] Neither a local model nor a cloud fallback was chosen. Nothing to set up.');
    return null;
  }
  const block = { local, fallback, outputDir: 'generated-images' };
  applyBlock(root, repoRoot, block, io.log);
  if (local.provider === 'osaurus') io.log('[image] Start the local server before generating: osaurus serve');
  io.log('[image] Restart Claude Code in this project and approve the plan-visualizer-image server when asked.');
  return block;
}

module.exports = {
  MCP_SERVER_NAME,
  LAUNCHER,
  MCP_TOOL,
  SKILL_NAME,
  SKILL_REL,
  DEFAULT_TURBO,
  CLOUD_CHOICES,
  compareVersions,
  pickNewestTurbo,
  standardFor,
  findNewestTurbo,
  listRepoFiles,
  downloadRepo,
  isModelInstalled,
  formatBytes,
  parseDfAvailable,
  writeImageConfig,
  mcpEntry,
  mergeMcpJson,
  allowTool,
  renderSkill,
  applyBlock,
  refresh,
  runSetup,
};
