'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { captureSession, loadConfig, findTranscript } = require('../../tools/capture-cost');
const { parseCostLog, deduplicateSessions, aggregateCostByBranch } = require('../../tools/lib/parse-cost-log');

let dir;
let logPath;

function writeTranscript(name, entries) {
  const p = path.join(dir, name);
  fs.writeFileSync(p, entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return p;
}

function msg(uuid, model, usage) {
  return { type: 'assistant', uuid, message: { model, usage } };
}

const SONNET = {
  input_tokens: 1000,
  cache_creation_input_tokens: 2000,
  cache_read_input_tokens: 10000,
  output_tokens: 500,
};
const OPUS = { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 50 };

const base = { sessionId: 'sess_a', branch: 'feature/x', date: '2026-12-07', format: false };

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-cost-'));
  logPath = path.join(dir, 'AI_COST_LOG.md');
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('captureSession (US-0276)', () => {
  it('sonnet-4-6-only session costs exactly what the old hardcoded RATES produced', async () => {
    const t = writeTranscript('s.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET)]);
    const rows = await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    // 1000*3 + 2000*3.75 + 10000*0.30 + 500*15 = 3000+7500+3000+7500 = 21000 / 1e6
    expect(rows).toHaveLength(1);
    expect(rows[0].costUsd).toBeCloseTo(0.021, 9);
    const [row] = parseCostLog(fs.readFileSync(logPath, 'utf8'));
    expect(row.costUsd).toBe(0.021);
    expect(row.inputTokens).toBe(3000); // direct input + cache write
    expect(row.model).toBe('claude-sonnet-4-6');
    expect(row.costSource).toBe('computed');
  });

  it('mixed-model session appends two correctly priced 11-column rows', async () => {
    const t = writeTranscript('m.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET), msg('u2', 'claude-opus-4-7', OPUS)]);
    const rows = await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    expect(rows.map((r) => r.model).sort()).toEqual(['claude-opus-4-7', 'claude-sonnet-4-6']);
    const parsed = parseCostLog(fs.readFileSync(logPath, 'utf8'));
    expect(parsed).toHaveLength(2);
    expect(parsed.every((r) => !r.malformed && r.harness === 'claude-code' && r.provider === 'anthropic')).toBe(true);
    const sonnet = parsed.find((r) => r.model === 'claude-sonnet-4-6');
    const opus = parsed.find((r) => r.model === 'claude-opus-4-7');
    expect(sonnet.costUsd).toBe(0.021);
    // 100*5 + 50*25 = 1750 / 1e6 = 0.00175 (ledger rounds to 4 dp)
    expect(rows.find((r) => r.model === 'claude-opus-4-7').costUsd).toBeCloseTo(0.00175, 9);
    expect(Math.abs(opus.costUsd - 0.00175)).toBeLessThanOrEqual(0.00005 + 1e-12);
    expect(opus.costSource).toBe('computed');
    expect(opus.inputTokens).toBe(100);
    expect(aggregateCostByBranch(parsed)['feature/x'].sessions).toBe(1);
  });

  it('a readable transcript with no usage appends one unmeasured $0 row', async () => {
    const t = writeTranscript('empty.jsonl', [{ type: 'user', message: { content: 'hi' } }]);
    const rows = await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ costUsd: 0, source: 'unmeasured' });
    const parsed = parseCostLog(fs.readFileSync(logPath, 'utf8'));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ costUsd: 0, costSource: 'unmeasured', inputTokens: 0, outputTokens: 0 });
  });

  it('a missing transcript appends one unmeasured $0 row; a later real capture wins on dedupe', async () => {
    const first = await captureSession({ ...base, transcriptPath: path.join(dir, 'nope.jsonl'), config: {}, logPath });
    expect(first).toHaveLength(1);
    expect(first[0].source).toBe('unmeasured');

    const t = writeTranscript('later.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET)]);
    await captureSession({ ...base, transcriptPath: t, config: {}, logPath });

    const deduped = deduplicateSessions(parseCostLog(fs.readFileSync(logPath, 'utf8')));
    expect(deduped).toHaveLength(1);
    expect(deduped[0]).toMatchObject({ costSource: 'computed', costUsd: 0.021, model: 'claude-sonnet-4-6' });
  });

  it('a missing transcript then a real capture under a DIFFERENT model leaves one winner (AC-1075)', async () => {
    const first = await captureSession({ ...base, transcriptPath: path.join(dir, 'nope.jsonl'), config: {}, logPath });
    expect(first[0]).toMatchObject({ model: 'unknown', source: 'unmeasured' });
    const t = writeTranscript('opus.jsonl', [msg('u1', 'claude-opus-4-7', OPUS)]);
    await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    const deduped = deduplicateSessions(parseCostLog(fs.readFileSync(logPath, 'utf8')));
    expect(deduped).toHaveLength(1);
    expect(deduped[0]).toMatchObject({ model: 'claude-opus-4-7', costSource: 'computed' });
  });

  it('the hook appends an unmeasured row only when the session has no existing row', async () => {
    const t = writeTranscript('real.jsonl', [msg('u1', 'claude-opus-4-7', OPUS)]);
    await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    const before = fs.readFileSync(logPath, 'utf8');
    const rows = await captureSession({ ...base, transcriptPath: path.join(dir, 'gone.jsonl'), config: {}, logPath });
    expect(rows).toEqual([]);
    expect(fs.readFileSync(logPath, 'utf8')).toBe(before);
    // a repeat unmeasured hook for a brand-new session still lands exactly once
    const other = {
      ...base,
      sessionId: 'sess_other',
      transcriptPath: path.join(dir, 'gone.jsonl'),
      config: {},
      logPath,
    };
    expect(await captureSession(other)).toHaveLength(1);
    expect(await captureSession(other)).toEqual([]);
    expect(parseCostLog(fs.readFileSync(logPath, 'utf8')).filter((r) => r.sessionId === 'sess_other')).toHaveLength(1);
  });

  it.each([['otlp'], [' OTLP ']])(
    'costs.adapters["claude-code"] = %p turns the Stop hook capture off (one source per harness)',
    async (mode) => {
      const t = writeTranscript('otlp.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET)]);
      const write = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const config = { costs: { adapters: { 'claude-code': mode } } };
      const rows = await captureSession({ ...base, transcriptPath: t, config, logPath });
      expect(rows).toEqual([]);
      expect(fs.existsSync(logPath)).toBe(false);
      const notes = write.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('[capture-cost]'));
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatch(/otlp/i);
    },
  );

  it.each([[{}], [{ costs: { adapters: { 'claude-code': 'native' } } }], [{ costs: { adapters: { pi: 'otlp' } } }]])(
    'other adapter configs leave the hook capturing (%j)',
    async (config) => {
      const t = writeTranscript('n.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET)]);
      const rows = await captureSession({ ...base, transcriptPath: t, config, logPath });
      expect(rows).toHaveLength(1);
    },
  );

  it('reads exactly the one transcript file and never scans a directory', async () => {
    const t = writeTranscript('one.jsonl', [msg('u1', 'claude-sonnet-4-6', SONNET)]);
    const open = jest.spyOn(fs, 'createReadStream');
    const readdir = jest.spyOn(fs, 'readdirSync');
    const readdirP = jest.spyOn(fs.promises, 'readdir');
    await captureSession({ ...base, transcriptPath: t, config: {}, logPath });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toBe(t);
    expect(readdir).not.toHaveBeenCalled();
    expect(readdirP).not.toHaveBeenCalled();
  });

  it('honours costs.modelRates overrides from config', async () => {
    const t = writeTranscript('o.jsonl', [msg('u1', 'claude-sonnet-4-6', { input_tokens: 1000000, output_tokens: 1 })]);
    const config = {
      costs: {
        modelRates: {
          'claude-sonnet-4-6': {
            provider: 'anthropic',
            input: 10,
            cacheWrite5m: 0,
            cacheWrite1h: 0,
            cacheRead: 0,
            output: 0,
          },
        },
      },
    };
    const rows = await captureSession({ ...base, transcriptPath: t, config, logPath });
    expect(rows[0].costUsd).toBeCloseTo(10, 6);
  });
});

describe('capture-cost helpers', () => {
  it('loadConfig exposes docs.costLog and the costs block', () => {
    const cfg = loadConfig();
    expect(cfg.docs.costLog).toBe('docs/AI_COST_LOG.md');
    expect(cfg.costs).toBeDefined();
  });

  it('findTranscript locates <sessionId>.jsonl under ~/.claude/projects/*', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
    const proj = path.join(home, '.claude', 'projects', 'p1');
    fs.mkdirSync(proj, { recursive: true });
    fs.writeFileSync(path.join(proj, 'abc.jsonl'), '');
    const prev = process.env.HOME;
    process.env.HOME = home;
    try {
      expect(findTranscript('abc')).toBe(path.join(proj, 'abc.jsonl'));
      expect(findTranscript('missing')).toBeNull();
    } finally {
      process.env.HOME = prev;
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});
