'use strict';
// US-0299: tools/lib/image-gen.js: config resolution, local generation, cloud fallback, MCP handler.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  resolveConfig,
  loadImageConfig,
  slugify,
  normalizeArgs,
  generateImage,
  toolDefinition,
  handleRpc,
  SIZES,
  THUMB_SIZES,
} = require('../../tools/lib/image-gen');

const PNG_B64 = Buffer.from('fake-png').toString('base64');
const JPG_B64 = Buffer.from('fake-jpg').toString('base64');
const FIXTURE_KEY = 'test-fixture-value';

function json(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/** A fetch double that records calls and answers by URL. */
function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url, opts, body: opts && opts.body ? JSON.parse(opts.body) : null });
    for (const [match, handler] of routes) {
      if (url.includes(match)) return handler(url, opts);
    }
    throw new Error(`unexpected url ${url}`);
  };
  impl.calls = calls;
  return impl;
}

const unreachable = () => {
  throw new Error('connect ECONNREFUSED');
};

let tmp;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-image-gen-'));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const NOW = () => new Date('2026-12-16T10:20:30Z');
const geminiCfg = () =>
  resolveConfig({ fallback: { provider: 'gemini', model: 'gemini-3-pro-image' }, outputDir: 'out' }, {});

describe('resolveConfig', () => {
  test('test_imageGen_resolveConfig_defaults_toOsaurusQwenTurbo', () => {
    const c = resolveConfig(undefined, undefined);
    expect(c.local).toMatchObject({
      provider: 'osaurus',
      url: 'http://127.0.0.1:1337',
      fastModel: 'Qwen-Image-2.1-Turbo-mflux-8bit',
      bestModel: 'Qwen-Image-2.1-mflux-8bit',
    });
    expect(c.fallback.provider).toBe('none');
    expect(c.outputDir).toBe('generated-images');
    expect(c.timeoutMs).toBe(900000);
  });

  test('test_imageGen_resolveConfig_fileThenEnv_envWins', () => {
    const c = resolveConfig(
      {
        local: { provider: 'openai-compatible', url: 'http://h:9/', fastModel: 'a' },
        fallback: { provider: 'openai', model: 'gpt-image-2' },
        outputDir: 'imgs',
        timeoutMs: 5000,
      },
      { IMAGE_MODEL_BEST: 'b', IMAGE_OUTPUT_DIR: 'env-out', IMAGE_TIMEOUT_MS: 'nope' },
    );
    expect(c.local.url).toBe('http://h:9');
    expect(c.local.fastModel).toBe('a');
    expect(c.local.bestModel).toBe('b');
    expect(c.fallback).toMatchObject({
      provider: 'openai',
      apiKeyEnv: 'OPENAI_API_KEY',
      url: 'https://api.openai.com',
    });
    expect(c.outputDir).toBe('env-out');
    expect(c.timeoutMs).toBe(900000);
  });

  test('test_imageGen_resolveConfig_bestModel_defaultsToFastModel', () => {
    expect(resolveConfig({ local: { fastModel: 'only' } }, {}).local.bestModel).toBe('only');
  });

  test('test_imageGen_resolveConfig_badValues_throw', () => {
    expect(() => resolveConfig({ local: { provider: 'x' } }, {})).toThrow(/local.provider/);
    expect(() => resolveConfig({ fallback: { provider: 'x' } }, {})).toThrow(/fallback.provider/);
    expect(() => resolveConfig({ fallback: { provider: 'gemini' } }, {})).toThrow(/fallback.model is required/);
  });
});

describe('loadImageConfig', () => {
  test('test_imageGen_loadImageConfig_missingFileOrBlock_returnsEmpty', () => {
    expect(loadImageConfig(tmp)).toEqual({});
    fs.writeFileSync(path.join(tmp, 'plan-visualizer.config.json'), '{"project":{}}');
    expect(loadImageConfig(tmp)).toEqual({});
  });

  test('test_imageGen_loadImageConfig_withBlock_returnsIt', () => {
    fs.writeFileSync(path.join(tmp, 'plan-visualizer.config.json'), '{"imageGeneration":{"outputDir":"x"}}');
    expect(loadImageConfig(tmp)).toEqual({ outputDir: 'x' });
  });
});

