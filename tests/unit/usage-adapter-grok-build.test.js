'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/grok-build');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'grok-build', 'sessions');
const REPO = '/example/repo';
const OPTS = { sessionId: 'grok-build:s1', branch: 'feature/x', date: '2026-05-06' };
const tok = (input, cacheRead, output) => ({ input, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead, output });
const tokens = (recs) => recs.map((r) => r.tokens);

const mkTmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });

/** Path of a fixture session's signals.json (fixtures are grouped by encoded cwd dir). */
function fxSignals(id) {
  for (const cwdDir of fs.readdirSync(FIX)) {
    const f = path.join(FIX, cwdDir, id, 'signals.json');
    if (fs.existsSync(f)) return f;
  }
  throw new Error(`no fixture ${id}`);
}
/** Copy fixture sessions into a temp sessions dir. */
function stage(dir, ...ids) {
  for (const id of ids) {
    const dest = path.join(dir, '-example-repo', id);
    fs.mkdirSync(dest, { recursive: true });
    fs.copyFileSync(fxSignals(id), path.join(dest, 'signals.json'));
  }
}
const put = (dir, id, obj, cwdDir = '-example-repo') => {
  const d = path.join(dir, cwdDir, id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'signals.json'), typeof obj === 'string' ? obj : JSON.stringify(obj));
};
const sig = (id, o = {}) => ({
  session_id: id,
  cwd: REPO,
  git_branch: 'feature/x',
  model: 'grok-code-fast-1',
  started_at: '2026-05-06T10:00:00.000Z',
  usage: { input_tokens: 10, output_tokens: 5 },
  ...o,
});

/** `grok` binary absent from PATH: never runs a real binary. */
const noCli = () => {
  const e = new Error('spawn grok ENOENT');
  e.code = 'ENOENT';
  throw e;
};
const run = (dir, extra = {}) =>
  adapter.read({ repoRoot: REPO, worktrees: [], sessionsDir: dir, exec: noCli, ...extra });

