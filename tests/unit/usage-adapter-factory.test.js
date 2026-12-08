'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/factory');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'factory', 'sessions');
const REPO = '/example/repo';
const OPTS = { sessionId: 'factory:s1', branch: 'feature/x', date: '2026-05-06' };
const tok = (input, cacheWrite5m, cacheRead, output) => ({ input, cacheWrite5m, cacheWrite1h: 0, cacheRead, output });

const mkTmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const fx = (id) => path.join(FIX, `${id}.settings.json`);
/** Copy fixture sessions into a temp sessions dir. */
function stage(dir, ...ids) {
  for (const id of ids) fs.copyFileSync(fx(id), path.join(dir, `${id}.settings.json`));
}
const put = (dir, name, obj) =>
  fs.writeFileSync(path.join(dir, `${name}.settings.json`), typeof obj === 'string' ? obj : JSON.stringify(obj));
const sess = (id, o = {}) => ({
  sessionId: id,
  cwd: REPO,
  gitBranch: 'feature/x',
  model: 'claude-sonnet-4-6',
  startedAt: '2026-05-06T10:00:00.000Z',
  tokenUsage: { inputTokens: 10, outputTokens: 5 },
  ...o,
});
const run = (dir, extra = {}) => adapter.read({ repoRoot: REPO, worktrees: [], sessionsDir: dir, ...extra });

let tmp;
beforeEach(() => {
  tmp = mkTmp('pv-factory-');
});
afterEach(() => {
  jest.restoreAllMocks();
  rm(tmp);
});

