'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { ingest, maybeAutoIngest, sinceDateFor, main } = require('../../tools/ingest-usage');
const { captureSession } = require('../../tools/capture-cost');
const { parseCostLog, deduplicateSessions } = require('../../tools/lib/parse-cost-log');

let dir;
let logPath;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-'));
  logPath = path.join(dir, 'AI_COST_LOG.md');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const rec = (sessionId, output, extra = {}) => ({
  harness: 'claude-code',
  provider: 'anthropic',
  sessionId,
  date: '2026-12-01',
  branch: 'feature/x',
  model: 'claude-sonnet-4-6',
  serviceTier: 'standard',
  reportedCostUsd: null,
  granularity: 'request',
  tokens: { input: 10, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 5, output },
  measured: true,
  ...extra,
});

function fake(name, records, { verified = true, stats = {}, stub } = {}) {
  const calls = [];
  return {
    name,
    verified,
    stub,
    calls,
    detect: () => true,
    read: async (opts) => {
      calls.push(opts);
      Object.assign(opts.stats || {}, stats);
      return typeof records === 'function' ? records(opts) : records;
    },
  };
}

const ledger = () => parseCostLog(fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '');
const run = (adapters, config = {}) =>
  ingest({ root: dir, config, logPath, adapters, now: new Date('2026-12-07T10:00:00Z'), format: false });