describe('slugify and normalizeArgs', () => {
  test('test_imageGen_slugify_makesSafeNames', () => {
    expect(slugify('A Blue Rocket!!')).toBe('a-blue-rocket');
    expect(slugify('!!!')).toBe('image');
    expect(slugify('x'.repeat(80))).toHaveLength(48);
  });

  test('test_imageGen_normalizeArgs_defaults', () => {
    expect(normalizeArgs({ prompt: 'p' })).toEqual({
      prompt: 'p',
      aspect: '1:1',
      quality: 'fast',
      size: 'full',
      provider: 'auto',
      seed: null,
      filename: null,
      outputDir: null,
    });
  });

  test.each([
    [{}, /prompt is required/],
    [{ prompt: ' ' }, /prompt is required/],
    [{ prompt: 'p', aspect_ratio: '5:1' }, /aspect_ratio/],
    [{ prompt: 'p', quality: 'max' }, /quality/],
    [{ prompt: 'p', size: 'huge' }, /size/],
    [{ prompt: 'p', provider: 'other' }, /provider/],
  ])('test_imageGen_normalizeArgs_badInput_throws %#', (args, re) => {
    expect(() => normalizeArgs(args)).toThrow(re);
  });

  test('test_imageGen_sizes_areMultiplesOf32', () => {
    for (const table of [SIZES, THUMB_SIZES]) {
      for (const [w, h] of Object.values(table)) {
        expect(w % 32).toBe(0);
        expect(h % 32).toBe(0);
      }
    }
  });
});

describe('generateImage: local', () => {
  test('test_imageGen_local_sendsQwenSizeAndSeed_savesPng', async () => {
    const f = fakeFetch([['/v1/images/generations', () => json(200, { data: [{ b64_json: PNG_B64, seed: 7 }] })]]);
    const out = await generateImage(
      { prompt: 'Hero Banner', aspect_ratio: '16:9', seed: 7 },
      { config: resolveConfig({}, {}), fetchImpl: f, now: NOW, root: tmp },
    );
    expect(f.calls[0].url).toBe('http://127.0.0.1:1337/v1/images/generations');
    expect(f.calls[0].body).toMatchObject({ model: 'Qwen-Image-2.1-Turbo-mflux-8bit', size: '1344x768', seed: 7 });
    expect(out).toMatchObject({ provider: 'local', billed: false, width: 1344, height: 768, seed: 7 });
    expect(out.path).toBe(path.join(tmp, 'generated-images', 'hero-banner-20261216T102030.png'));
    expect(fs.readFileSync(out.path, 'utf8')).toBe('fake-png');
  });

  test('test_imageGen_local_bestThumbnailFilename_usesBestModelAndThumbSize', async () => {
    const f = fakeFetch([['/v1/images', () => json(200, { data: [{ b64_json: PNG_B64 }] })]]);
    const out = await generateImage(
      { prompt: 'p', quality: 'best', size: 'thumbnail', aspect_ratio: '3:2', filename: 'My Pic.png', output_dir: 'o' },
      { config: resolveConfig({}, {}), fetchImpl: f, root: tmp },
    );
    expect(f.calls[0].body).toMatchObject({ model: 'Qwen-Image-2.1-mflux-8bit', size: '576x384' });
    expect(f.calls[0].body.seed).toBeUndefined();
    expect(out.path).toBe(path.join(tmp, 'o', 'my-pic.png'));
    expect(out.seed).toBeNull();
  });

  test('test_imageGen_local_customEndpointKey_sentAsBearer', async () => {
    const f = fakeFetch([['/v1/images', () => json(200, { data: [{ b64_json: PNG_B64 }] })]]);
    const config = resolveConfig(
      { local: { provider: 'openai-compatible', url: 'http://h', fastModel: 'm', apiKeyEnv: 'MY_KEY' } },
      {},
    );
    await generateImage({ prompt: 'p' }, { config, env: { MY_KEY: FIXTURE_KEY }, fetchImpl: f, root: tmp });
    expect(f.calls[0].opts.headers.Authorization).toBe(`Bearer ${FIXTURE_KEY}`);
  });

  test('test_imageGen_local_unreachableOsaurus_hintsOsaurusServe', async () => {
    const f = fakeFetch([['/v1/images', unreachable]]);
    await expect(
      generateImage({ prompt: 'p' }, { config: resolveConfig({}, {}), fetchImpl: f, root: tmp }),
    ).rejects.toThrow(/osaurus serve/);
  });

  test('test_imageGen_local_modelNotFound_hintsModelCheck', async () => {
    const f = fakeFetch([['/v1/images', () => json(404, { error: { message: 'model not found' } })]]);
    await expect(
      generateImage({ prompt: 'p' }, { config: resolveConfig({}, {}), fetchImpl: f, root: tmp }),
    ).rejects.toThrow(/Check that model "Qwen-Image-2.1-Turbo-mflux-8bit" is installed/);
  });

  test('test_imageGen_local_noImageOrBadJson_throws', async () => {
    const f = fakeFetch([
      ['/v1/images', () => ({ ok: true, status: 200, json: async () => Promise.reject(new Error('x')) })],
    ]);
    await expect(
      generateImage({ prompt: 'p' }, { config: resolveConfig({}, {}), fetchImpl: f, root: tmp }),
    ).rejects.toThrow(/returned no image/);
    const g = fakeFetch([['/v1/images', () => json(500, {})]]);
    await expect(
      generateImage({ prompt: 'p' }, { config: resolveConfig({}, {}), fetchImpl: g, root: tmp }),
    ).rejects.toThrow(/HTTP 500/);
  });

  test('test_imageGen_noLocalModel_localOnly_throws', async () => {
    const config = resolveConfig({ local: { provider: 'none' } }, {});
    await expect(generateImage({ prompt: 'p' }, { config, root: tmp })).rejects.toThrow(/no local image model/);
  });
});