describe('factory usage adapter', () => {
  it('exposes the adapter contract (unverified, off by default, registered)', () => {
    expect(adapter.name).toBe('factory');
    expect(adapter.verified).toBe(false);
    expect(typeof adapter.detect).toBe('function');
    expect(typeof adapter.readSession).toBe('function');
    expect(typeof adapter.read).toBe('function');
    expect(enabledAdapters({}).map((a) => a.name)).not.toContain('factory');
    expect(enabledAdapters({ costs: { adapters: { factory: 'native' } } }).map((a) => a.name)).toContain('factory');
  });

  it('every fixture carries a SYNTHETIC marker (first key)', () => {
    const files = fs.readdirSync(FIX).filter((f) => f.endsWith('.settings.json'));
    expect(files.length).toBeGreaterThan(8);
    for (const f of files) {
      const doc = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
      expect(doc._synthetic).toBe(true);
      expect(Object.keys(doc)[0]).toBe('_synthetic');
    }
  });

  describe('normal session', () => {
    let recs;
    beforeAll(async () => {
      recs = await adapter.readSession(fx('factory_normal'), OPTS);
    });
    it('emits one session-granularity record (settings.json holds only running totals)', () => {
      expect(recs).toHaveLength(1);
      expect(recs[0].granularity).toBe('session');
    });
    it('maps input / cache write / cache read / output straight across', () => {
      expect(recs[0].tokens).toEqual(tok(1000, 200, 500, 400));
    });
    it('fills canonical fields (provider derived from the model id)', () => {
      expect(recs[0]).toMatchObject({
        harness: 'factory',
        sessionId: 'factory:s1',
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        reportedCostUsd: null,
        measured: true,
      });
    });
  });

  it('cache-heavy session keeps cache buckets separate from uncached input', async () => {
    const [r] = await adapter.readSession(fx('factory_cache_heavy'), OPTS);
    expect(r.tokens).toEqual(tok(50, 3000, 90000, 100));
  });

  describe('provider is derived from the model id', () => {
    it.each([
      ['claude-opus-4-8', 'anthropic'],
      ['gpt-5.4', 'openai'],
      ['o3-mini', 'openai'],
      ['gemini-3.1-pro-preview', 'google'],
      ['grok-code-fast-1', 'xai'],
      ['glm-4.6', 'unknown'],
    ])('%s -> %s', async (model, provider) => {
      put(tmp, 's', sess('s', { model }));
      const [r] = await adapter.readSession(path.join(tmp, 's.settings.json'), OPTS);
      expect(r.provider).toBe(provider);
    });

    it('an explicit provider field wins', async () => {
      put(tmp, 's', sess('s', { model: 'glm-4.6', provider: 'zhipu' }));
      const [r] = await adapter.readSession(path.join(tmp, 's.settings.json'), OPTS);
      expect(r.provider).toBe('zhipu');
    });
  });

  describe('credits are not USD', () => {
    it('never copies credits (or any cost-like field) into reportedCostUsd', async () => {
      const [r] = await adapter.readSession(fx('factory_credits'), OPTS);
      expect(r.reportedCostUsd).toBeNull();
      expect(r.tokens).toEqual(tok(100, 0, 0, 50));
      put(tmp, 'c', sess('c', { cost: 3.2, costUsd: 3.2, cost_usd: 3.2, credits: 9, totalCredits: 9 }));
      const [r2] = await adapter.readSession(path.join(tmp, 'c.settings.json'), OPTS);
      expect(r2.reportedCostUsd).toBeNull();
    });
  });

  describe('null / empty / malformed input', () => {
    it('null tokenUsage and no token fields emit no usage records', async () => {
      expect(await adapter.readSession(fx('factory_empty'), OPTS)).toEqual([]);
      put(tmp, 'e', sess('e', { tokenUsage: undefined }));
      expect(await adapter.readSession(path.join(tmp, 'e.settings.json'), OPTS)).toEqual([]);
      put(tmp, 'z', sess('z', { tokenUsage: { inputTokens: 0, outputTokens: 0 } }));
      expect(await adapter.readSession(path.join(tmp, 'z.settings.json'), OPTS)).toEqual([]);
    });

    it('a JSON null / array / scalar / malformed file is one measured:false record', async () => {
      for (const [i, text] of ['null', '[1]', '7', '{oops', ''].entries()) {
        put(tmp, `m${i}`, text);
        const recs = await adapter.readSession(path.join(tmp, `m${i}.settings.json`), OPTS);
        expect(recs).toHaveLength(1);
        expect(recs[0]).toMatchObject({ measured: false, granularity: 'session', reportedCostUsd: null });
      }
    });

    it('missing file / no path / a directory -> one measured:false record', async () => {
      for (const f of [path.join(tmp, 'nope.settings.json'), undefined, tmp]) {
        const recs = await adapter.readSession(f, OPTS);
        expect(recs).toHaveLength(1);
        expect(recs[0]).toMatchObject({
          measured: false,
          harness: 'factory',
          sessionId: 'factory:s1',
          granularity: 'session',
          model: null,
        });
        expect(recs[0].tokens).toEqual(tok(0, 0, 0, 0));
      }
    });

    it('tolerates non-numeric, negative and NaN token fields (treated as 0)', async () => {
      put(
        tmp,
        'b',
        sess('b', {
          tokenUsage: { inputTokens: 'x', outputTokens: -5, cacheReadTokens: null, cacheCreationTokens: 7 },
        }),
      );
      const [r] = await adapter.readSession(path.join(tmp, 'b.settings.json'), OPTS);
      expect(r.tokens).toEqual(tok(0, 7, 0, 0));
    });

    it('defaults the date to today when none is given', async () => {
      put(tmp, 's', sess('s'));
      const [r] = await adapter.readSession(path.join(tmp, 's.settings.json'), { sessionId: 'factory:s' });
      expect(r.date).toBe(new Date().toISOString().slice(0, 10));
    });
  });

  describe('read() discovery', () => {
    it('reads the normal session end to end with the id namespaced', async () => {
      const dir = mkTmp('pv-factory-r-');
      try {
        stage(dir, 'factory_normal');
        const stats = {};
        const recs = await run(dir, { stats });
        expect(recs).toHaveLength(1);
        expect(recs[0]).toMatchObject({
          sessionId: 'factory:factory_normal',
          branch: 'feature/example',
          date: '2026-05-06',
          granularity: 'session',
          tokens: tok(1000, 200, 500, 400),
        });
        expect(stats).toMatchObject({ sessions: 1, skippedNoBranch: 0, skippedOtherRepo: 0, skippedNoCwd: 0 });
      } finally {
        rm(dir);
      }
    });

    it('falls back to the file name for the session id and ignores non-settings files', async () => {
      const s = sess('x');
      delete s.sessionId;
      put(tmp, 'abc-123', s);
      fs.writeFileSync(path.join(tmp, 'abc-123.jsonl'), '{"not":"settings"}\n');
      fs.writeFileSync(path.join(tmp, 'notes.txt'), 'hi');
      fs.mkdirSync(path.join(tmp, 'sub.settings.json'));
      const recs = await run(tmp);
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:abc-123']);
    });

    it('excludes sessions of another repo (repo-filter exclusion)', async () => {
      stage(tmp, 'factory_normal', 'factory_other_repo');
      const stats = {};
      const recs = await run(tmp, { stats });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:factory_normal']);
      expect(stats.skippedOtherRepo).toBe(1);
    });

    it('includes sessions run in a worktree of this repo', async () => {
      put(tmp, 'w', sess('w', { cwd: '/example/repo-wt/feature-x' }));
      const recs = await run(tmp, { worktrees: ['/example/repo', '/example/repo-wt/feature-x'] });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:w']);
    });

    it('skips a session with an unknown branch (branch-unknown skip), also HEAD / empty', async () => {
      stage(tmp, 'factory_normal', 'factory_no_branch');
      put(tmp, 'head', sess('head', { gitBranch: 'HEAD' }));
      put(tmp, 'blank', sess('blank', { gitBranch: '' }));
      const stats = {};
      const recs = await run(tmp, { stats });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:factory_normal']);
      expect(stats.skippedNoBranch).toBe(3);
    });

    it('accepts branch / git_branch aliases', async () => {
      put(tmp, 'a', sess('a', { gitBranch: undefined, branch: 'feat/a' }));
      put(tmp, 'b', sess('b', { gitBranch: undefined, git_branch: 'feat/b' }));
      const recs = await run(tmp);
      expect(recs.map((r) => r.branch).sort()).toEqual(['feat/a', 'feat/b']);
    });

    it('skips a session without a cwd (cannot be attributed to the repo)', async () => {
      put(tmp, 'n', sess('n', { cwd: undefined }));
      const stats = {};
      expect(await run(tmp, { stats })).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
    });

    it('malformed / null files are skipped with a warning; good files still read', async () => {
      stage(tmp, 'factory_normal');
      put(tmp, 'bad', '{oops');
      put(tmp, 'nul', 'null');
      const warnings = [];
      const stats = {};
      const recs = await run(tmp, { warnings, stats });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:factory_normal']);
      expect(warnings).toHaveLength(2);
      expect(warnings[0]).toMatch(/factory: could not parse .*bad\.settings\.json/);
      expect(stats.warnings).toEqual(warnings);
    });

    it('a missing sessions directory yields no records', async () => {
      expect(await run(path.join(tmp, 'absent'))).toEqual([]);
    });

    it('honours sinceDate (sessions starting before it are not emitted)', async () => {
      stage(tmp, 'factory_normal', 'factory_parent');
      const recs = await run(tmp, { sinceDate: '2026-05-01' });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:factory_normal']);
    });

    it('uses the file mtime when the session carries no start time', async () => {
      put(tmp, 'm', sess('m', { startedAt: undefined }));
      const t = new Date('2026-03-04T05:06:07Z');
      fs.utimesSync(path.join(tmp, 'm.settings.json'), t, t);
      const [r] = await run(tmp);
      expect(r.date).toBe('2026-03-04');
    });

    it('rounds fractional token counts to integers', async () => {
      put(tmp, 'f', sess('f', { tokenUsage: { inputTokens: 10.6, outputTokens: 5.4, cacheReadTokens: 2.5 } }));
      const [r] = await run(tmp);
      expect(r.tokens).toMatchObject({ input: 11, output: 5, cacheRead: 3 });
    });

    it.each([[1e20], [-1e20], ['9999999999-99-99']])(
      'an out-of-range startedAt %p never throws and falls back to the file mtime',
      async (bad) => {
        put(tmp, 'b', sess('b', { startedAt: bad }));
        const t = new Date('2026-03-04T05:06:07Z');
        fs.utimesSync(path.join(tmp, 'b.settings.json'), t, t);
        const [r] = await run(tmp);
        expect(r.date).toBe('2026-03-04');
      },
    );

    it('treats an epoch-seconds startedAt (< 1e11) as seconds', async () => {
      put(tmp, 's', sess('s', { startedAt: Date.parse('2026-02-03T10:00:00Z') / 1000 }));
      const [r] = await run(tmp);
      expect(r.date).toBe('2026-02-03');
    });

    it('accepts an epoch-ms start time and startTime/created_at aliases', async () => {
      put(tmp, 'e', sess('e', { startedAt: Date.parse('2026-02-03T10:00:00Z') }));
      put(tmp, 'c', sess('c', { startedAt: undefined, created_at: '2026-02-04T10:00:00Z' }));
      const recs = await run(tmp);
      expect(Object.fromEntries(recs.map((r) => [r.sessionId, r.date]))).toEqual({
        'factory:e': '2026-02-03',
        'factory:c': '2026-02-04',
      });
    });

    it('defaults the repo root to the git toplevel of process.cwd() when none is given', async () => {
      put(tmp, 'x', sess('x', { cwd: '/definitely/not/this/repo' }));
      const stats = {};
      expect(await adapter.read({ sessionsDir: tmp, stats })).toEqual([]);
      expect(stats.skippedOtherRepo).toBe(1);
    });
  });

  describe('duplicated session across files / running totals', () => {
    it('keeps the larger running total, never the sum, whatever the file order', async () => {
      stage(tmp, 'factory_dup_a', 'factory_dup_b');
      const recs = await run(tmp);
      expect(recs).toHaveLength(1);
      expect(recs[0].sessionId).toBe('factory:factory_dup');
      expect(recs[0].tokens).toEqual(tok(300, 0, 150, 90));
    });

    it('is deterministic when totals tie (lexicographically first file wins)', async () => {
      put(tmp, 'b', sess('t', { model: 'claude-opus-4-8' }));
      put(tmp, 'a', sess('t', { model: 'claude-sonnet-4-6' }));
      const recs = await run(tmp);
      expect(recs).toHaveLength(1);
      expect(recs[0].model).toBe('claude-sonnet-4-6');
    });

    it('counts the stats session once', async () => {
      stage(tmp, 'factory_dup_a', 'factory_dup_b');
      const stats = {};
      await run(tmp, { stats });
      expect(stats.sessions).toBe(1);
    });
  });

  describe('resumed / forked sessions do not double count the parent (assumed parentSessionId marker)', () => {
    it('subtracts the parent totals from a fork whose totals inherit them', async () => {
      stage(tmp, 'factory_parent', 'factory_fork');
      const recs = await run(tmp);
      const by = Object.fromEntries(recs.map((r) => [r.sessionId, r.tokens]));
      expect(by['factory:factory_parent']).toEqual(tok(1000, 0, 400, 200));
      expect(by['factory:factory_fork']).toEqual(tok(500, 0, 300, 150));
    });

    it('a pre-sinceDate parent is not emitted but still seeds the fork dedupe', async () => {
      stage(tmp, 'factory_parent', 'factory_fork');
      const recs = await run(tmp, { sinceDate: '2026-05-01' });
      expect(recs.map((r) => r.sessionId)).toEqual(['factory:factory_fork']);
      expect(recs[0].tokens).toEqual(tok(500, 0, 300, 150));
    });

    it('a parent that belongs to another repo or has no branch still seeds the dedupe', async () => {
      put(tmp, 'p', sess('p', { cwd: '/example/other-repo', tokenUsage: { inputTokens: 100, outputTokens: 10 } }));
      put(tmp, 'f', sess('f', { parentSessionId: 'p', tokenUsage: { inputTokens: 130, outputTokens: 25 } }));
      const recs = await run(tmp);
      expect(recs).toHaveLength(1);
      expect(recs[0].tokens).toEqual(tok(30, 0, 0, 15));
    });

    it('never goes below zero per bucket and drops a fully inherited fork', async () => {
      put(tmp, 'p', sess('p', { tokenUsage: { inputTokens: 100, outputTokens: 10 } }));
      put(tmp, 'f', sess('f', { parentSessionId: 'p', tokenUsage: { inputTokens: 100, outputTokens: 4 } }));
      expect(await run(tmp)).toHaveLength(1);
      put(tmp, 'g', sess('g', { parent_session_id: 'p', tokenUsage: { inputTokens: 120, outputTokens: 4 } }));
      const recs = await run(tmp);
      expect(recs.find((r) => r.sessionId === 'factory:g').tokens).toEqual(tok(20, 0, 0, 0));
    });

    it('an unknown parent leaves the totals untouched', async () => {
      put(tmp, 'f', sess('f', { parentSessionId: 'ghost' }));
      const [r] = await run(tmp);
      expect(r.tokens).toEqual(tok(10, 0, 0, 5));
    });
  });

  describe('detect / sessions dir', () => {
    it('detect() looks at ~/.factory/sessions via os.homedir', () => {
      const home = mkTmp('pv-factory-home-');
      try {
        jest.spyOn(os, 'homedir').mockReturnValue(home);
        expect(adapter.detect()).toBe(false);
        fs.mkdirSync(path.join(home, '.factory', 'sessions'), { recursive: true });
        expect(adapter.detect()).toBe(true);
      } finally {
        rm(home);
      }
    });

    it('read() defaults to ~/.factory/sessions (os.homedir mocked, never the real home)', async () => {
      const home = mkTmp('pv-factory-home-');
      try {
        jest.spyOn(os, 'homedir').mockReturnValue(home);
        fs.mkdirSync(path.join(home, '.factory', 'sessions'), { recursive: true });
        put(path.join(home, '.factory', 'sessions'), 'h', sess('h'));
        const recs = await adapter.read({ repoRoot: REPO, worktrees: [] });
        expect(recs.map((r) => r.sessionId)).toEqual(['factory:h']);
      } finally {
        rm(home);
      }
    });
  });

  describe('pricing', () => {
    it('prices a default-rates model as computed-approx (session granularity) with literal figures', async () => {
      const recs = await adapter.readSession(fx('factory_normal'), OPTS);
      const [row] = priceRecords(recs, {}, { verified: false });
      // claude-sonnet-4-6: 1000 in * $3/M + 200 cacheWrite5m * $3.75/M + 500 cacheRead * $0.30/M
      // + 400 out * $15/M = 0.003 + 0.00075 + 0.00015 + 0.006 = $0.0099
      expect(row.costUsd).toBeCloseTo(0.0099, 10);
      expect(row.source).toBe('computed-approx');
      expect(row.provider).toBe('anthropic');
      expect(row.harness).toBe('factory');
    });

    it('a cache-heavy session prices literally (no long-context tier on session totals)', async () => {
      const recs = await adapter.readSession(fx('factory_cache_heavy'), OPTS);
      const [row] = priceRecords(recs, {}, { verified: false });
      // 50*3 + 3000*3.75 + 90000*0.3 + 100*15 = 150 + 11250 + 27000 + 1500 = 39900 / 1e6
      expect(row.costUsd).toBeCloseTo(0.0399, 10);
      expect(row.source).toBe('computed-approx');
    });

    it('a model id missing from the rates table prices as fallback', async () => {
      put(tmp, 'u', sess('u', { model: 'factory-custom-droid-model' }));
      const recs = await adapter.readSession(path.join(tmp, 'u.settings.json'), OPTS);
      const [row] = priceRecords(recs, {}, { verified: false });
      expect(row.source).toBe('fallback');
    });

    it('an unmeasured (missing file) session prices as unmeasured, $0', async () => {
      const recs = await adapter.readSession(path.join(tmp, 'no-such.settings.json'), OPTS);
      const [row] = priceRecords(recs, {}, { verified: false });
      expect(row).toMatchObject({ costUsd: 0, source: 'unmeasured' });
    });
  });
});
