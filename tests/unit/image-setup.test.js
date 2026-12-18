'use strict';
// US-0299: tools/lib/image-setup.js: model discovery, download, project wiring, interactive flow.

const fs = require('fs');
const os = require('os');
const path = require('path');
const s = require('../../tools/lib/image-setup');

const REPO_ROOT = path.resolve(__dirname, '../..');
const FIXTURE_KEY = 'test-fixture-value';
const TURBO = 'OsaurusAI/Qwen-Image-2.1-Turbo-mflux-8bit';

let tmp;
let root;
let home;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-image-setup-'));
  root = path.join(tmp, 'proj');
  home = path.join(tmp, 'home');
  fs.mkdirSync(root);
  fs.mkdirSync(home);
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const jsonRes = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });

const HF_LIST = [
  { id: 'OsaurusAI/Qwen-Image-2.1-Turbo-mflux-4bit', createdAt: '2026-10-09' },
  { id: TURBO, createdAt: '2026-10-09' },
  { id: 'OsaurusAI/Qwen-Image-2.1-mflux-8bit', createdAt: '2026-10-02' },
];
const FILES = { 'model_index.json': '{"a":1}', 'transformer/0.safetensors': 'weights!' };
const tree = () => Object.entries(FILES).map(([p, c]) => ({ type: 'file', path: p, size: Buffer.byteLength(c) }));

/** Fake fetch for Hugging Face plus the cloud model-list APIs. */
function hfFetch(extra) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    if (extra) {
      const r = extra(url);
      if (r) return r;
    }
    if (url.includes('/api/models?')) return jsonRes(HF_LIST);
    if (url.includes('/tree/main')) return jsonRes([...tree(), { type: 'directory', path: 'transformer' }]);
    const m = /\/resolve\/main\/(.+)$/.exec(url);
    if (m) return new globalThis.Response(FILES[decodeURIComponent(m[1])]);
    throw new Error(`unexpected ${url}`);
  };
  impl.calls = calls;
  return impl;
}

/** An io object whose ask() answers from a queue. */
function fakeIo(answers, overrides) {
  const queue = [...answers];
  const logs = [];
  const execs = [];
  const io = {
    ask: async () => (queue.length ? queue.shift() : ''),
    log: (l) => logs.push(l),
    exec: (file, args) => {
      const cmd = [file, ...(args || [])].join(' ');
      execs.push(cmd);
      if (cmd.startsWith('df')) return { ok: true, stdout: 'Filesystem 1K Used Avail\n/dev/x 1 1 900000000 1% /' };
      return { ok: true, stdout: '' };
    },
    exists: () => true,
    fetchImpl: hfFetch(),
    platform: 'darwin',
    arch: 'arm64',
    homedir: home,
    env: {},
    ...overrides,
  };
  io.logs = logs;
  io.execs = execs;
  io.queue = queue;
  return io;
}

const markInstalled = (name) => {
  const d = path.join(home, 'MLXModels', 'image', name);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'model_index.json'), '{}');
};

