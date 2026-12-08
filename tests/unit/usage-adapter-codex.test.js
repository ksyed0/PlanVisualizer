'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/codex');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'codex');
const fx = (n) => path.join(FIX, n);
const OPTS = { sessionId: 'codex:s1', branch: 'feature/x', date: '2026-05-06' };
const tok = (input, cacheRead, output) => ({ input, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead, output });
const tokens = (recs) => recs.map((r) => r.tokens);

const mkTmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });

describe('codex usage adapter', () => {
  it('exposes the adapter contract (unverified)', () => {
    expect(adapter.name).toBe('codex');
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
      recs = await adapter.readSession(fx('rollout-normal.jsonl'), OPTS);
    });
    it('emits one record per token_count turn, ignoring null info', () => {
      expect(recs).toHaveLength(3);
      expect(recs.map((r) => r.model)).toEqual(['gpt-5.3-codex', 'gpt-5.3-codex', 'gpt-5.1-codex']);
    });
    it('subtracts cached input from input; output is used as-is (reasoning not added)', () => {
      // turn 1: input 1000 incl. 400 cached; output 200 already includes 50 reasoning
      expect(recs[0].tokens).toEqual(tok(600, 400, 200));
      expect(recs[1].tokens).toEqual(tok(500, 1000, 300));
      expect(recs[2].tokens).toEqual(tok(200, 0, 50));
    });
    it('fills canonical fields', () => {
      expect(recs[0]).toMatchObject({
        harness: 'codex',
        provider: 'openai',
        sessionId: 'codex:s1',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        measured: true,
        granularity: 'request',
        reportedCostUsd: null,
      });
    });
  });

  it('never lets cached input exceed input (clamped at zero)', async () => {
    const dir = mkTmp('codex-clamp-');
    try {
      const f = path.join(dir, 'rollout-x.jsonl');
      const info = { last_token_usage: { input_tokens: 5, cached_input_tokens: 9, output_tokens: 2 } };
      fs.writeFileSync(f, JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info } }));
      expect(tokens(await adapter.readSession(f, OPTS))).toEqual([tok(0, 9, 2)]);
    } finally {
      rm(dir);
    }
  });

  it('cache-heavy session keeps cacheRead separate from uncached input', async () => {
    const recs = await adapter.readSession(fx('rollout-cache-heavy.jsonl'), OPTS);
    expect(tokens(recs)).toEqual([tok(2000, 98000, 500), tok(1000, 100000, 600)]);
  });

  it('survives null / blank / malformed lines and null-info first event', async () => {
    const recs = await adapter.readSession(fx('rollout-null-first.jsonl'), OPTS);
    expect(tokens(recs)).toEqual([tok(70, 0, 9)]);
  });

  it('missing file / no path / directory -> one measured:false record', async () => {
    for (const p of [path.join(os.tmpdir(), 'no-such-codex.jsonl'), undefined, os.tmpdir()]) {
      const out = await adapter.readSession(p, OPTS);
      expect(out).toEqual([
        expect.objectContaining({ harness: 'codex', model: null, tokens: tok(0, 0, 0), measured: false }),
      ]);
    }
  });

  it('dedupes duplicated turns (repeated events and repeated cumulative totals)', async () => {
    const recs = await adapter.readSession(fx('rollout-duplicated-turns.jsonl'), OPTS);
    expect(tokens(recs)).toEqual([tok(60, 40, 20), tok(70, 40, 21)]);
  });

  describe('cumulative vs last usage never double counts', () => {
    it('differences consecutive cumulative totals when no per-turn usage exists', async () => {
      const recs = await adapter.readSession(fx('rollout-cumulative-only.jsonl'), OPTS);
      // the repeated 1800 total is skipped; the last delta is input 400 incl. 200 cached
      expect(tokens(recs)).toEqual([tok(800, 200, 100), tok(500, 300, 150), tok(200, 200, 50)]);
    });
    it('a turn reported both ways counts once; total-only events fill the gaps', async () => {
      const recs = await adapter.readSession(fx('rollout-mixed.jsonl'), OPTS);
      expect(tokens(recs)).toEqual([tok(800, 200, 100), tok(500, 300, 150), tok(500, 0, 80)]);
      const sum = recs.reduce((a, r) => a + r.tokens.input + r.tokens.cacheRead + r.tokens.output, 0);
      expect(sum).toBe(2300 + 330); // equals the final cumulative input + output
    });
    it('a cumulative counter that goes backwards restarts from the new total', async () => {
      const dir = mkTmp('codex-reset-');
      try {
        const f = path.join(dir, 'rollout-x.jsonl');
        const ev = (t) =>
          JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: t } } });
        fs.writeFileSync(
          f,
          [
            ev({ input_tokens: 100, cached_input_tokens: 0, output_tokens: 10 }),
            ev({ input_tokens: 30, cached_input_tokens: 0, output_tokens: 5 }),
          ].join('\n'),
        );
        expect(tokens(await adapter.readSession(f, OPTS))).toEqual([tok(100, 0, 10), tok(30, 0, 5)]);
      } finally {
        rm(dir);
      }
    });
  });

  it('skips events that are not token_count or carry no usage', async () => {
    const dir = mkTmp('codex-skip-');
    try {
      const f = path.join(dir, 'rollout-x.jsonl');
      const tc = (info) => JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info } });
      fs.writeFileSync(
        f,
        [
          JSON.stringify({ type: 'event_msg', payload: { type: 'agent_message', info: {} } }),
          JSON.stringify({ type: 'response_item', payload: {} }),
          JSON.stringify({ type: 'event_msg' }),
          tc('x'),
          tc({ last_token_usage: 'x', total_token_usage: 'y' }),
          tc({ last_token_usage: { input_tokens: 0, output_tokens: 0 } }),
          tc({ last_token_usage: { input_tokens: 2, output_tokens: 3 } }),
        ].join('\n'),
      );
      const out = await adapter.readSession(f, OPTS);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ provider: 'openai', model: null, tokens: tok(2, 0, 3) });
    } finally {
      rm(dir);
    }
  });

  describe('read() discovery', () => {
    let dir;
    const stage = (names) => {
      const sub = path.join(dir, '2026', '05', '06');
      fs.mkdirSync(sub, { recursive: true });
      for (const n of names) fs.copyFileSync(fx(n), path.join(sub, n));
    };
    beforeEach(() => {
      dir = mkTmp('codex-read-');
    });
    afterEach(() => rm(dir));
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

    it('reads dated sessions, namespaces ids codex:<native id>, uses git.branch from session_meta', async () => {
      stage(['rollout-normal.jsonl']);
      const { records, stats } = await run();
      expect(records).toHaveLength(3);
      expect(records[0]).toMatchObject({
        sessionId: 'codex:codex-sess-normal',
        branch: 'feature/example',
        date: '2026-05-06',
        model: 'gpt-5.3-codex',
      });
      expect(stats.sessions).toBe(1);
    });

    it('excludes sessions from another repo (counted)', async () => {
      stage(['rollout-other-repo.jsonl', 'rollout-normal.jsonl']);
      const { records, stats } = await run();
      expect(records.every((r) => r.sessionId === 'codex:codex-sess-normal')).toBe(true);
      expect(stats.skippedOtherRepo).toBe(1);
    });

    it('skips sessions with unknown branch (counted)', async () => {
      stage(['rollout-no-branch.jsonl']);
      const { records, stats } = await run();
      expect(records).toEqual([]);
      expect(stats.skippedNoBranch).toBe(1);
    });

    it('skips cwd-less files, non-rollout files and sessions older than sinceDate', async () => {
      stage(['rollout-normal.jsonl']);
      fs.writeFileSync(path.join(dir, '2026', '05', '06', 'rollout-empty.jsonl'), '');
      fs.writeFileSync(path.join(dir, '2026', '05', '06', 'other.jsonl'), '{}');
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
      const { records, stats } = await run({ sinceDate: '2026-06-01' });
      expect(records).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
    });

    it('takes cwd from turn_context when session_meta has none; falls back to file name and mtime', async () => {
      const f = path.join(dir, 'rollout-2026-05-06T10-00-00-abc.jsonl');
      fs.writeFileSync(
        f,
        [
          JSON.stringify({ type: 'session_meta', payload: { git: { branch: 'b1' } } }),
          JSON.stringify({ type: 'turn_context', payload: { cwd: '/example/repo', model: 'gpt-5' } }),
          JSON.stringify({
            type: 'event_msg',
            payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 1, output_tokens: 1 } } },
          }),
        ].join('\n'),
      );
      const { records } = await run({ sinceDate: undefined });
      expect(records[0]).toMatchObject({ sessionId: 'codex:rollout-2026-05-06T10-00-00-abc', branch: 'b1' });
      expect(records[0].date).toBe(new Date().toISOString().slice(0, 10));
    });

    it('returns [] when the sessions dir is missing', async () => {
      const { records } = await run({ sessionsDir: path.join(dir, 'nope') });
      expect(records).toEqual([]);
    });

    it('works without a stats object', async () => {
      stage(['rollout-normal.jsonl']);
      const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [], sessionsDir: dir });
      expect(recs).toHaveLength(3);
    });

    it('defaults the repo filter root to the repo containing process.cwd()', async () => {
      stage(['rollout-normal.jsonl']);
      const recs = await adapter.read({ worktrees: [], sessionsDir: dir });
      expect(recs).toEqual([]); // fixtures are /example/repo, not this checkout
    });
  });

  describe('replayed events in a forked session are skipped', () => {
    const meta = (id, ts) =>
      JSON.stringify({
        timestamp: ts,
        type: 'session_meta',
        payload: { id, timestamp: ts, cwd: '/example/repo', git: { branch: 'feature/x' } },
      });
    const ctx = JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-5.3-codex' } });
    const turn = (ts, total, last) =>
      JSON.stringify({
        timestamp: ts,
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: { total_token_usage: total, ...(last ? { last_token_usage: last } : {}) },
        },
      });
    const u = (i, o) => ({ input_tokens: i, cached_input_tokens: 0, output_tokens: o });
    const original = [
      meta('orig', '2026-05-06T10:00:00.000Z'),
      ctx,
      turn('2026-05-06T10:01:00.000Z', u(10, 1), u(10, 1)),
      turn('2026-05-06T10:02:00.000Z', u(30, 3), u(20, 2)),
    ].join('\n');
    const fork = [
      meta('fork', '2026-05-06T11:00:00.000Z'),
      ctx,
      turn('2026-05-06T10:01:00.000Z', u(10, 1), u(10, 1)),
      turn('2026-05-06T10:02:00.000Z', u(30, 3), u(20, 2)),
      turn('2026-05-06T11:05:00.000Z', u(80, 8), u(50, 5)),
    ].join('\n');
    // cumulative-only variant: the fork's first new delta must still be relative to replayed totals
    const forkCum = [
      meta('fork', '2026-05-06T11:00:00.000Z'),
      ctx,
      turn('2026-05-06T10:01:00.000Z', u(10, 1)),
      turn('2026-05-06T10:02:00.000Z', u(30, 3)),
      turn('2026-05-06T11:05:00.000Z', u(80, 8)),
    ].join('\n');

    it.each([
      ['per-turn usage', fork],
      ['cumulative-only', forkCum],
    ])('fork (%s) contributes only its new turn, whatever the listing order', async (_n, forkText) => {
      for (const [origName, forkName] of [
        ['rollout-a.jsonl', 'rollout-z.jsonl'],
        ['rollout-z.jsonl', 'rollout-a.jsonl'],
      ]) {
        const dir = mkTmp('codex-fork-');
        try {
          fs.writeFileSync(path.join(dir, origName), original);
          fs.writeFileSync(path.join(dir, forkName), forkText);
          const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [], sessionsDir: dir });
          expect(recs.map((r) => [r.sessionId, r.tokens.input, r.tokens.output])).toEqual([
            ['codex:orig', 10, 1],
            ['codex:orig', 20, 2],
            ['codex:fork', 50, 5],
          ]);
        } finally {
          rm(dir);
        }
      }
    });

    it.each([
      [
        'per-turn usage',
        [
          turn('2026-05-06T10:01:00.000Z', u(10, 1), u(10, 1)),
          turn('2026-05-06T10:02:00.000Z', u(30, 3), u(20, 2)),
          turn('2026-05-07T09:05:00.000Z', u(80, 8), u(50, 5)),
        ],
      ],
      [
        'cumulative-only',
        [
          turn('2026-05-06T10:01:00.000Z', u(10, 1)),
          turn('2026-05-06T10:02:00.000Z', u(30, 3)),
          turn('2026-05-07T09:05:00.000Z', u(80, 8)),
        ],
      ],
    ])('pre-window parent still seeds the dedupe (%s): windowed fork counts only its new turn', async (_n, lines) => {
      const windowFork = [meta('fork', '2026-05-07T09:00:00.000Z'), ctx, ...lines].join('\n');
      const dir = mkTmp('codex-fork-');
      try {
        fs.writeFileSync(path.join(dir, 'rollout-a.jsonl'), original);
        fs.writeFileSync(path.join(dir, 'rollout-z.jsonl'), windowFork);
        const base = { repoRoot: '/example/repo', worktrees: [], sessionsDir: dir };
        const unwindowed = await adapter.read(base);
        const stats = {};
        const windowed = await adapter.read({ ...base, sinceDate: '2026-05-07', stats });
        const forkOnly = unwindowed.filter((r) => r.sessionId === 'codex:fork');
        expect(forkOnly.map((r) => [r.tokens.input, r.tokens.output])).toEqual([[50, 5]]);
        expect(windowed).toEqual(forkOnly);
        expect(stats.sessions).toBe(1);
      } finally {
        rm(dir);
      }
    });

    it('pre-window out-of-repo sessions never seed the dedupe', async () => {
      const dir = mkTmp('codex-fork-');
      try {
        fs.writeFileSync(
          path.join(dir, 'rollout-a.jsonl'),
          original.replace('/example/repo', '/other/repo').replace('orig', 'foreign'),
        );
        fs.writeFileSync(
          path.join(dir, 'rollout-b.jsonl'),
          [meta('mine', '2026-05-07T09:00:00.000Z'), ctx, turn('2026-05-06T10:01:00.000Z', u(10, 1), u(10, 1))].join(
            '\n',
          ),
        );
        const recs = await adapter.read({
          repoRoot: '/example/repo',
          worktrees: [],
          sessionsDir: dir,
          sinceDate: '2026-05-07',
        });
        expect(recs.map((r) => [r.sessionId, r.tokens.input])).toEqual([['codex:mine', 10]]);
      } finally {
        rm(dir);
      }
    });

    it('unrelated sessions with different timestamps both keep their turns', async () => {
      const dir = mkTmp('codex-fork-');
      try {
        fs.writeFileSync(path.join(dir, 'rollout-a.jsonl'), original);
        fs.writeFileSync(
          path.join(dir, 'rollout-b.jsonl'),
          [meta('two', '2026-05-07T10:00:00.000Z'), turn('2026-05-07T10:01:00.000Z', u(10, 1), u(10, 1))].join('\n'),
        );
        const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [], sessionsDir: dir });
        expect(recs.map((r) => r.sessionId)).toEqual(['codex:orig', 'codex:orig', 'codex:two']);
      } finally {
        rm(dir);
      }
    });

    it('same start time: file name breaks the tie deterministically', async () => {
      const dir = mkTmp('codex-fork-');
      try {
        fs.writeFileSync(path.join(dir, 'rollout-b.jsonl'), original.replace('orig', 'second'));
        fs.writeFileSync(path.join(dir, 'rollout-a.jsonl'), original.replace('orig', 'first'));
        const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [], sessionsDir: dir });
        expect(recs.map((r) => r.sessionId)).toEqual(['codex:first', 'codex:first']);
      } finally {
        rm(dir);
      }
    });
  });

  describe('detect / env override', () => {
    const saved = process.env.CODEX_HOME;
    afterEach(() => {
      if (saved === undefined) delete process.env.CODEX_HOME;
      else process.env.CODEX_HOME = saved;
    });
    it('uses <CODEX_HOME>/sessions', async () => {
      const dir = mkTmp('codex-detect-');
      try {
        process.env.CODEX_HOME = dir;
        expect(adapter.detect('/x')).toBe(false);
        const sub = path.join(dir, 'sessions', '2026', '05', '06');
        fs.mkdirSync(sub, { recursive: true });
        fs.copyFileSync(fx('rollout-normal.jsonl'), path.join(sub, 'rollout-normal.jsonl'));
        expect(adapter.detect('/x')).toBe(true);
        const recs = await adapter.read({ repoRoot: '/example/repo', worktrees: [] });
        expect(recs).toHaveLength(3);
      } finally {
        rm(dir);
      }
    });
    it('defaults to ~/.codex/sessions (under the mocked home dir) when unset', () => {
      delete process.env.CODEX_HOME;
      const home = mkTmp('codex-home-');
      const spy = jest.spyOn(os, 'homedir').mockReturnValue(home);
      try {
        expect(adapter.detect('/x')).toBe(false);
        fs.mkdirSync(path.join(home, '.codex', 'sessions'), { recursive: true });
        expect(adapter.detect('/x')).toBe(true);
      } finally {
        spy.mockRestore();
        rm(home);
      }
    });
  });

  describe('registry and pricing', () => {
    it('is off by default and opt-in via costs.adapters', () => {
      expect(enabledAdapters({}).map((a) => a.name)).not.toContain('codex');
      expect(enabledAdapters({ costs: { adapters: { codex: 'native' } } }).map((a) => a.name)).toContain('codex');
    });

    it('prices a real default-rates model as computed-unverified (cached input at the cacheRead rate)', async () => {
      const rate = require('../../tools/lib/default-rates.json').models['gpt-5.3-codex'];
      const recs = await adapter.readSession(fx('rollout-normal.jsonl'), OPTS);
      const rows = priceRecords(recs, {}, { verified: false });
      const first = rows.find((r) => r.model === 'gpt-5.3-codex');
      expect(first.source).toBe('computed-unverified');
      // turns 1+2: input 600+500, cacheRead 400+1000, output 200+300
      expect(first.costUsd).toBeCloseTo((1100 * rate.input + 1400 * rate.cacheRead + 500 * rate.output) / 1e6, 10);
    });

    it('a model id missing from the rates table prices as fallback', async () => {
      const recs = await adapter.readSession(fx('rollout-normal.jsonl'), OPTS);
      const rows = priceRecords(recs, {}, { verified: false });
      expect(rows.find((r) => r.model === 'gpt-5.1-codex').source).toBe('fallback');
    });
  });
});