describe('grok-build usage adapter', () => {
  it('exposes the adapter contract (unverified, off by default, registered)', () => {
    expect(adapter.name).toBe('grok-build');
    expect(adapter.verified).toBe(false);
    expect(typeof adapter.detect).toBe('function');
    expect(typeof adapter.readSession).toBe('function');
    expect(typeof adapter.read).toBe('function');
    expect(enabledAdapters({}).map((a) => a.name)).not.toContain('grok-build');
    expect(enabledAdapters({ costs: { adapters: { 'grok-build': 'native' } } }).map((a) => a.name)).toContain(
      'grok-build',
    );
  });

  it('every fixture signals.json carries a SYNTHETIC marker (first key)', () => {
    let n = 0;
    for (const cwdDir of fs.readdirSync(FIX)) {
      for (const id of fs.readdirSync(path.join(FIX, cwdDir))) {
        const text = fs.readFileSync(path.join(FIX, cwdDir, id, 'signals.json'), 'utf8');
        expect(JSON.parse(text)._synthetic).toBe(true);
        expect(Object.keys(JSON.parse(text))[0]).toBe('_synthetic');
        n++;
      }
    }
    expect(n).toBeGreaterThan(8);
  });

  describe('normal session', () => {
    let recs;
    beforeAll(async () => {
      recs = await adapter.readSession(fxSignals('grok_normal'), OPTS);
    });
    it('emits one session-granularity record (signals.json has only session totals)', () => {
      expect(recs).toHaveLength(1);
      expect(recs[0].granularity).toBe('session');
    });
    it('subtracts cached input from input, and adds reasoning to output', () => {
      expect(recs[0].tokens).toEqual(tok(1000, 500, 400));
    });
    it('fills canonical fields', () => {
      expect(recs[0]).toMatchObject({
        harness: 'grok-build',
        sessionId: 'grok-build:s1',
        provider: 'xai',
        model: 'grok-code-fast-1',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        reportedCostUsd: null,
        measured: true,
      });
    });
  });

  it('cache-heavy session keeps cacheRead separate from uncached input', async () => {
    const recs = await adapter.readSession(fxSignals('grok_cache_heavy'), OPTS);
    expect(tokens(recs)).toEqual([tok(2000, 98000, 600)]);
  });

  it('cached tokens larger than input never make input negative', async () => {
    const dir = mkTmp('grok-neg-');
    try {
      put(dir, 's', sig('s', { usage: { input_tokens: 5, cached_input_tokens: 50, output_tokens: 1 } }));
      const recs = await adapter.readSession(path.join(dir, '-example-repo', 's', 'signals.json'), OPTS);
      expect(tokens(recs)).toEqual([tok(0, 50, 1)]);
    } finally {
      rm(dir);
    }
  });

  it('carries a positive cost_usd as reportedCostUsd; 0 / bad values leave it null', async () => {
    const dir = mkTmp('grok-cost-');
    try {
      const ids = [
        ['a', 0.0123],
        ['b', 0],
        ['c', 'x'],
        ['d', -1],
      ];
      for (const [id, c] of ids) put(dir, id, sig(id, { cost_usd: c }));
      const out = [];
      for (const [id] of ids) {
        const [r] = await adapter.readSession(path.join(dir, '-example-repo', id, 'signals.json'), OPTS);
        out.push(r.reportedCostUsd);
      }
      expect(out).toEqual([0.0123, null, null, null]);
    } finally {
      rm(dir);
    }
  });

  describe('null / empty / malformed input', () => {
    it('skips null, empty and usage-less turns; counts the real turn', async () => {
      const recs = await adapter.readSession(fxSignals('grok_null_first'), OPTS);
      expect(tokens(recs)).toEqual([tok(500, 200, 90)]);
    });

    it('a valid file with no usage emits nothing; null / array / garbage files are unmeasured', async () => {
      const dir = mkTmp('grok-bad-');
      try {
        put(dir, 'empty', { session_id: 'empty' });
        put(dir, 'nul', 'null');
        put(dir, 'arr', '[1,2]');
        put(dir, 'bad', '{not json');
        put(dir, 'neg', sig('neg', { usage: { input_tokens: 'x', output_tokens: -3 } }));
        const rs = (id) => adapter.readSession(path.join(dir, '-example-repo', id, 'signals.json'), OPTS);
        expect(await rs('empty')).toEqual([]);
        expect(await rs('neg')).toEqual([]);
        for (const id of ['nul', 'arr', 'bad']) {
          expect(await rs(id)).toEqual([expect.objectContaining({ measured: false })]);
        }
      } finally {
        rm(dir);
      }
    });
  });

  it('missing file / no path / a directory -> one measured:false record', async () => {
    for (const p of [path.join(os.tmpdir(), 'no-such-grok-signals.json'), undefined, os.tmpdir()]) {
      const out = await adapter.readSession(p, OPTS);
      expect(out).toEqual([
        expect.objectContaining({
          harness: 'grok-build',
          provider: 'xai',
          model: null,
          granularity: 'session',
          tokens: tok(0, 0, 0),
          measured: false,
        }),
      ]);
    }
  });

  it('dedupes duplicated turns (same turn id twice in one session)', async () => {
    const recs = await adapter.readSession(fxSignals('grok_duplicated'), OPTS);
    expect(tokens(recs)).toEqual([tok(130, 40, 41)]);
  });

  it('killed mid-turn: counts completed turns only (incomplete turns ignored, even with partial usage)', async () => {
    const recs = await adapter.readSession(fxSignals('grok_killed'), OPTS);
    expect(tokens(recs)).toEqual([tok(1000, 100, 110)]);
    expect(recs[0].measured).toBe(true);
  });

  it('turns with their own model produce one record per model', async () => {
    const dir = mkTmp('grok-mm-');
    try {
      put(
        dir,
        'm',
        sig('m', {
          usage: undefined,
          turns: [
            { id: 'a', usage: { input_tokens: 10, output_tokens: 1 } },
            { id: 'b', model: 'grok-4', usage: { input_tokens: 20, output_tokens: 2 } },
            { id: 'c', usage: { input_tokens: 30, output_tokens: 3 } },
          ],
        }),
      );
      const recs = await adapter.readSession(path.join(dir, '-example-repo', 'm', 'signals.json'), OPTS);
      expect(recs.map((r) => [r.model, r.tokens.input, r.tokens.output])).toEqual([
        ['grok-code-fast-1', 40, 4],
        ['grok-4', 20, 2],
      ]);
    } finally {
      rm(dir);
    }
  });

  describe('read() discovery', () => {
    let dir;
    beforeEach(() => {
      dir = mkTmp('grok-read-');
    });
    afterEach(() => rm(dir));

    it('reads signals.json, namespaces ids grok-build:<id>, takes branch and date from the file', async () => {
      stage(dir, 'grok_normal');
      const stats = {};
      const records = await run(dir, { sinceDate: '2026-01-01', stats });
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        sessionId: 'grok-build:grok_normal',
        branch: 'feature/example',
        date: '2026-05-06',
        granularity: 'session',
        provider: 'xai',
      });
      expect(stats.sessions).toBe(1);
    });

    it('signals.json records are always granularity session', async () => {
      stage(dir, 'grok_normal', 'grok_killed', 'grok_null_first');
      const records = await run(dir);
      expect(records.length).toBeGreaterThan(2);
      expect(records.every((r) => r.granularity === 'session')).toBe(true);
    });

    it('excludes sessions from another repo (counted)', async () => {
      stage(dir, 'grok_normal');
      put(dir, 'grok_other_repo', fs.readFileSync(fxSignals('grok_other_repo'), 'utf8'), '-example-other');
      const stats = {};
      const records = await run(dir, { stats });
      expect(records.every((r) => r.sessionId === 'grok-build:grok_normal')).toBe(true);
      expect(stats.skippedOtherRepo).toBe(1);
    });

    it('includes sessions started in a linked worktree of the repo', async () => {
      put(dir, 'wt', sig('wt', { cwd: '/example/repo-wt/sub' }));
      const records = await run(dir, { worktrees: ['/example/repo-wt'] });
      expect(records.map((r) => r.sessionId)).toEqual(['grok-build:wt']);
    });

    it('skips sessions with unknown branch (counted)', async () => {
      stage(dir, 'grok_no_branch');
      const stats = {};
      expect(await run(dir, { stats })).toEqual([]);
      expect(stats.skippedNoBranch).toBe(1);
    });

    it('skips cwd-less and old sessions, ignores other files', async () => {
      stage(dir, 'grok_normal');
      put(dir, 'nocwd', sig('nocwd', { cwd: undefined, started_at: '2026-07-01T00:00:00Z' }));
      fs.writeFileSync(path.join(dir, '-example-repo', 'grok_normal', 'notes.json'), '{}');
      fs.writeFileSync(path.join(dir, 'stray.txt'), 'x');
      const stats = {};
      expect(await run(dir, { sinceDate: '2026-06-01', stats })).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
      expect(stats.sessions).toBe(0);
    });

    it('accepts alternate field names (id, branch, created_at epoch ms) and decodes cwd from the dir name', async () => {
      const t = Date.parse('2026-05-07T08:00:00Z');
      // no cwd field: percent-encoded parent directory name carries it
      put(dir, 'enc', { ...sig('enc'), cwd: undefined }, encodeURIComponent(REPO));
      put(
        dir,
        'alt',
        { id: 'alt', cwd: REPO, branch: 'b', created_at: t, usage: { input_tokens: 3 }, model: 'm' },
        '-example-repo',
      );
      const records = await run(dir);
      expect(records.map((r) => [r.sessionId, r.branch, r.date]).sort()).toEqual([
        ['grok-build:alt', 'b', '2026-05-07'],
        ['grok-build:enc', 'feature/x', '2026-05-06'],
      ]);
    });

    it('session id falls back to the directory name; mtime supplies a missing start date', async () => {
      put(dir, 'dirid', { cwd: REPO, git_branch: 'b', usage: { input_tokens: 4 } });
      const f = path.join(dir, '-example-repo', 'dirid', 'signals.json');
      const mtime = new Date('2026-04-01T12:00:00Z');
      fs.utimesSync(f, mtime, mtime);
      const records = await run(dir);
      expect(records.map((r) => [r.sessionId, r.date, r.model])).toEqual([['grok-build:dirid', '2026-04-01', null]]);
      expect(await run(dir, { sinceDate: '2026-05-01' })).toEqual([]);
    });

    it('rounds fractional token counts to integers', async () => {
      put(dir, 'frac', sig('frac', { usage: { input_tokens: 10.6, output_tokens: 5.4 } }));
      const [r] = await run(dir);
      expect(r.tokens).toMatchObject({ input: 11, output: 5 });
    });

    it.each([[1e20], [-1e20]])('an out-of-range started_at %p never throws and falls back to mtime', async (bad) => {
      put(dir, 'bad', sig('bad', { started_at: bad }));
      const f = path.join(dir, '-example-repo', 'bad', 'signals.json');
      const mtime = new Date('2026-04-01T12:00:00Z');
      fs.utimesSync(f, mtime, mtime);
      const [r] = await run(dir);
      expect(r.date).toBe('2026-04-01');
    });

    it('treats an epoch-seconds started_at (< 1e11) as seconds', async () => {
      put(dir, 'sec', sig('sec', { started_at: Date.parse('2026-02-03T10:00:00Z') / 1000 }));
      const [r] = await run(dir);
      expect(r.date).toBe('2026-02-03');
    });

    it('an unparseable signals.json is skipped with a warning (never throws)', async () => {
      stage(dir, 'grok_normal');
      put(dir, 'broken', '{not json');
      put(dir, 'arr', '[1]');
      const stats = {};
      const records = await run(dir, { stats });
      expect(records).toHaveLength(1);
      expect(stats.warnings).toHaveLength(2);
      expect(stats.warnings[0]).toMatch(/grok-build: could not parse .*signals\.json/);
    });

    it('returns [] when the sessions dir is missing; works without stats', async () => {
      expect(await run(path.join(dir, 'nope'))).toEqual([]);
      stage(dir, 'grok_normal');
      expect(await run(dir)).toHaveLength(1);
    });

    it('defaults the repo filter root to the repo containing process.cwd()', async () => {
      stage(dir, 'grok_normal');
      expect(await adapter.read({ worktrees: [], sessionsDir: dir, exec: noCli })).toEqual([]);
    });

    it('the same session id in two files counts once (earliest start wins, path tiebreak)', async () => {
      for (const order of [
        ['a', 'z'],
        ['z', 'a'],
      ]) {
        const d = mkTmp('grok-dupsid-');
        try {
          for (const cwdDir of order) put(d, 'same', sig('same'), `cwd-${cwdDir}`);
          const stats = {};
          const recs = await run(d, { stats });
          expect(recs).toHaveLength(1);
          expect(stats.sessions).toBe(1);
        } finally {
          rm(d);
        }
      }
    });
  });

  describe('inherited history on resume / fork is not double counted', () => {
    let dir;
    beforeEach(() => {
      dir = mkTmp('grok-inh-');
    });
    afterEach(() => rm(dir));

    it('a fork with inherited_usage contributes only its own delta', async () => {
      stage(dir, 'grok_parent', 'grok_fork');
      const recs = await run(dir);
      const by = Object.fromEntries(recs.map((r) => [r.sessionId, r.tokens]));
      expect(by['grok-build:grok_parent']).toEqual(tok(800, 200, 100));
      // fork totals 1700/400/180 minus inherited 1000/200/100 -> uncached 500, cached 200, output 80
      expect(by['grok-build:grok_fork']).toEqual(tok(500, 200, 80));
      const sum = (k) => recs.reduce((s, r) => s + r.tokens[k], 0);
      expect([sum('input'), sum('cacheRead'), sum('output')]).toEqual([1300, 400, 180]);
    });

    it('a fork alone (parent not read) still drops the inherited part', async () => {
      stage(dir, 'grok_fork');
      expect(tokens(await run(dir))).toEqual([tok(500, 200, 80)]);
    });

    it('without inherited_usage, the parent session totals are subtracted (documented assumption)', async () => {
      stage(dir, 'grok_parent');
      put(dir, 'child', {
        ...JSON.parse(fs.readFileSync(fxSignals('grok_fork'), 'utf8')),
        session_id: 'child',
        inherited_usage: undefined,
      });
      const recs = await run(dir);
      expect(recs.find((r) => r.sessionId === 'grok-build:child').tokens).toEqual(tok(500, 200, 80));
    });

    it('parent totals are never subtracted past zero', async () => {
      put(dir, 'p', sig('p', { usage: { input_tokens: 5000, output_tokens: 900 } }));
      put(dir, 'c', sig('c', { parent_session_id: 'p', started_at: '2026-05-06T11:00:00Z' }));
      const recs = await run(dir);
      expect(recs.find((r) => r.sessionId === 'grok-build:c')).toBeUndefined(); // 10/5 minus 5000/900 -> nothing left
    });

    it('a resumed session drops turns flagged inherited and turns already counted under the parent', async () => {
      stage(dir, 'grok_turns_parent', 'grok_resume');
      const recs = await run(dir);
      const by = Object.fromEntries(recs.map((r) => [r.sessionId, r.tokens]));
      expect(by['grok-build:grok_turns_parent']).toEqual(tok(700, 0, 70));
      expect(by['grok-build:grok_resume']).toEqual(tok(50, 0, 5));
    });

    it('replayed turns are deduped whichever file is listed first (earliest session keeps them)', async () => {
      const turns = (ids) => ids.map((id) => ({ id, usage: { input_tokens: 10, output_tokens: 1 } }));
      put(
        dir,
        'aaa_resume',
        sig('aaa_resume', { usage: undefined, started_at: '2026-05-06T12:00:00Z', turns: turns(['x', 'y', 'n']) }),
      );
      put(
        dir,
        'zzz_orig',
        sig('zzz_orig', { usage: undefined, started_at: '2026-05-06T10:00:00Z', turns: turns(['x', 'y']) }),
      );
      const recs = await run(dir);
      expect(recs.map((r) => [r.sessionId, r.tokens.input])).toEqual([
        ['grok-build:zzz_orig', 20],
        ['grok-build:aaa_resume', 10],
      ]);
    });

    it('a windowed read equals the non-windowed result for an in-window resumed session', async () => {
      const turns = (ids) => ids.map((id) => ({ id, usage: { input_tokens: 10, output_tokens: 1 } }));
      put(
        dir,
        'parent',
        sig('parent', { usage: undefined, started_at: '2026-05-01T10:00:00Z', turns: turns(['x', 'y']) }),
      );
      put(
        dir,
        'resume',
        sig('resume', { usage: undefined, started_at: '2026-05-10T10:00:00Z', turns: turns(['x', 'y', 'n']) }),
      );
      const all = await run(dir);
      const win = await run(dir, { sinceDate: '2026-05-05' });
      expect(all.map((r) => [r.sessionId, r.tokens.input])).toEqual([
        ['grok-build:parent', 20],
        ['grok-build:resume', 10],
      ]);
      expect(win.map((r) => [r.sessionId, r.tokens.input])).toEqual([['grok-build:resume', 10]]);
    });

    it('turns without an id are fingerprinted by timestamp + tokens', async () => {
      const t = { ts: '2026-05-06T10:00:01Z', usage: { input_tokens: 10, output_tokens: 1 } };
      put(dir, 's1', sig('s1', { usage: undefined, turns: [t, { ...t }, { ...t, ts: '2026-05-06T10:00:02Z' }] }));
      expect(tokens(await run(dir))).toEqual([tok(20, 0, 2)]);
    });
  });

  describe('`grok usage <id>` (preferred when the binary is on PATH)', () => {
    let dir;
    beforeEach(() => {
      dir = mkTmp('grok-cli-');
      stage(dir, 'grok_normal');
    });
    afterEach(() => rm(dir));

    it('runs execFile-style (args array, 5s timeout) and prefers the CLI usage over signals.json', async () => {
      const calls = [];
      const exec = (cmd, args, o) => {
        calls.push([cmd, args, o && o.timeout]);
        return JSON.stringify({ usage: { input_tokens: 9000, cached_input_tokens: 1000, output_tokens: 700 } });
      };
      const stats = {};
      const recs = await run(dir, { exec, stats });
      expect(calls).toEqual([['grok', ['usage', 'grok_normal'], 5000]]);
      expect(tokens(recs)).toEqual([tok(8000, 1000, 700)]);
      // session metadata (cwd, branch, model) still comes from signals.json
      expect(recs[0]).toMatchObject({ branch: 'feature/example', model: 'grok-code-fast-1', granularity: 'session' });
      expect(stats.warnings).toEqual([]);
    });

    it('a failing CLI warns (stats.warnings and opts.warnings) and falls back to signals.json', async () => {
      const warnings = [];
      const stats = {};
      const exec = () => {
        throw new Error('exit 2');
      };
      const recs = await run(dir, { exec, stats, warnings });
      expect(tokens(recs)).toEqual([tok(1000, 500, 400)]);
      expect(stats.warnings).toHaveLength(1);
      expect(stats.warnings[0]).toMatch(/grok-build.*grok_normal.*exit 2.*signals\.json/);
      expect(warnings).toEqual(stats.warnings);
    });

    it('unparseable or non-object CLI output warns and falls back', async () => {
      for (const out of ['not json', '', 'null', '[1]']) {
        const stats = {};
        const recs = await run(dir, { exec: () => out, stats });
        expect(tokens(recs)).toEqual([tok(1000, 500, 400)]);
        expect(stats.warnings).toHaveLength(1);
      }
    });

    it('a missing binary (ENOENT) is not a warning and is probed only once', async () => {
      stage(dir, 'grok_cache_heavy');
      let calls = 0;
      const exec = (...a) => {
        calls++;
        return noCli(...a);
      };
      const stats = {};
      const recs = await run(dir, { exec, stats });
      expect(recs).toHaveLength(2);
      expect(calls).toBe(1);
      expect(stats.warnings).toEqual([]);
    });

    it('cli: false never invokes the binary', async () => {
      const exec = jest.fn();
      expect(tokens(await run(dir, { exec, cli: false }))).toEqual([tok(1000, 500, 400)]);
      expect(exec).not.toHaveBeenCalled();
    });

    it('CLI turn lists get the same completed-only and dedupe treatment', async () => {
      const exec = () =>
        JSON.stringify({
          turns: [
            { id: 'a', completed: true, usage: { input_tokens: 10, output_tokens: 1 } },
            { id: 'a', completed: true, usage: { input_tokens: 10, output_tokens: 1 } },
            { id: 'b', completed: false, usage: { input_tokens: 99, output_tokens: 9 } },
          ],
        });
      expect(tokens(await run(dir, { exec }))).toEqual([tok(10, 0, 1)]);
    });
  });

  describe('detect / sessions dir', () => {
    it('detects ~/.grok/sessions under the mocked home dir and reads from it by default', async () => {
      const home = mkTmp('grok-home-');
      const spy = jest.spyOn(os, 'homedir').mockReturnValue(home);
      try {
        expect(adapter.detect('/x')).toBe(false);
        put(path.join(home, '.grok', 'sessions'), 'hs', sig('hs'));
        expect(adapter.detect('/x')).toBe(true);
        const recs = await adapter.read({ repoRoot: REPO, worktrees: [], exec: noCli });
        expect(recs.map((r) => r.sessionId)).toEqual(['grok-build:hs']);
      } finally {
        spy.mockRestore();
        rm(home);
      }
    });
  });

  describe('pricing', () => {
    // No xAI / Grok model exists in tools/lib/default-rates.json (anthropic, openai and
    // google only), so the main pricing test maps the model through costs.modelRates.
    const config = {
      costs: { modelRates: { 'grok-code-fast-1': { provider: 'xai', input: 0.2, cacheRead: 0.02, output: 1.5 } } },
    };

    it('prices a modelRates-mapped model as computed-approx (session granularity) with literal figures', async () => {
      const recs = await adapter.readSession(fxSignals('grok_normal'), OPTS);
      const [row] = priceRecords(recs, config, { verified: false });
      // 1000 input * $0.20/M + 500 cacheRead * $0.02/M + 400 output * $1.50/M = $0.00081
      expect(row.costUsd).toBeCloseTo(0.00081, 10);
      expect(row.source).toBe('computed-approx');
      expect(row.provider).toBe('xai');
      expect(row.harness).toBe('grok-build');
    });

    it('a model id missing from the rates table prices as fallback', async () => {
      const recs = await adapter.readSession(fxSignals('grok_normal'), OPTS);
      const [row] = priceRecords(recs, {}, { verified: false });
      expect(row.source).toBe('fallback');
    });

    it('an unmeasured (missing file) session prices as unmeasured, $0', async () => {
      const recs = await adapter.readSession(path.join(os.tmpdir(), 'no-such-grok.json'), OPTS);
      const [row] = priceRecords(recs, config, { verified: false });
      expect(row).toMatchObject({ costUsd: 0, source: 'unmeasured' });
    });
  });
});
