'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const adapter = require('../../tools/lib/usage-adapters/opencode');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'opencode');
const fxSession = (s) => path.join(FIX, 'message', s);
const OPTS = { sessionId: 'opencode:s1', branch: 'feature/x', date: '2026-05-06' };
const tok = (input, cacheWrite5m, cacheRead, output) => ({ input, cacheWrite5m, cacheWrite1h: 0, cacheRead, output });
const tokens = (recs) => recs.map((r) => r.tokens);
const REPO = '/example/repo';

const mkTmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const T0 = Date.parse('2026-05-06T10:00:00.000Z');

/** Build an assistant message object. */
const msg = (id, o = {}) => ({
  id,
  role: 'assistant',
  time: { created: T0 },
  modelID: 'claude-sonnet-4-6',
  providerID: 'anthropic',
  path: { cwd: REPO, root: REPO },
  branch: 'feature/x',
  cost: 0,
  tokens: { input: 10, output: 5, reasoning: 0, cache: { read: 0, write: 0 } },
  ...o,
});
const put = (storage, sid, name, obj) => {
  const dir = path.join(storage, 'message', sid);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), typeof obj === 'string' ? obj : JSON.stringify(obj));
};
const run = (storage, extra = {}) =>
  adapter.read({ repoRoot: REPO, worktrees: [], storageDir: storage, sqlite: false, ...extra });