describe('generateImage: cloud fallback', () => {
  test('test_imageGen_auto_localDown_fallsBackToGemini_savesJpg', async () => {
    const f = fakeFetch([
      ['127.0.0.1', unreachable],
      [
        'generateContent',
        () =>
          json(200, {
            candidates: [
              { content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/jpeg', data: JPG_B64 } }] } },
            ],
          }),
      ],
    ]);
    const out = await generateImage(
      { prompt: 'Dashboard', aspect_ratio: '16:9', filename: 'dash' },
      { config: geminiCfg(), env: { GEMINI_API_KEY: FIXTURE_KEY }, fetchImpl: f, root: tmp },
    );
    const gem = f.calls[1];
    expect(gem.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent');
    expect(gem.opts.headers['x-goog-api-key']).toBe(FIXTURE_KEY);
    expect(gem.body.generationConfig.imageConfig.aspectRatio).toBe('16:9');
    expect(out).toMatchObject({ provider: 'gemini', billed: true, model: 'gemini-3-pro-image' });
    expect(out.fallback_reason).toMatch(/osaurus serve/);
    expect(out.path).toBe(path.join(tmp, 'out', 'dash.jpg'));
  });

  test('test_imageGen_auto_bothFail_reportsBoth', async () => {
    const f = fakeFetch([['127.0.0.1', unreachable]]);
    await expect(
      generateImage({ prompt: 'p' }, { config: geminiCfg(), env: {}, fetchImpl: f, root: tmp }),
    ).rejects.toThrow(/Local generation failed .*cloud fallback also failed .*needs the GEMINI_API_KEY/);
  });

  test('test_imageGen_cloud_geminiNoImage_throws', async () => {
    const f = fakeFetch([['generateContent', () => json(200, { candidates: [] })]]);
    await expect(
      generateImage(
        { prompt: 'p', provider: 'cloud' },
        { config: geminiCfg(), env: { GEMINI_API_KEY: FIXTURE_KEY }, fetchImpl: f, root: tmp },
      ),
    ).rejects.toThrow(/Gemini returned no image/);
  });

  test('test_imageGen_cloud_openai_mapsSizeAndBearer', async () => {
    const f = fakeFetch([['api.openai.com', () => json(200, { data: [{ b64_json: PNG_B64 }] })]]);
    const config = resolveConfig({ fallback: { provider: 'openai', model: 'gpt-image-2' } }, {});
    const out = await generateImage(
      { prompt: 'p', provider: 'cloud', aspect_ratio: '9:16' },
      { config, env: { OPENAI_API_KEY: FIXTURE_KEY }, fetchImpl: f, root: tmp },
    );
    expect(f.calls[0].url).toBe('https://api.openai.com/v1/images/generations');
    expect(f.calls[0].body).toEqual({ model: 'gpt-image-2', prompt: 'p', size: '1024x1536' });
    expect(f.calls[0].opts.headers.Authorization).toBe(`Bearer ${FIXTURE_KEY}`);
    expect(out).toMatchObject({ provider: 'openai', width: 1024, height: 1536, billed: true });
  });

  test('test_imageGen_cloud_openaiNoImage_throws', async () => {
    const f = fakeFetch([['api.openai.com', () => json(200, { data: [] })]]);
    const config = resolveConfig({ fallback: { provider: 'openai', model: 'm' } }, {});
    await expect(
      generateImage(
        { prompt: 'p', provider: 'cloud' },
        { config, env: { OPENAI_API_KEY: 'k' }, fetchImpl: f, root: tmp },
      ),
    ).rejects.toThrow(/OpenAI returned no image/);
  });

  test('test_imageGen_cloudRequested_noFallback_throws', async () => {
    await expect(
      generateImage({ prompt: 'p', provider: 'cloud' }, { config: resolveConfig({}, {}), root: tmp }),
    ).rejects.toThrow(/no cloud fallback is configured/);
  });

  test('test_imageGen_noLocal_auto_goesStraightToCloud', async () => {
    const f = fakeFetch([['api.openai.com', () => json(200, { data: [{ b64_json: PNG_B64 }] })]]);
    const config = resolveConfig({ local: { provider: 'none' }, fallback: { provider: 'openai', model: 'm' } }, {});
    const out = await generateImage({ prompt: 'p' }, { config, env: { OPENAI_API_KEY: 'k' }, fetchImpl: f, root: tmp });
    expect(out.provider).toBe('openai');
    expect(out.fallback_reason).toBeNull();
  });
});

describe('MCP handler', () => {
  const ctx = () => ({ config: geminiCfg(), env: {}, root: tmp });

  test('test_imageGen_handleRpc_initializePingList', async () => {
    const init = await handleRpc({ id: 1, method: 'initialize', params: { protocolVersion: 'x' } }, ctx());
    expect(init.result).toMatchObject({ protocolVersion: 'x', serverInfo: { name: 'plan-visualizer-image' } });
    expect((await handleRpc({ id: 2, method: 'initialize' }, ctx())).result.protocolVersion).toBe('2025-06-18');
    expect((await handleRpc({ id: 3, method: 'ping' }, ctx())).result).toEqual({});
    const list = await handleRpc({ id: 4, method: 'tools/list' }, ctx());
    expect(list.result.tools[0].name).toBe('generate_image');
    expect(list.result.tools[0].description).toMatch(/gemini gemini-3-pro-image \(billed API usage\)/);
  });

  test('test_imageGen_handleRpc_notificationsAndUnknowns', async () => {
    expect(await handleRpc({ method: 'notifications/initialized' }, ctx())).toBeNull();
    expect(await handleRpc(null, ctx())).toBeNull();
    expect((await handleRpc({ id: 5, method: 'nope' }, ctx())).error.code).toBe(-32601);
    expect((await handleRpc({ id: 6, method: 'tools/call', params: { name: 'x' } }, ctx())).error.code).toBe(-32602);
    expect((await handleRpc({ id: 7, method: 'tools/call' }, ctx())).error.code).toBe(-32602);
  });

  test('test_imageGen_handleRpc_toolsCall_successAndError', async () => {
    const f = fakeFetch([['/v1/images', () => json(200, { data: [{ b64_json: PNG_B64 }] })]]);
    const okReply = await handleRpc(
      {
        id: 8,
        method: 'tools/call',
        params: { name: 'generate_image', arguments: { prompt: 'p', provider: 'local' } },
      },
      { ...ctx(), fetchImpl: f },
    );
    expect(JSON.parse(okReply.result.content[0].text).provider).toBe('local');
    const bad = await handleRpc({ id: 9, method: 'tools/call', params: { name: 'generate_image' } }, ctx());
    expect(bad.result).toMatchObject({ isError: true, content: [{ text: 'prompt is required' }] });
  });

  test('test_imageGen_toolDefinition_describesNoLocalAndNoFallback', () => {
    const d = toolDefinition(resolveConfig({ local: { provider: 'none' } }, {}));
    expect(d.description).toMatch(/Local: no local model\. Cloud fallback: none\./);
  });
});
