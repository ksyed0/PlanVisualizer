'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/pi');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'pi');
const fx = (n) => path.join(FIX, n);
const OPTS = { sessionId: 'pi:s1', branch: 'feature/x', date: '2026-05-06' };
const tok = (input, cacheWrite5m, cacheWrite1h, cacheRead, output) => ({
  input,
  cacheWrite5m,
  cacheWrite1h,
  cacheRead,
  output,
});

describe('pi usage adapter', () => {
  it('exposes the adapter contract (unverified)', () => {
    expect(adapter.name).toBe('pi');
    expect(adapter.verified).toBe(false);
    expect(typeof adapter.detect).toBe('function');
    expect(typeof adapter.readSession).toBe('function');
    expect(typeof adapter.read).toBe('function');
  });

  it('every fixture file starts with a SYNTHETIC marker', () => {
    for (const f of fs.readdirSync(FIX).filter((n) => n.endsWith('.jsonl'))) {
      expect(JSON.parse(fs.readFileSync(fx(f), 'utf8').split('\n')[0])._synthetic).toBe(true);
    }
  });

  describe('normal session', () => {
    let recs;
    beforeAll(async () => {
      recs = await adapter.readSession(fx('session-normal.jsonl'), OPTS);
    });
    it('emits one record per assistant message with its own model', () => {
      expect(recs.map((r) => r.model)).toEqual(['claude-sonnet-4-6', 'claude-sonnet-4-6', 'claude-haiku-4-5']);
    });
    it('maps usage onto canonical buckets (cacheWrite -> 5m)', () => {
      expect(recs[0].tokens).toEqual(tok(120, 500, 0, 0, 300));
      expect(recs[1].tokens).toEqual(tok(40, 80, 0, 500, 250));
    });
    it('fills canonical fields; reportedCostUsd only when > 0', () => {
      expect(recs[0]).toMatchObject({
        harness: 'pi',
        provider: 'anthropic',
        sessionId: 'pi:s1',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        measured: true,
        granularity: 'request',
        reportedCostUsd: 0.0092,
      });
    });
  });

  it('cache-heavy session keeps cacheRead separate from input', async () => {
    const recs = await adapter.readSession(fx('session-cache-heavy.jsonl'), OPTS);
    expect(recs.map((r) => r.tokens)).toEqual([tok(5, 2000, 0, 90000, 100), tok(3, 400, 0, 92000, 120)]);
  });

  it('survives null / blank / malformed lines before the header', async () => {
    const recs = await adapter.readSession(fx('session-null-first.jsonl'), OPTS);
    expect(recs).toHaveLength(1);
    expect(recs[0].tokens).toEqual(tok(7, 0, 0, 0, 9));
    expect(recs[0].reportedCostUsd).toBeNull(); // cost.total 0 is not "reported"
  });

  it('missing file / no path / directory -> one measured:false record', async () => {
    for (const p of [path.join(os.tmpdir(), 'no-such-pi.jsonl'), undefined, os.tmpdir()]) {
      const out = await adapter.readSession(p, OPTS);
      expect(out).toEqual([
        expect.objectContaining({ harness: 'pi', model: null, tokens: tok(0, 0, 0, 0, 0), measured: false }),
      ]);
    }
  });

  it('dedupes duplicated turns (same entry repeated)', async () => {
    const recs = await adapter.readSession(fx('session-duplicated-turns.jsonl'), OPTS);
    expect(recs.map((r) => r.tokens)).toEqual([tok(10, 40, 0, 30, 20), tok(11, 41, 0, 31, 21)]);
  });

  describe('branched session', () => {
    let recs;
    beforeAll(async () => {
      recs = await adapter.readSession(fx('session-branched.jsonl'), OPTS);
    });
    it('dedupes repeated turns by timestamp + token fingerprint (different entry ids)', () => {
      // b1 and b1x share timestamp and tokens; b2, b3 distinct
      expect(recs.filter((r) => r.tokens.output === 20)).toHaveLength(1);
    });
    it('counts compaction-summary usage', () => {
      const compaction = recs.find((r) => r.tokens.input === 100);
      expect(compaction).toMatchObject({ model: 'claude-sonnet-4-6', reportedCostUsd: 0.01, measured: true });
      expect(recs).toHaveLength(4);
    });
  });

  it('skips non-object usage, non-assistant messages and entries without usage', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-adapter-'));
    const f = path.join(dir, 't.jsonl');
    fs.writeFileSync(
      f,
      [
        JSON.stringify({ type: 'message', message: { role: 'user', usage: { input: 1, output: 1 } } }),
        JSON.stringify({ type: 'message', message: { role: 'assistant' } }),
        JSON.stringify({ type: 'message', message: { role: 'assistant', usage: 'x' } }),
        JSON.stringify({ type: 'message', message: { role: 'assistant', usage: { input: 0, output: 0 } } }),
        JSON.stringify({ type: 'compaction', summary: 's' }),
        JSON.stringify({ type: 'message', message: { role: 'assistant', usage: { input: 2, output: 3, cost: {} } } }),
      ].join('\n'),
    );
    const out = await adapter.readSession(f, OPTS);
    fs.rmSync(dir, { recursive: true, force: true });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      provider: 'unknown',
      model: null,
      reportedCostUsd: null,
      tokens: tok(2, 0, 0, 0, 3),
    });
  });

  describe('read() discovery', () => {
    let dir;
    const stage = (names) => {
      const sub = path.join(dir, '--example-repo--');
      fs.mkdirSync(sub, { recursive: true });
      for (const n of names) fs.copyFileSync(fx(n), path.join(sub, n));
    };
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-read-'));
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
    const run = async (extra = {}) => {
      const stats = {};
      const records = await adapter.read({
        sinceDate: '2026-01-01',
        repoRoot: '/example/repo',
        worktrees: [],
        sessionsDir: dir,
        stats,
        ...extra,
      });
      return { records, stats };
    };

    it('reads nested sessions, namespaces ids pi:<native id>, uses header branch', async () => {
      stage(['session-normal.jsonl']);
      const { records, stats } = await run();
      expect(records).toHaveLength(3);
      expect(records[0]).toMatchObject({
        sessionId: 'pi:pi-sess-normal',
        branch: 'feature/example',
        date: '2026-05-06',
      });
      expect(stats.sessions).toBe(1);
    });

    it('excludes sessions from another repo (counted)', async () => {
      stage(['session-other-repo.jsonl', 'session-normal.jsonl']);
      const { records, stats } = await run();
      expect(records.every((r) => r.sessionId === 'pi:pi-sess-normal')).toBe(true);
      expect(stats.skippedOtherRepo).toBe(1);
    });

    it('skips sessions with unknown branch (counted)', async () => {
      stage(['session-no-branch.jsonl']);
      const { records, stats } = await run();
      expect(records).toEqual([]);
      expect(stats.skippedNoBranch).toBe(1);
    });

    it('skips cwd-less / empty files and sessions older than sinceDate', async () => {
      stage(['session-normal.jsonl']);
      fs.writeFileSync(path.join(dir, '--example-repo--', 'empty.jsonl'), '');
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
      const { records, stats } = await run({ sinceDate: '2026-06-01' });
      expect(records).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
    });

    it('falls back to the file name for the id and mtime for the date', async () => {
      const sub = path.join(dir, 'p');
      fs.mkdirSync(sub);
      fs.writeFileSync(
        path.join(sub, '2026-05-06_abc.jsonl'),
        [
          JSON.stringify({ type: 'session', cwd: '/example/repo', branch: 'b1' }),
          JSON.stringify({ type: 'message', message: { role: 'assistant', usage: { input: 1, output: 1 } } }),
        ].join('\n'),
      );
      const { records } = await run({ sinceDate: undefined });
      expect(records[0]).toMatchObject({ sessionId: 'pi:2026-05-06_abc', branch: 'b1' });
      expect(records[0].date).toBe(new Date().toISOString().slice(0, 10));
    });

    it('returns [] when the sessions dir is missing', async () => {
      const { records } = await run({ sessionsDir: path.join(dir, 'nope') });
      expect(records).toEqual([]);
    });

    it('works without a stats object', async () => {
      stage(['session-normal.jsonl']);
      const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [], sessionsDir: dir });
      expect(recs).toHaveLength(3);
    });
  });

  describe('detect / env override', () => {
    const saved = process.env.PI_CODING_AGENT_DIR;
    afterEach(() => {
      if (saved === undefined) delete process.env.PI_CODING_AGENT_DIR;
      else process.env.PI_CODING_AGENT_DIR = saved;
    });
    it('uses <PI_CODING_AGENT_DIR>/sessions', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-detect-'));
      process.env.PI_CODING_AGENT_DIR = dir;
      expect(adapter.detect('/x')).toBe(false);
      fs.mkdirSync(path.join(dir, 'sessions', 'p'), { recursive: true });
      fs.copyFileSync(fx('session-normal.jsonl'), path.join(dir, 'sessions', 'p', 's.jsonl'));
      expect(adapter.detect('/x')).toBe(true);
      const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [] });
      expect(recs).toHaveLength(3);
      fs.rmSync(dir, { recursive: true, force: true });
    });
    it('defaults to ~/.pi/agent/sessions when unset', () => {
      delete process.env.PI_CODING_AGENT_DIR;
      expect(typeof adapter.detect('/x')).toBe('boolean');
    });
  });

  describe('registry and pricing', () => {
    it('is off by default and opt-in via costs.adapters', () => {
      expect(enabledAdapters({}).map((a) => a.name)).not.toContain('pi');
      expect(enabledAdapters({ costs: { adapters: { pi: 'native' } } }).map((a) => a.name)).toContain('pi');
    });

    it('prices as computed-unverified and reportedCostUsd never overrides computed cost', async () => {
      const recs = await adapter.readSession(fx('session-normal.jsonl'), OPTS);
      const rows = priceRecords(recs, {}, { verified: false });
      const sonnet = rows.find((r) => r.model === 'claude-sonnet-4-6');
      expect(sonnet.source).toBe('computed-unverified');
      const expected = (160 * 3 + 580 * 3.75 + 500 * 0.3 + 550 * 15) / 1e6;
      expect(sonnet.costUsd).toBeCloseTo(expected, 8);
      expect(Math.abs(sonnet.costUsd - (0.0092 + 0.0059))).toBeGreaterThan(1e-4); // reported total is not used
    });
  });
});