describe('ingest', () => {
  test('appends rows and is idempotent on re-run', async () => {
    const a = fake('claude-code', [rec('s1', 100)]);
    const first = await run([a]);
    expect(first.appended).toBe(1);
    const second = await run([a]);
    expect(second.appended).toBe(0);
    expect(second.skipped.notGreater).toBe(1);
    expect(ledger()).toHaveLength(1);
  });

  test('passes root as repoRoot and a UTC sinceDate from ingestSinceDays', async () => {
    const a = fake('claude-code', []);
    await run([a], { costs: { ingestSinceDays: 10 } });
    expect(a.calls[0].repoRoot).toBe(dir);
    expect(a.calls[0].sinceDate).toBe('2026-11-27');
    const b = fake('claude-code', []);
    await run([b]);
    expect(b.calls[0].sinceDate).toBe('2026-11-07');
    expect(sinceDateFor(new Date('2026-12-07T00:00:00Z'), 'bad')).toBe('2026-11-07');
  });

  test('hook-written row then ingest of same transcript appends nothing; larger total appends once', async () => {
    const tp = path.join(dir, 't.jsonl');
    const line = (uuid, out) =>
      JSON.stringify({
        uuid,
        type: 'assistant',
        message: { model: 'claude-sonnet-4-6', usage: { input_tokens: 10, output_tokens: out } },
      });
    fs.writeFileSync(tp, line('u1', 50) + '\n');
    await captureSession({
      transcriptPath: tp,
      sessionId: 'sess-h',
      branch: 'b',
      logPath,
      format: false,
      date: '2026-12-01',
    });
    const claudeCode = require('../../tools/lib/usage-adapters/claude-code');
    const adapter = {
      name: 'claude-code',
      verified: true,
      read: async () => claudeCode.readSession(tp, { sessionId: 'sess-h', branch: 'b', date: '2026-12-01' }),
    };
    expect((await run([adapter])).appended).toBe(0);
    fs.appendFileSync(tp, line('u2', 70) + '\n');
    expect((await run([adapter])).appended).toBe(1);
    expect((await run([adapter])).appended).toBe(0);
    const winners = deduplicateSessions(ledger());
    expect(winners).toHaveLength(1);
    expect(winners[0].outputTokens).toBe(120);
  });

  test('a session id with whitespace is still idempotent across runs (written sanitised, matched sanitised)', async () => {
    const adapter = fake('claude-code', [rec('my session\u2028id', 10)]);
    expect((await run([adapter])).appended).toBe(1);
    expect((await run([adapter])).appended).toBe(0);
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0].sessionId).toBe('my_session_id');
  });

  test('replaces an unmeasured winner with a measured row', async () => {
    await captureSession({ transcriptPath: '/nonexistent', sessionId: 'sess-u', logPath, format: false });
    expect(ledger()[0].costSource).toBe('unmeasured');
    const r = await run([fake('claude-code', [rec('sess-u', 5, { model: null })])]);
    expect(r.appended).toBe(1);
  });

  test('records an unmeasured session once, never displaces a measured winner', async () => {
    const un = fake('claude-code', [rec('sess-new', 0, { measured: false })]);
    const first = await run([un]);
    expect(first.appended).toBe(1);
    expect(first.skipped.notGreater).toBe(0);
    expect(ledger()[0].costSource).toBe('unmeasured');
    expect((await run([un])).appended).toBe(0);
    await run([fake('claude-code', [rec('sess-m', 50)])]);
    const again = await run([fake('claude-code', [rec('sess-m', 0, { measured: false })])]);
    expect(again.appended).toBe(0);
    expect(ledger().filter((r) => r.sessionId === 'sess-m')).toHaveLength(1);
  });

  test('no unmeasured row beside a measured session of another model', async () => {
    await run([fake('claude-code', [rec('S', 50, { model: 'claude-opus-4-6' })])]);
    const un = fake('claude-code', [rec('S', 0, { measured: false, model: null })]);
    expect((await run([un])).appended).toBe(0);
    expect((await run([un])).appended).toBe(0);
    expect(ledger()).toHaveLength(1);
  });

  test('legacy winner replaced only when new total is strictly greater', async () => {
    fs.writeFileSync(
      logPath,
      '| Date | Session ID | Branch | In | Out | CR | Cost |\n|---|---|---|---|---|---|---|\n' +
        '| 2026-12-01 | s-leg | feature/x | 10 | 100 | 5 | 0.1000 | claude-sonnet-4-6 | anthropic | claude-code | legacy |\n',
    );
    expect((await run([fake('claude-code', [rec('s-leg', 100)])])).appended).toBe(0);
    expect((await run([fake('claude-code', [rec('s-leg', 101)])])).appended).toBe(1);
  });

  test('adapter errors (sync, async, stub) become warnings; others still ingested', async () => {
    const syncBad = {
      name: 'syncbad',
      verified: false,
      read() {
        throw new Error('NotImplemented: stub');
      },
    };
    const asyncBad = {
      name: 'asyncbad',
      verified: false,
      read: async () => {
        throw new Error('boom');
      },
    };
    const stub = fake('stubby', [rec('x', 1)], { stub: true, verified: false });
    const good = fake('claude-code', [rec('ok', 9)]);
    const r = await run([syncBad, asyncBad, stub, good]);
    expect(r.appended).toBe(1);
    expect(r.warnings).toHaveLength(3);
    expect(r.warnings.join('\n')).toMatch(/syncbad/);
    expect(r.warnings.join('\n')).toMatch(/asyncbad.*boom/);
    expect(r.warnings.join('\n')).toMatch(/stubby.*stub/);
    expect(stub.calls).toHaveLength(0);
  });

  test('unverified adapter rows carry computed-unverified', async () => {
    await run([fake('other', [rec('o:1', 10, { harness: 'other' })], { verified: false })]);
    expect(ledger()[0].costSource).toBe('computed-unverified');
  });

  test('surfaces adapter stats.warnings (prefixed, per adapter, not duplicated)', async () => {
    const a = fake('opencode', [], { stats: { warnings: ['sqlite3 CLI not found'] } });
    const b = fake('pi', [], { stats: { warnings: ['w1', 'w2'] } });
    const c = fake('codex', []);
    const r = await run([a, b, c]);
    expect(r.warnings).toEqual(['opencode: sqlite3 CLI not found', 'pi: w1', 'pi: w2']);
  });

  test('aggregates skipped counts from adapter stats', async () => {
    const a = fake('claude-code', [], { stats: { skippedOtherRepo: 2, skippedNoCwd: 1, skippedNoBranch: 4 } });
    const r = await run([a]);
    expect(r.skipped).toEqual({ otherRepo: 3, noBranch: 4, notGreater: 0 });
  });

  test('defaults to enabledAdapters(config): all off yields nothing', async () => {
    const r = await ingest({ root: dir, config: { costs: { adapters: { 'claude-code': 'off' } } }, logPath });
    expect(r).toEqual({ appended: 0, skipped: { otherRepo: 0, noBranch: 0, notGreater: 0 }, warnings: [] });
  });

  test('surfaces registry warnings (both native and otlp for one harness) and enables nothing for it', async () => {
    const config = { costs: { adapters: { 'claude-code': ['native', 'otlp'] } } };
    const r = await ingest({ root: dir, config, logPath });
    expect(r.appended).toBe(0);
    expect(r.warnings).toEqual([expect.stringMatching(/claude-code: .*both native and otlp/)]);
  });

  test('tolerates an unreadable/non-array result', async () => {
    const a = { name: 'weird', verified: true, read: async () => null };
    expect((await run([a])).appended).toBe(0);
  });
});