describe('model discovery helpers', () => {
  test('test_imageSetup_pickNewestTurbo_prefersHigherVersionThenNewer', () => {
    const list = [
      { id: 'OsaurusAI/Qwen-Image-2.9-Turbo-mflux-8bit', createdAt: '2027-01-01' },
      { id: 'OsaurusAI/Qwen-Image-2.10-Turbo-mflux-8bit', createdAt: '2026-01-01' },
      { id: 'OsaurusAI/Qwen-Image-3-Turbo-mflux-4bit', createdAt: '2027-02-01' },
      { id: 'x/Qwen-Image-2.10-Turbo-mflux-8bit', createdAt: '2026-02-01' },
      { id: 42 },
    ];
    expect(s.pickNewestTurbo(list, 8)).toBe('x/Qwen-Image-2.10-Turbo-mflux-8bit');
    expect(s.pickNewestTurbo(list, 4)).toBe('OsaurusAI/Qwen-Image-3-Turbo-mflux-4bit');
    expect(s.pickNewestTurbo(null, 8)).toBeNull();
    expect(s.pickNewestTurbo(HF_LIST)).toBe(TURBO);
  });

  test('test_imageSetup_smallHelpers', () => {
    expect(s.compareVersions('2.1', '2.1.0')).toBe(0);
    expect(s.standardFor(TURBO)).toBe('OsaurusAI/Qwen-Image-2.1-mflux-8bit');
    expect(s.formatBytes(18.5e9)).toBe('18.5 GB');
    expect(s.formatBytes(2.5e6)).toBe('2.5 MB');
    expect(s.formatBytes(2000)).toBe('2 KB');
    expect(s.parseDfAvailable('Filesystem 1K Used Avail\n/dev/x 10 5 2048 1% /')).toBe(2048 * 1024);
    expect(s.parseDfAvailable('')).toBeNull();
  });

  test('test_imageSetup_findNewestTurbo_failure_returnsDefault', async () => {
    expect(await s.findNewestTurbo(hfFetch())).toBe(TURBO);
    expect(await s.findNewestTurbo(async () => jsonRes({}, 500))).toBe(s.DEFAULT_TURBO);
  });

  test('test_imageSetup_listRepoFiles_usesLfsSize', async () => {
    const f = async () =>
      jsonRes([
        { type: 'file', path: 'a', size: 1, lfs: { size: 99 } },
        { type: 'directory', path: 'd' },
      ]);
    expect(await s.listRepoFiles(f, TURBO)).toEqual([{ path: 'a', size: 99 }]);
  });
});

describe('downloadRepo', () => {
  test('test_imageSetup_downloadRepo_fetchesEveryFile_skipsComplete', async () => {
    const dest = path.join(tmp, 'm');
    const f = hfFetch();
    const logs = [];
    await s.downloadRepo(f, TURBO, dest, tree(), (l) => logs.push(l));
    expect(fs.readFileSync(path.join(dest, 'transformer/0.safetensors'), 'utf8')).toBe('weights!');
    expect(fs.existsSync(path.join(dest, 'model_index.json'))).toBe(true);
    const before = f.calls.length;
    await s.downloadRepo(f, TURBO, dest, tree(), () => {});
    expect(f.calls.length).toBe(before);
  });

  test('test_imageSetup_downloadRepo_interrupted_staysIncomplete_thenResumes', async () => {
    const dest = path.join(tmp, 'm');
    let fail = true;
    const flaky = hfFetch((url) =>
      fail && url.includes('transformer') ? { ok: false, status: 502, body: null } : null,
    );
    // model_index.json is listed first but must be fetched last
    await expect(s.downloadRepo(flaky, TURBO, dest, tree(), () => {})).rejects.toThrow(/HTTP 502/);
    expect(s.isModelInstalled(dest)).toBe(false);
    fail = false;
    await s.downloadRepo(flaky, TURBO, dest, tree(), () => {});
    expect(s.isModelInstalled(dest)).toBe(true);
    expect(fs.readFileSync(path.join(dest, 'transformer/0.safetensors'), 'utf8')).toBe('weights!');
  });

  test('test_imageSetup_downloadRepo_sizeMismatch_removesPartAndThrows', async () => {
    const dest = path.join(tmp, 'm');
    await expect(
      s.downloadRepo(hfFetch(), TURBO, dest, [{ path: 'model_index.json', size: 999 }], () => {}),
    ).rejects.toThrow(/size mismatch/);
    expect(fs.existsSync(path.join(dest, 'model_index.json.part'))).toBe(false);
  });

  test('test_imageSetup_downloadRepo_unsafePathOrHttpError_throws', async () => {
    const dest = path.join(tmp, 'm');
    await expect(s.downloadRepo(hfFetch(), TURBO, dest, [{ path: '../evil', size: 1 }], () => {})).rejects.toThrow(
      /unsafe path/,
    );
    const bad = async () => ({ ok: false, status: 404, body: null });
    await expect(s.downloadRepo(bad, TURBO, dest, [{ path: 'x', size: 1 }], () => {})).rejects.toThrow(/HTTP 404/);
  });
});

