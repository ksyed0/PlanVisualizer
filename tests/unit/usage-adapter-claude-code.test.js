'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/claude-code');
const { priceRecords } = require('../../tools/lib/pricing');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'usage', 'claude-code', 'session-mixed-model.jsonl');
const OPTS = { sessionId: 'sess-1', branch: 'feature/x', date: '2026-05-06' };

const tok = (input, cacheWrite5m, cacheWrite1h, cacheRead, output) => ({
  input,
  cacheWrite5m,
  cacheWrite1h,
  cacheRead,
  output,
});

describe('claude-code usage adapter', () => {
  let records;
  beforeAll(async () => {
    records = await adapter.readSession(FIXTURE, OPTS);
  });

  it('exposes the adapter contract', () => {
    expect(adapter.name).toBe('claude-code');
    expect(adapter.verified).toBe(true);
    expect(typeof adapter.detect).toBe('function');
    expect(typeof adapter.readSession).toBe('function');
    expect(typeof adapter.read).toBe('function');
  });

  it('emits one record per unique uuid with output tokens (dup and partial dropped)', () => {
    // 9 lines: 1 duplicate uuid and 1 streaming partial are dropped -> 7
    expect(records).toHaveLength(7);
  });

  it('fills the canonical fields', () => {
    for (const r of records) {
      expect(r).toMatchObject({
        harness: 'claude-code',
        provider: 'anthropic',
        sessionId: 'sess-1',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        reportedCostUsd: null,
        measured: true,
        granularity: 'request',
      });
    }
  });

  it('carries each message own model', () => {
    expect(records.map((r) => r.model)).toEqual([
      'claude-opus-4-7',
      'claude-sonnet-4-6',
      'claude-sonnet-4-6',
      'claude-sonnet-4-6',
      'claude-sonnet-4-6',
      'claude-opus-4-7',
      null,
    ]);
  });

  it('maps tokens exactly, input being uncached only', () => {
    expect(records.map((r) => r.tokens)).toEqual([
      tok(6, 0, 88334, 0, 195),
      tok(3, 0, 72298, 0, 187),
      tok(1, 0, 226, 72298, 68), // duplicate uuid line counted once
      tok(3, 0, 74, 72524, 50),
      tok(3, 1000, 500, 72598, 71), // 5m/1h split
      tok(6, 88334, 0, 0, 195), // no cache_creation object: all to 5m
      tok(3, 0, 97, 72598, 71),
    ]);
  });

  it('records a message without model as model null', () => {
    expect(records[6].model).toBeNull();
    expect(records[6].measured).toBe(true);
  });

  it('defaults branch to null and date to today (UTC)', async () => {
    const [r] = await adapter.readSession(FIXTURE, { sessionId: 's' });
    expect(r.branch).toBeNull();
    expect(r.date).toBe(new Date().toISOString().slice(0, 10));
  });

  it('returns one measured:false record for a missing file', async () => {
    const out = await adapter.readSession(path.join(os.tmpdir(), 'does-not-exist.jsonl'), OPTS);
    expect(out).toEqual([
      expect.objectContaining({
        harness: 'claude-code',
        model: null,
        tokens: tok(0, 0, 0, 0, 0),
        measured: false,
        sessionId: 'sess-1',
      }),
    ]);
  });

  it('returns one measured:false record when no transcript path is given', async () => {
    const out = await adapter.readSession(undefined, OPTS);
    expect(out).toHaveLength(1);
    expect(out[0].measured).toBe(false);
  });

  it('returns one measured:false record for an unreadable path (a directory)', async () => {
    const out = await adapter.readSession(os.tmpdir(), OPTS);
    expect(out).toHaveLength(1);
    expect(out[0].measured).toBe(false);
  });

  it('skips malformed lines, non-assistant entries and entries without usage', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-adapter-'));
    const f = path.join(dir, 't.jsonl');
    fs.writeFileSync(
      f,
      [
        'not json',
        'null',
        JSON.stringify({ type: 'user', uuid: 'u1' }),
        JSON.stringify({ type: 'assistant', uuid: 'a0', message: { model: 'm' } }),
        JSON.stringify({
          type: 'assistant',
          message: { model: 'claude-sonnet-4-6', usage: { input_tokens: 2, output_tokens: 5 } },
        }),
      ].join('\n'),
    );
    const out = await adapter.readSession(f, OPTS);
    fs.rmSync(dir, { recursive: true, force: true });
    expect(out).toHaveLength(1);
    expect(out[0].tokens).toEqual(tok(2, 0, 0, 0, 5));
  });

  // Hermetic on purpose: without `projectsDir`, read() walks the developer's real
  // <CLAUDE_CONFIG_DIR>/projects, which is slow (times out under full-suite load)
  // and machine-dependent. Point it at an empty temp dir and a missing one.
  it('read() returns no records for an empty or missing projects dir', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-read-empty-'));
    try {
      const base = { sinceDate: '2026-01-01', cwd: '/x', worktrees: [] };
      expect(await adapter.read({ ...base, projectsDir: dir })).toEqual([]);
      expect(await adapter.read({ ...base, projectsDir: path.join(dir, 'no-such-dir') })).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe('detect', () => {
    const saved = process.env.CLAUDE_CONFIG_DIR;
    afterEach(() => {
      if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = saved;
    });

    it('is true when <CLAUDE_CONFIG_DIR>/projects exists', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-detect-'));
      fs.mkdirSync(path.join(dir, 'projects'));
      process.env.CLAUDE_CONFIG_DIR = dir;
      expect(adapter.detect('/x')).toBe(true);
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('is false when it does not', () => {
      process.env.CLAUDE_CONFIG_DIR = path.join(os.tmpdir(), 'cc-no-such-dir-xyz');
      expect(adapter.detect('/x')).toBe(false);
    });
  });

  describe('priced through pricing.js', () => {
    // Rates (USD / 1M) from default-rates.json, written out by hand.
    const OPUS = { input: 5, w5: 6.25, w1: 10, cr: 0.5, out: 25 };
    const SONNET = { input: 3, w5: 3.75, w1: 6, cr: 0.3, out: 15 };

    it('yields two rows for the mixed-model session, each at its own rates', () => {
      const named = records.filter((r) => r.model !== null);
      const rows = priceRecords(named, {});
      expect(rows).toHaveLength(2);

      const opus = rows.find((r) => r.model === 'claude-opus-4-7');
      const sonnet = rows.find((r) => r.model === 'claude-sonnet-4-6');

      expect(opus.tokens).toEqual(tok(12, 88334, 88334, 0, 390));
      const opusCost = (12 * OPUS.input + 88334 * OPUS.w5 + 88334 * OPUS.w1 + 390 * OPUS.out) / 1e6;
      expect(opus.costUsd).toBeCloseTo(opusCost, 5);
      expect(opus.source).toBe('computed');

      expect(sonnet.tokens).toEqual(tok(10, 1000, 73098, 217420, 376));
      const sonnetCost =
        (10 * SONNET.input + 1000 * SONNET.w5 + 73098 * SONNET.w1 + 217420 * SONNET.cr + 376 * SONNET.out) / 1e6;
      expect(sonnet.costUsd).toBeCloseTo(sonnetCost, 5);
      expect(sonnet.source).toBe('computed');
    });

    it('prices the model-less message at the default model with source fallback', () => {
      const rows = priceRecords([records[6]], {});
      expect(rows).toHaveLength(1);
      expect(rows[0].model).toBe('unknown'); // honest label; priced at the default model's rates below
      expect(rows[0].source).toBe('fallback');
      expect(rows[0].costUsd).toBeCloseTo((3 * 3 + 97 * 6 + 72598 * 0.3 + 71 * 15) / 1e6, 5);
    });

    it('prices an unmeasured session as unmeasured', async () => {
      const out = await adapter.readSession('/no/such/file.jsonl', OPTS);
      const rows = priceRecords(out, {});
      expect(rows[0].source).toBe('unmeasured');
      expect(rows[0].costUsd).toBe(0);
    });
  });

  describe('message-id dedupe (split responses)', () => {
    const SPLIT = path.join(__dirname, '..', 'fixtures', 'usage', 'claude-code', 'session-split-response.jsonl');
    let out;
    beforeAll(async () => {
      out = await adapter.readSession(SPLIT, OPTS);
    });

    it('counts a message id repeated across uuids once, using the largest usage', () => {
      expect(out.filter((r) => r.tokens.cacheRead === 1000)).toHaveLength(1);
      expect(out[0].tokens).toEqual(tok(5, 0, 0, 1000, 75));
    });

    it('counts distinct message ids each once', () => {
      expect(out[1].tokens).toEqual(tok(5, 0, 0, 2000, 30));
    });

    it('falls back to requestId, then to uuid, when message.id is absent', () => {
      expect(out[2].tokens).toEqual(tok(5, 0, 0, 300, 22)); // requestId only
      expect(out[3].tokens).toEqual(tok(5, 0, 0, 50, 7)); // same uuid twice -> once
      expect(out[4].tokens).toEqual(tok(5, 0, 0, 60, 9)); // different uuid -> counted
      expect(out).toHaveLength(5);
    });

    it('does not let a later, smaller entry replace the kept one', () => {
      expect(out.map((r) => r.tokens.output)).toEqual([75, 30, 22, 7, 9]);
    });
  });
});