describe('maybeAutoIngest', () => {
  test('never calls ingest when autoIngest is false/absent', async () => {
    const ingestFn = jest.fn();
    expect(await maybeAutoIngest({}, { ingest: ingestFn })).toBeNull();
    expect(await maybeAutoIngest({ costs: { autoIngest: false } }, { ingest: ingestFn })).toBeNull();
    expect(ingestFn).not.toHaveBeenCalled();
  });

  test('calls ingest once when true', async () => {
    const ingestFn = jest.fn().mockResolvedValue({ appended: 2, skipped: {}, warnings: ['w'] });
    const warn = jest.fn();
    const r = await maybeAutoIngest(
      { costs: { autoIngest: true }, docs: { costLog: 'docs/L.md' } },
      { ingest: ingestFn, root: '/r', warn },
    );
    expect(ingestFn).toHaveBeenCalledTimes(1);
    expect(ingestFn.mock.calls[0][0].logPath).toBe(path.join('/r', 'docs/L.md'));
    expect(r.appended).toBe(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test('failure is non-fatal and warns', async () => {
    const warn = jest.fn();
    const r = await maybeAutoIngest(
      { costs: { autoIngest: true } },
      { ingest: jest.fn().mockRejectedValue(new Error('nope')), warn },
    );
    expect(r).toBeNull();
    expect(warn.mock.calls[0][0]).toMatch(/nope/);
  });

  test('generate-plan wires maybeAutoIngest and passes autoIngest through loadConfig', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../tools/generate-plan.js'), 'utf8');
    expect(src).toMatch(/maybeAutoIngest\(config\)/);
    expect(src).toMatch(/autoIngest: raw\.costs\?\.autoIngest/);
    expect(src).toMatch(/serviceTierMultipliers: raw\.costs\?\.serviceTierMultipliers/);
    expect(src).toMatch(/driftTolerance: raw\.costs\?\.driftTolerance \?\? 0\.1\b/);
  });
});

describe('CLI exit codes', () => {
  const { spawnSync } = require('child_process');
  const script = path.join(__dirname, '../../tools/ingest-usage.js');
  test('exits 0 when run normally (adapter warnings are not fatal)', () => {
    const r = spawnSync('node', [script], {
      env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(dir, 'none') },
      cwd: dir,
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
  });
  test('exits 1 when config loading fails fatally', () => {
    const pre = path.join(dir, 'pre.js');
    fs.writeFileSync(
      pre,
      `require(${JSON.stringify(path.join(__dirname, '../../tools/capture-cost.js'))}).loadConfig=()=>{throw new Error('bad config')};`,
    );
    const r = spawnSync('node', ['-r', pre, script], { cwd: dir, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/bad config/);
  });
});

describe('main', () => {
  test('prints a summary and warnings, exits 0 even with warnings', async () => {
    const out = [];
    const code = await main({
      log: (m) => out.push(m),
      ingest: async () => ({ appended: 1, skipped: { otherRepo: 2, noBranch: 3, notGreater: 4 }, warnings: ['w1'] }),
      config: {},
      root: dir,
    });
    expect(code).toBe(0);
    const text = out.join('\n');
    expect(text).toMatch(/appended 1/i);
    expect(text).toMatch(/w1/);
  });
});