describe('project wiring', () => {
  const block = {
    local: { provider: 'osaurus', url: 'http://127.0.0.1:1337', fastModel: 'F', bestModel: 'B' },
    fallback: { provider: 'gemini', model: 'gemini-3-pro-image', apiKeyEnv: 'GEMINI_API_KEY' },
    outputDir: 'generated-images',
  };

  test('test_imageSetup_mcpEntry_passesKeyByExpansionOnly', () => {
    expect(s.mcpEntry(block)).toEqual({
      command: 'node',
      args: ['-e', s.LAUNCHER],
      env: { GEMINI_API_KEY: '${GEMINI_API_KEY:-}' },
    });
    expect(s.mcpEntry({ ...block, fallback: { provider: 'none' } }).env).toBeUndefined();
  });

  test('test_imageSetup_launcher_findsServerFromSubfolder', () => {
    const { execFileSync } = require('child_process');
    fs.mkdirSync(path.join(root, 'tools'));
    fs.writeFileSync(path.join(root, 'tools', 'image-mcp-server.js'), "process.stdout.write('found')");
    fs.mkdirSync(path.join(root, 'docs', 'deep'), { recursive: true });
    const out = execFileSync('node', ['-e', s.LAUNCHER], { cwd: path.join(root, 'docs', 'deep'), encoding: 'utf8' });
    expect(out).toBe('found');
    expect(() => execFileSync('node', ['-e', s.LAUNCHER], { cwd: home, stdio: 'pipe' })).toThrow(/not found above/);
  });

  test('test_imageSetup_mergeMcpJson_keepsOtherServers_idempotent', () => {
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
    expect(s.mergeMcpJson(root, s.mcpEntry(block))).toBe(true);
    expect(s.mergeMcpJson(root, s.mcpEntry(block))).toBe(false);
    const j = readJson(path.join(root, '.mcp.json'));
    expect(Object.keys(j.mcpServers)).toEqual(['other', 'plan-visualizer-image']);
  });

  test('test_imageSetup_allowTool_andConfig_preserveExisting', () => {
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), '{"permissions":{"allow":["Bash(ls)"]}}');
    expect(s.allowTool(root)).toBe(true);
    expect(s.allowTool(root)).toBe(false);
    expect(readJson(path.join(root, '.claude', 'settings.json')).permissions.allow).toEqual(['Bash(ls)', s.MCP_TOOL]);
    fs.writeFileSync(path.join(root, 'plan-visualizer.config.json'), '{"project":{"name":"x"}}');
    s.writeImageConfig(root, block);
    expect(readJson(path.join(root, 'plan-visualizer.config.json'))).toEqual({
      project: { name: 'x' },
      imageGeneration: block,
    });
  });

  test('test_imageSetup_renderSkill_fillsEveryPlaceholder', () => {
    const tpl = fs.readFileSync(path.join(REPO_ROOT, 'tools/templates/image-generation-skill.md'), 'utf8');
    const out = s.renderSkill(tpl, block);
    expect(out).not.toMatch(/\{\{[A-Z_]+\}\}/);
    expect(out).toMatch(/^---\nname: pv-image-generation\n/);
    expect(out).toContain('Google Gemini `gemini-3-pro-image`');
    expect(out).toContain('fast = `F`, best = `B`');
    const cloudOnly = s.renderSkill('{{LOCAL}} {{FALLBACK}} {{FAST_MODEL}} {{UNKNOWN}}', {
      ...block,
      local: { provider: 'none' },
      fallback: { provider: 'none' },
    });
    expect(cloudOnly).toBe('none (cloud only) none the cloud fallback {{UNKNOWN}}');
    const custom = s.renderSkill('{{LOCAL}} {{FALLBACK}}', {
      ...block,
      local: { provider: 'openai-compatible', url: 'http://h', fastModel: 'a', bestModel: 'a' },
      fallback: { provider: 'openai', model: 'gpt-image-2', apiKeyEnv: 'OPENAI_API_KEY' },
    });
    expect(custom).toMatch(/OpenAI-compatible endpoint at http:\/\/h.*OpenAI `gpt-image-2`/);
  });

  test('test_imageSetup_refresh_noBlock_false_withBlock_rewritesSkillAndMcp', () => {
    expect(s.refresh(root, REPO_ROOT, () => {})).toBe(false);
    fs.writeFileSync(
      path.join(root, 'plan-visualizer.config.json'),
      JSON.stringify({
        imageGeneration: { ...block, local: { ...block.local, provider: 'openai-compatible', apiKeyEnv: 'K' } },
      }),
    );
    const logs = [];
    expect(s.refresh(root, REPO_ROOT, (l) => logs.push(l))).toBe(true);
    expect(fs.existsSync(path.join(root, s.SKILL_REL))).toBe(true);
    expect(readJson(path.join(root, '.mcp.json')).mcpServers['plan-visualizer-image'].env).toEqual({
      GEMINI_API_KEY: '${GEMINI_API_KEY:-}',
    });
    expect(logs.join('\n')).toMatch(/Refreshed/);
  });
});