describe('opencode usage adapter', () => {
  it('exposes the adapter contract (unverified)', () => {
    expect(adapter.name).toBe('opencode');
    expect(adapter.verified).toBe(false);
    expect(typeof adapter.detect).toBe('function');
    expect(typeof adapter.readSession).toBe('function');
    expect(typeof adapter.read).toBe('function');
  });

  it('every fixture json file carries a SYNTHETIC marker', () => {
    let n = 0;
    for (const s of fs.readdirSync(path.join(FIX, 'message'))) {
      for (const f of fs.readdirSync(fxSession(s))) {
        expect(JSON.parse(fs.readFileSync(path.join(fxSession(s), f), 'utf8'))._synthetic).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(8);
  });

  describe('normal session', () => {
    let recs;
    beforeAll(async () => {
      recs = await adapter.readSession(fxSession('ses_normal'), OPTS);
    });
    it('emits one record per assistant message, skipping user messages', () => {
      expect(recs).toHaveLength(2);
      expect(recs.map((r) => r.model)).toEqual(['claude-sonnet-4-6', 'gpt-5.4']);
      expect(recs.map((r) => r.provider)).toEqual(['anthropic', 'openai']);
    });
    it('maps tokens.cache.{read,write} directly (write -> 5m bucket)', () => {
      expect(recs[0].tokens).toEqual(tok(1000, 500, 0, 200));
      expect(recs[1].tokens.cacheRead).toBe(300);
      expect(recs[1].tokens.cacheWrite5m).toBe(0);
    });
    it('adds reasoning tokens to output (billed as output; reported separately by OpenCode)', () => {
      expect(recs[1].tokens).toEqual(tok(400, 0, 300, 100 + 50));
    });
    it('fills canonical fields', () => {
      expect(recs[0]).toMatchObject({
        harness: 'opencode',
        sessionId: 'opencode:s1',
        date: '2026-05-06',
        branch: 'feature/x',
        serviceTier: 'standard',
        measured: true,
        granularity: 'request',
      });
    });
    it('carries a non-zero cost as reportedCostUsd; cost 0 leaves it null', () => {
      expect(recs[0].reportedCostUsd).toBeCloseTo(0.0123, 10);
      expect(recs[1].reportedCostUsd).toBeNull();
    });
  });

  it('absent / NaN / negative cost leaves reportedCostUsd null', async () => {
    const dir = mkTmp('oc-cost-');
    try {
      put(dir, 's', 'a.json', msg('m1', { cost: undefined }));
      put(dir, 's', 'b.json', msg('m2', { cost: 'x', time: { created: T0 + 1 } }));
      put(dir, 's', 'c.json', msg('m3', { cost: -1, time: { created: T0 + 2 } }));
      const recs = await adapter.readSession(path.join(dir, 'message', 's'), OPTS);
      expect(recs).toHaveLength(3);
      expect(recs.map((r) => r.reportedCostUsd)).toEqual([null, null, null]);
    } finally {
      rm(dir);
    }
  });

  it('cache-heavy session keeps cacheRead separate from uncached input', async () => {
    const recs = await adapter.readSession(fxSession('ses_cache_heavy'), OPTS);
    expect(tokens(recs)).toEqual([tok(2000, 2000, 98000, 500), tok(1000, 0, 100000, 600)]);
  });

  it('skips null-token messages and survives null / malformed / non-object files', async () => {
    const recs = await adapter.readSession(fxSession('ses_null_tokens'), OPTS);
    expect(tokens(recs)).toEqual([tok(70, 0, 0, 9)]);
    const dir = mkTmp('oc-bad-');
    try {
      put(dir, 's', 'msg_a.json', 'null');
      put(dir, 's', 'msg_b.json', '{not json');
      put(dir, 's', 'msg_c.json', '[1,2]');
      put(dir, 's', 'msg_d.json', '');
      put(dir, 's', 'msg_e.json', JSON.stringify(msg('e', { tokens: { input: 'x', output: -3, cache: null } })));
      put(dir, 's', 'msg_f.json', JSON.stringify(msg('f', { time: { created: T0 + 5 } })));
      const out = await adapter.readSession(path.join(dir, 'message', 's'), OPTS);
      expect(tokens(out)).toEqual([tok(10, 0, 0, 5)]);
    } finally {
      rm(dir);
    }
  });

  it('missing dir / no path / a plain file -> one measured:false record', async () => {
    const f = path.join(os.tmpdir(), 'oc-notadir.json');
    fs.writeFileSync(f, '{}');
    try {
      for (const p of [path.join(os.tmpdir(), 'no-such-oc-session'), undefined, f]) {
        const out = await adapter.readSession(p, OPTS);
        expect(out).toEqual([
          expect.objectContaining({ harness: 'opencode', model: null, tokens: tok(0, 0, 0, 0), measured: false }),
        ]);
      }
    } finally {
      fs.rmSync(f, { force: true });
    }
  });

  it('dedupes duplicated turns (same message id in two files)', async () => {
    const recs = await adapter.readSession(fxSession('ses_duplicated'), OPTS);
    expect(tokens(recs)).toEqual([tok(100, 40, 0, 20), tok(70, 0, 40, 21)]);
  });

  describe('read() discovery', () => {
    let dir;
    const stage = (...sessions) => {
      for (const s of sessions) fs.cpSync(fxSession(s), path.join(dir, 'message', s), { recursive: true });
    };
    beforeEach(() => {
      dir = mkTmp('oc-read-');
    });
    afterEach(() => rm(dir));

    it('reads sessions, namespaces ids opencode:<sessionID>, takes branch from the messages', async () => {
      stage('ses_normal');
      const stats = {};
      const records = await run(dir, { sinceDate: '2026-01-01', stats });
      expect(records).toHaveLength(2);
      expect(records[0]).toMatchObject({
        sessionId: 'opencode:ses_normal',
        branch: 'feature/example',
        date: '2026-05-06',
        model: 'claude-sonnet-4-6',
      });
      expect(stats.sessions).toBe(1);
    });

    it('excludes sessions from another repo (counted)', async () => {
      stage('ses_other_repo', 'ses_normal');
      const stats = {};
      const records = await run(dir, { stats });
      expect(records.every((r) => r.sessionId === 'opencode:ses_normal')).toBe(true);
      expect(stats.skippedOtherRepo).toBe(1);
    });

    it('skips sessions with unknown branch (counted)', async () => {
      stage('ses_no_branch');
      const stats = {};
      expect(await run(dir, { stats })).toEqual([]);
      expect(stats.skippedNoBranch).toBe(1);
    });

    it('skips cwd-less and old sessions, ignores non-message files', async () => {
      stage('ses_normal');
      put(
        dir,
        'ses_nocwd',
        'msg_1.json',
        msg('m', { path: undefined, time: { created: Date.parse('2026-07-01T00:00:00Z') } }),
      );
      fs.writeFileSync(path.join(dir, 'message', 'ses_normal', 'notes.txt'), 'x');
      fs.writeFileSync(path.join(dir, 'message', 'stray-file'), 'x');
      const stats = {};
      expect(await run(dir, { sinceDate: '2026-06-01', stats })).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
      expect(stats.sessions).toBe(0);
    });

    it('accepts cwd from path.root and branch from gitBranch / path.branch', async () => {
      put(dir, 's1', 'msg_1.json', msg('a', { path: { root: REPO }, branch: undefined, gitBranch: 'gb' }));
      put(dir, 's2', 'msg_1.json', msg('b', { path: { cwd: REPO, branch: 'pb' }, branch: undefined }));
      const records = await run(dir);
      expect(records.map((r) => [r.sessionId, r.branch])).toEqual([
        ['opencode:s1', 'gb'],
        ['opencode:s2', 'pb'],
      ]);
    });

    it('takes the session id from the directory name', async () => {
      put(dir, 'ses_dir', 'msg_1.json', msg('a', { sessionID: 'ignored-other' }));
      expect((await run(dir))[0].sessionId).toBe('opencode:ses_dir');
    });

    it('returns [] when the storage dir is missing; works without stats', async () => {
      expect(await run(path.join(dir, 'nope'))).toEqual([]);
      stage('ses_normal');
      expect(await run(dir)).toHaveLength(2);
    });

    it('defaults the repo filter root to the repo containing process.cwd()', async () => {
      stage('ses_normal');
      const recs = await adapter.read({ worktrees: [], storageDir: dir, sqlite: false });
      expect(recs).toEqual([]); // fixtures are /example/repo, not this checkout
    });

    it('dedupes the same message id across files and sessions (earliest session wins, path tiebreak)', async () => {
      const m = msg('shared', { time: { created: T0 + 5 } });
      const later = msg('later', { time: { created: T0 + 9000 } });
      for (const [a, b] of [
        ['s_a', 's_z'],
        ['s_z', 's_a'],
      ]) {
        const d = mkTmp('oc-xdup-');
        try {
          put(d, a, 'msg_1.json', m);
          put(d, b, 'msg_1.json', m);
          put(d, 's_z', 'msg_2.json', later);
          const recs = await run(d);
          // identical start times: path (session dir name) breaks the tie -> s_a keeps the shared turn
          expect(recs.map((r) => r.sessionId)).toEqual(['opencode:s_a', 'opencode:s_z']);
        } finally {
          rm(d);
        }
      }
    });

    it('an earlier session keeps a replayed turn even when listed later', async () => {
      put(dir, 'aaa_fork', 'msg_1.json', msg('r', { time: { created: T0 + 100 } }));
      put(dir, 'aaa_fork', 'msg_2.json', msg('n', { time: { created: T0 + 9000 } }));
      put(dir, 'zzz_orig', 'msg_1.json', msg('o', { time: { created: T0 } }));
      put(dir, 'zzz_orig', 'msg_2.json', msg('r', { time: { created: T0 + 100 } }));
      const recs = await run(dir);
      expect(recs.map((r) => r.sessionId)).toEqual(['opencode:zzz_orig', 'opencode:zzz_orig', 'opencode:aaa_fork']);
    });

    it('pre-window parent still seeds the dedupe: windowed fork counts only its new turn', async () => {
      const DAY = 86400000;
      put(dir, 'orig', 'msg_1.json', msg('x', { time: { created: T0 } }));
      put(dir, 'orig', 'msg_2.json', msg('y', { time: { created: T0 + 100 } }));
      put(dir, 'fork', 'msg_1.json', msg('x', { time: { created: T0 + DAY } }));
      put(dir, 'fork', 'msg_2.json', msg('y', { time: { created: T0 + DAY + 100 } }));
      put(dir, 'fork', 'msg_3.json', msg('n', { time: { created: T0 + DAY + 9000 } }));
      const unwindowed = await run(dir);
      const forkOnly = unwindowed.filter((r) => r.sessionId === 'opencode:fork');
      expect(forkOnly).toHaveLength(1);
      const stats = {};
      const windowed = await run(dir, { sinceDate: '2026-05-07', stats });
      expect(windowed).toEqual(forkOnly);
      expect(stats.sessions).toBe(1);
    });

    it('a message id counts once even if its snapshots differ (JSON file vs later copy)', async () => {
      put(dir, 's1', 'msg_1.json', msg('same', { time: { created: T0 } }));
      put(dir, 's2', 'msg_1.json', msg('same', { time: { created: T0 + 500 }, tokens: { input: 99, output: 9 } }));
      const recs = await run(dir);
      expect(recs).toHaveLength(1);
      expect(recs[0].sessionId).toBe('opencode:s1');
    });

    it('messages without an id are fingerprinted by timestamp + tokens', async () => {
      put(dir, 's1', 'msg_1.json', msg(undefined, {}));
      put(dir, 's1', 'msg_2.json', msg(undefined, {}));
      put(dir, 's1', 'msg_3.json', msg(undefined, { time: { created: T0 + 1 } }));
      expect(await run(dir)).toHaveLength(2);
    });

    it('sessions whose messages lack timestamps use the directory mtime (or today for db-only sessions)', async () => {
      put(dir, 'ses_nt', 'msg_1.json', msg('a', { time: undefined }));
      const mtime = new Date('2026-04-01T12:00:00Z');
      fs.utimesSync(path.join(dir, 'message', 'ses_nt'), mtime, mtime);
      const recs = await run(dir);
      expect(recs.map((r) => r.date)).toEqual(['2026-04-01']);
      expect(await run(dir, { sinceDate: '2026-05-01' })).toEqual([]);
      const row = { id: 'x', session_id: 'ses_dbonly', data: JSON.stringify({ ...msg('x'), time: undefined }) };
      const dbRecs = await run(path.join(dir, 'empty'), {
        sqlite: true,
        dbPath: __filename,
        exec: () => JSON.stringify([row]),
      });
      expect(dbRecs.map((r) => r.date)).toEqual([new Date().toISOString().slice(0, 10)]);
    });

    it('record date comes from time.created; falls back to the session date without one', async () => {
      put(dir, 's1', 'msg_1.json', msg('a', { time: { created: Date.parse('2026-05-07T23:59:00Z') } }));
      put(dir, 's1', 'msg_2.json', msg('b', { time: undefined }));
      const recs = await adapter.readSession(path.join(dir, 'message', 's1'), { sessionId: 'x', date: '2026-05-01' });
      expect(recs.map((r) => r.date).sort()).toEqual(['2026-05-01', '2026-05-07']);
    });
  });

  describe('detect / XDG_DATA_HOME / home', () => {
    const saved = process.env.XDG_DATA_HOME;
    afterEach(() => {
      if (saved === undefined) delete process.env.XDG_DATA_HOME;
      else process.env.XDG_DATA_HOME = saved;
    });
    it('uses $XDG_DATA_HOME/opencode/storage/message', async () => {
      const dir = mkTmp('oc-xdg-');
      try {
        process.env.XDG_DATA_HOME = dir;
        expect(adapter.detect('/x')).toBe(false);
        put(path.join(dir, 'opencode', 'storage'), 'ses_x', 'msg_1.json', msg('a'));
        expect(adapter.detect('/x')).toBe(true);
        const recs = await adapter.read({ repoRoot: REPO, worktrees: [], sqlite: false });
        expect(recs).toHaveLength(1);
      } finally {
        rm(dir);
      }
    });
    it('defaults to ~/.local/share/opencode (under the mocked home dir) when unset', () => {
      delete process.env.XDG_DATA_HOME;
      const home = mkTmp('oc-home-');
      const spy = jest.spyOn(os, 'homedir').mockReturnValue(home);
      try {
        expect(adapter.detect('/x')).toBe(false);
        fs.mkdirSync(path.join(home, '.local', 'share', 'opencode', 'storage', 'message'), { recursive: true });
        expect(adapter.detect('/x')).toBe(true);
      } finally {
        spy.mockRestore();
        rm(home);
      }
    });
  });

  describe('opencode.db via sqlite3 (best-effort)', () => {
    let dir;
    beforeEach(() => {
      dir = mkTmp('oc-db-');
      put(dir, 'ses_json', 'msg_1.json', msg('json1', { time: { created: T0 } }));
      fs.writeFileSync(path.join(dir, '..', path.basename(dir) + '.db'), ''); // placeholder, replaced below
    });
    afterEach(() => {
      fs.rmSync(path.join(dir, '..', path.basename(dir) + '.db'), { force: true });
      rm(dir);
    });
    const dbRow = (id, sid, o = {}) => {
      const data = { ...msg(id, o) };
      delete data.id;
      return { id, session_id: sid, data: JSON.stringify(data) };
    };
    const dbPath = () => path.join(dir, '..', path.basename(dir) + '.db');
    const go = async (exec, extra = {}) => {
      const warnings = [];
      const stats = {};
      const records = await adapter.read({
        repoRoot: REPO,
        worktrees: [],
        storageDir: dir,
        dbPath: dbPath(),
        exec,
        warnings,
        stats,
        ...extra,
      });
      return { records, warnings, stats };
    };

    it('merges db messages (read-only, no shell, 5s timeout) and dedupes against JSON files', async () => {
      const exec = jest.fn(() =>
        JSON.stringify([
          dbRow('json1', 'ses_json', { time: { created: T0 } }), // also on disk as JSON
          dbRow('db1', 'ses_db', { time: { created: T0 + 1000 }, tokens: { input: 7, output: 3, cache: { read: 2 } } }),
          { id: 'bad', session_id: 'ses_db', data: '{nope' },
          { id: 'nul', session_id: 'ses_db', data: null },
        ]),
      );
      const { records, warnings } = await go(exec);
      expect(warnings).toEqual([]);
      expect(records.map((r) => [r.sessionId, r.tokens.input])).toEqual([
        ['opencode:ses_json', 10],
        ['opencode:ses_db', 7],
      ]);
      expect(records[1].tokens).toEqual(tok(7, 0, 2, 3));
      const [cmd, args, o] = exec.mock.calls[0];
      expect(cmd).toBe('sqlite3');
      expect(args).toEqual(expect.arrayContaining(['-readonly', '-json', dbPath()]));
      expect(o).toMatchObject({ timeout: 5000 });
      expect(o.shell).toBeUndefined();
      expect(args[args.length - 1]).toMatch(/^select /i);
    });

    it('db session ids fall back to the row session_id; empty output is fine', async () => {
      expect((await go(() => '')).records).toHaveLength(1);
      expect((await go(() => '  \n')).warnings).toEqual([]);
    });

    it('warns and continues with JSON when the sqlite3 binary is missing', async () => {
      const exec = () => {
        throw Object.assign(new Error('spawnSync sqlite3 ENOENT'), { code: 'ENOENT' });
      };
      const { records, warnings, stats } = await go(exec);
      expect(records).toHaveLength(1);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toMatch(/sqlite3/i);
      expect(stats.warnings).toEqual(warnings);
    });

    it('warns and continues when the query fails or returns invalid JSON', async () => {
      for (const exec of [
        () => {
          throw new Error('Error: no such table: message');
        },
        () => 'not json',
        () => '{"a":1}',
      ]) {
        const { records, warnings } = await go(exec);
        expect(records).toHaveLength(1);
        expect(warnings).toHaveLength(1);
      }
    });

    it('does not call sqlite3 when there is no db file (JSON-only layout), nor with sqlite:false', async () => {
      const exec = jest.fn(() => '[]');
      const w = await go(exec, { dbPath: path.join(dir, 'missing.db') });
      expect(exec).not.toHaveBeenCalled();
      expect(w.warnings).toEqual([]);
      await go(exec, { sqlite: false });
      expect(exec).not.toHaveBeenCalled();
    });

    it('uses <data dir>/opencode.db by default and still works when stats/warnings are not passed', async () => {
      const data = mkTmp('oc-data-');
      try {
        fs.writeFileSync(path.join(data, 'opencode.db'), '');
        put(path.join(data, 'storage'), 's', 'msg_1.json', msg('a'));
        const exec = jest.fn(() => '[]');
        const recs = await adapter.read({
          repoRoot: REPO,
          worktrees: [],
          storageDir: path.join(data, 'storage'),
          exec,
        });
        expect(recs).toHaveLength(1);
        expect(exec.mock.calls[0][1]).toContain(path.join(data, 'opencode.db'));
        const failing = await adapter.read({
          repoRoot: REPO,
          worktrees: [],
          storageDir: path.join(data, 'storage'),
          exec: () => {
            throw new Error('boom');
          },
        });
        expect(failing).toHaveLength(1);
      } finally {
        rm(data);
      }
    });

    it('the default exec runs sqlite3 by name with no shell (child_process stubbed)', async () => {
      jest.resetModules();
      const calls = [];
      jest.doMock('child_process', () => ({
        execFileSync: jest.fn((...a) => {
          if (a[0] === 'sqlite3') {
            calls.push(a);
            throw Object.assign(new Error('spawn sqlite3 ENOENT'), { code: 'ENOENT' });
          }
          throw new Error('git unavailable'); // repo-filter falls back
        }),
      }));
      try {
        const fresh = require('../../tools/lib/usage-adapters/opencode');
        const warnings = [];
        const recs = await fresh.read({
          repoRoot: REPO,
          worktrees: [],
          storageDir: dir,
          dbPath: dbPath(),
          warnings,
        });
        expect(recs).toHaveLength(1);
        expect(calls).toHaveLength(1);
        expect(calls[0][0]).toBe('sqlite3');
        expect(calls[0][2].shell).toBeUndefined();
        expect(calls[0][2].timeout).toBe(5000);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatch(/sqlite3 CLI not found/);
      } finally {
        jest.dontMock('child_process');
        jest.resetModules();
      }
    });
  });

  describe('registry and pricing', () => {
    it('is off by default and opt-in via costs.adapters', () => {
      expect(enabledAdapters({}).map((a) => a.name)).not.toContain('opencode');
      expect(enabledAdapters({ costs: { adapters: { opencode: 'native' } } }).map((a) => a.name)).toContain('opencode');
    });

    it('prices real default-rates models as computed-unverified, ignoring reported cost', async () => {
      const recs = await adapter.readSession(fxSession('ses_normal'), OPTS);
      const rows = priceRecords(recs, {}, { verified: false });
      const sonnet = rows.find((r) => r.model === 'claude-sonnet-4-6');
      const gpt = rows.find((r) => r.model === 'gpt-5.4');
      expect(sonnet.source).toBe('computed-unverified');
      expect(gpt.source).toBe('computed-unverified');
      // sonnet: input 1000, 5m write 500, output 200 (reported cost 0.0123 is NOT used)
      // $/1M: sonnet-4-6 input 3, 5m write 3.75, output 15 -> 3000 + 1875 + 3000 = 7875 micro-dollars
      expect(sonnet.costUsd).toBeCloseTo(0.007875, 10);
      expect(sonnet.costUsd).not.toBeCloseTo(0.0123, 6);
      // gpt-5.4: input 400, cacheRead 300, output 100 + reasoning 50
      // $/1M: gpt-5.4 input 2.5, cacheRead 0.25, output 15 -> 1000 + 75 + 2250 = 3325 micro-dollars
      expect(gpt.costUsd).toBeCloseTo(0.003325, 10);
    });

    it('a model id missing from the rates table prices as fallback', async () => {
      const dir = mkTmp('oc-unk-');
      try {
        put(dir, 's', 'msg_1.json', msg('a', { modelID: 'totally-unknown-model-9' }));
        const recs = await adapter.readSession(path.join(dir, 'message', 's'), OPTS);
        const rows = priceRecords(recs, {}, { verified: false });
        expect(rows[0].source).toBe('fallback');
      } finally {
        rm(dir);
      }
    });
  });
});