describe('runSetup', () => {
  test('test_imageSetup_runSetup_skip_writesNothing', async () => {
    const io = fakeIo(['4']);
    expect(await s.runSetup(io, root, REPO_ROOT)).toBeNull();
    expect(fs.readdirSync(root)).toEqual([]);
  });

  test('test_imageSetup_runSetup_osaurusModelsPresent_geminiWithKey', async () => {
    markInstalled('Qwen-Image-2.1-Turbo-mflux-8bit');
    markInstalled('Qwen-Image-2.1-mflux-8bit');
    const fetchImpl = hfFetch((url) =>
      url.includes('generativelanguage')
        ? jsonRes({ models: [{ name: 'models/gemini-3-pro-image' }, { name: 'models/gemini-2.5-pro' }] })
        : null,
    );
    const io = fakeIo(['', '1', ''], { env: { GEMINI_API_KEY: FIXTURE_KEY }, fetchImpl });
    const block = await s.runSetup(io, root, REPO_ROOT);
    expect(block).toEqual({
      local: {
        provider: 'osaurus',
        url: 'http://127.0.0.1:1337',
        fastModel: 'Qwen-Image-2.1-Turbo-mflux-8bit',
        bestModel: 'Qwen-Image-2.1-mflux-8bit',
      },
      fallback: { provider: 'gemini', model: 'gemini-3-pro-image', apiKeyEnv: 'GEMINI_API_KEY' },
      outputDir: 'generated-images',
    });
    expect(io.logs.join('\n')).toMatch(/Image models on your GEMINI_API_KEY: gemini-3-pro-image$/m);
    expect(fs.existsSync(path.join(root, s.SKILL_REL))).toBe(true);
    expect(fs.readFileSync(path.join(root, '.mcp.json'), 'utf8')).not.toContain(FIXTURE_KEY);
    expect(fs.readFileSync(path.join(root, 'plan-visualizer.config.json'), 'utf8')).not.toContain(FIXTURE_KEY);
  });

  test('test_imageSetup_runSetup_installsOsaurus_downloadsTurbo_declinesStandard', async () => {
    const io = fakeIo(['1', 'y', 'y', 'n', '4'], { exists: () => false });
    io.exec = (file, args) => {
      const cmd = [file, ...(args || [])].join(' ');
      io.execs.push(cmd);
      if (cmd === 'which osaurus') return { ok: false, stdout: '' };
      if (cmd.startsWith('df')) return { ok: true, stdout: 'F 1K U A\n/d 1 1 900000000 1% /' };
      return { ok: true, stdout: '' };
    };
    const block = await s.runSetup(io, root, REPO_ROOT);
    expect(io.execs).toContain('brew install --cask osaurus');
    const turboDir = path.join(home, 'MLXModels', 'image', 'Qwen-Image-2.1-Turbo-mflux-8bit');
    expect(fs.readFileSync(path.join(turboDir, 'transformer/0.safetensors'), 'utf8')).toBe('weights!');
    expect(fs.existsSync(path.join(home, 'MLXModels', 'image', 'Qwen-Image-2.1-mflux-8bit'))).toBe(false);
    expect(block.local.bestModel).toBe('Qwen-Image-2.1-Turbo-mflux-8bit');
    expect(block.fallback.provider).toBe('none');
    expect(io.logs.join('\n')).toMatch(/Qwen Research License/);
  });

  test('test_imageSetup_runSetup_lowDisk_skipsDownload_noBrew', async () => {
    const io = fakeIo(['1', '3', '', ''], { exists: () => false, env: {} });
    io.exec = (file) => {
      if (file === 'df') return { ok: true, stdout: 'F 1K U A\n/d 1 1 10 1% /' };
      return { ok: false, stdout: '' };
    };
    const block = await s.runSetup(io, root, REPO_ROOT);
    const log = io.logs.join('\n');
    expect(log).toMatch(/Homebrew was not found/);
    expect(log).toMatch(/Not enough free space/);
    expect(log).toMatch(/OPENAI_API_KEY is not set/);
    expect(block.fallback).toEqual({ provider: 'openai', model: 'gpt-image-2', apiKeyEnv: 'OPENAI_API_KEY' });
  });

  test('test_imageSetup_runSetup_declineBrew_hfListFails_downloadFails', async () => {
    let n = 0;
    const fetchImpl = async (url) => {
      if (url.includes('/api/models?')) return jsonRes(HF_LIST);
      if (url.includes('/tree/main')) {
        n++;
        return n === 1 ? jsonRes(tree()) : jsonRes({}, 500);
      }
      return { ok: false, status: 503, body: null };
    };
    const io = fakeIo(['1', 'n', 'y', '4'], { exists: () => false, fetchImpl });
    io.exec = (file, args) => {
      if (file === 'which' && args[0] === 'brew') return { ok: true, stdout: '' };
      if (file === 'df') return { ok: false, stdout: '' };
      return { ok: false, stdout: '' };
    };
    await s.runSetup(io, root, REPO_ROOT);
    const log = io.logs.join('\n');
    expect(log).toMatch(/Skipped\. Install it later/);
    expect(log).toMatch(/Download failed: download failed for transformer\/0.safetensors: HTTP 503/);
    expect(log).toMatch(/Could not list OsaurusAI\/Qwen-Image-2.1-mflux-8bit/);
  });

  test('test_imageSetup_runSetup_intelMac_customEndpoint_badThenGoodChoice', async () => {
    const io = fakeIo(['9', '1', 'http://gpu:8000', 'flux', '', 'IMG_KEY', '4'], { arch: 'x64' });
    const block = await s.runSetup(io, root, REPO_ROOT);
    expect(io.logs).toContain('  Please enter a number from 1 to 3.');
    expect(io.logs.join('\n')).not.toMatch(/Osaurus \+ Qwen/);
    expect(block.local).toEqual({
      provider: 'openai-compatible',
      url: 'http://gpu:8000',
      fastModel: 'flux',
      bestModel: 'flux',
      apiKeyEnv: 'IMG_KEY',
    });
  });

  test('test_imageSetup_runSetup_customEndpointWithoutModel_returnsNull', async () => {
    const io = fakeIo(['2', '', '', '', ''], {});
    expect(await s.runSetup(io, root, REPO_ROOT)).toBeNull();
  });

  test('test_imageSetup_runSetup_cloudOnlyWithoutFallback_returnsNull', async () => {
    const io = fakeIo(['3', '4'], {});
    expect(await s.runSetup(io, root, REPO_ROOT)).toBeNull();
    expect(io.logs.join('\n')).toMatch(/Nothing to set up/);
  });

  test('test_imageSetup_runSetup_cloudOnlyOpenAI_keyListsModels_threeBadAnswersUseDefault', async () => {
    const fetchImpl = async () => jsonRes({ data: [{ id: 'gpt-image-2' }, { id: 'gpt-5' }] });
    const io = fakeIo(['3', 'x', 'x', 'x', 'gpt-image-2'], { env: { OPENAI_API_KEY: FIXTURE_KEY }, fetchImpl });
    const block = await s.runSetup(io, root, REPO_ROOT);
    // three bad answers fall back to the default choice (Gemini 3 Pro Image)
    expect(block.fallback.provider).toBe('gemini');
    expect(block.local.provider).toBe('none');
  });

  test('test_imageSetup_runSetup_openaiModelListFailure_isIgnored', async () => {
    const fetchImpl = async () => {
      throw new Error('offline');
    };
    const io = fakeIo(['3', '3', 'gpt-image-2.5'], { env: { OPENAI_API_KEY: FIXTURE_KEY }, fetchImpl });
    const block = await s.runSetup(io, root, REPO_ROOT);
    expect(block.fallback.model).toBe('gpt-image-2.5');
  });
});
