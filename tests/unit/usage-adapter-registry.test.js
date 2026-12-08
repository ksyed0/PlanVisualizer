'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { ADAPTERS, enabledAdapters } = require('../../tools/lib/usage-adapters');
const claude = require('../../tools/lib/usage-adapters/claude-code');
const antigravity = require('../../tools/lib/usage-adapters/stubs/antigravity');
const warp = require('../../tools/lib/usage-adapters/stubs/warp');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'usage', 'claude-code', 'session-mixed-model.jsonl');
const names = (list) => list.map((a) => a.name);

describe('enabledAdapters', () => {
  it('defaults to claude-code native only', () => {
    expect(names(enabledAdapters({}))).toEqual(['claude-code']);
    expect(names(enabledAdapters(undefined))).toEqual(['claude-code']);
  });

  it('registers claude-code and the unverified stubs', () => {
    expect(names(ADAPTERS)).toEqual([
      'claude-code',
      'pi',
      'codex',
      'opencode',
      'grok-build',
      'factory',
      'gemini-cli',
      'antigravity',
      'warp',
    ]);
  });

  it('honours the config map', () => {
    const config = { costs: { adapters: { 'claude-code': 'off', warp: 'native' } } };
    expect(names(enabledAdapters(config))).toEqual(['warp']);
  });

  it('otlp mode swaps in the OTLP profile adapter and never two sources per harness', () => {
    const config = { costs: { adapters: { 'claude-code': 'otlp', antigravity: 'native' } } };
    const list = enabledAdapters(config);
    expect(list.map((a) => [a.name, a.source || 'native'])).toEqual([
      ['claude-code', 'otlp'],
      ['antigravity', 'native'],
    ]);
    const all = enabledAdapters({
      costs: { adapters: { 'claude-code': 'native', antigravity: 'native', warp: 'native' } },
    });
    expect(new Set(names(all)).size).toBe(all.length);
  });

  it('treats invalid modes as off, and leaves stubs off by default', () => {
    expect(enabledAdapters({ costs: { adapters: { 'claude-code': 'bogus' } } })).toEqual([]);
    expect(names(enabledAdapters({ costs: { adapters: { warp: 'yes' } } }))).toEqual(['claude-code']);
  });
});

describe('stubs', () => {
  it.each([antigravity, warp])('$name is an unverified stub that points to cost:record', (stub) => {
    expect(stub.verified).toBe(false);
    expect(stub.stub).toBe(true);
    expect(stub.detect()).toBe(false);
    expect(() => stub.read()).toThrow(/NotImplemented.*npm run cost:record/);
  });
});

describe('claude-code read', () => {
  let tmp, projects;
  const line = (cwd, branch, ts = '2026-05-06T18:00:00.000Z') =>
    JSON.stringify({
      type: 'assistant',
      uuid: `u-${Math.random()}`,
      cwd,
      gitBranch: branch,
      timestamp: ts,
      message: { model: 'claude-sonnet-4-6', usage: { input_tokens: 1, output_tokens: 2 } },
    }) + '\n';
  const put = (rel, content) => {
    const p = path.join(projects, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
    return p;
  };

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-read-')));
    projects = path.join(tmp, 'projects');
    fs.mkdirSync(path.join(tmp, 'repo'));
    fs.mkdirSync(path.join(tmp, 'other'));
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const repoOpts = () => ({
    projectsDir: projects,
    repoRoot: path.join(tmp, 'repo'),
    worktrees: [path.join(tmp, 'repo')],
  });

  it('scans only top-level jsonl, not subagents/', async () => {
    put('p/a.jsonl', line(path.join(tmp, 'repo'), 'feature/a'));
    put('p/subagents/b.jsonl', line(path.join(tmp, 'repo'), 'feature/b'));
    const recs = await claude.read({ ...repoOpts(), sinceDate: '2026-01-01' });
    expect(recs.map((r) => r.sessionId)).toEqual(['a']);
    expect(recs[0].branch).toBe('feature/a');
    expect(recs[0].date).toBe('2026-05-06');
  });

  it('excludes other-repo sessions and counts them', async () => {
    put('p/a.jsonl', line(path.join(tmp, 'repo'), 'main'));
    put('p/o.jsonl', line(path.join(tmp, 'other'), 'main'));
    const stats = {};
    const recs = await claude.read({ ...repoOpts(), sinceDate: '2026-01-01', stats });
    expect(recs.map((r) => r.sessionId)).toEqual(['a']);
    expect(stats).toMatchObject({ sessions: 1, skippedOtherRepo: 1, skippedNoBranch: 0 });
  });

  it('skips and counts sessions with no resolvable branch', async () => {
    put('p/nb.jsonl', line(path.join(tmp, 'repo'), undefined));
    put('p/empty.jsonl', '');
    const stats = {};
    const recs = await claude.read({ ...repoOpts(), sinceDate: '2026-01-01', stats });
    expect(recs).toEqual([]);
    expect(stats.skippedNoBranch).toBe(1);
    expect(stats.skippedNoCwd).toBe(1); // empty file has no cwd
    expect(stats.skippedOtherRepo).toBe(0);
  });

  it('skips sessions older than sinceDate and tolerates sessions with no usage', async () => {
    put('p/old.jsonl', line(path.join(tmp, 'repo'), 'main', '2026-01-01T00:00:00Z'));
    put(
      'p/nousage.jsonl',
      JSON.stringify({
        type: 'user',
        cwd: path.join(tmp, 'repo'),
        gitBranch: 'main',
        timestamp: '2026-05-06T00:00:00Z',
      }) + '\n',
    );
    const recs = await claude.read({ ...repoOpts(), sinceDate: '2026-05-01' });
    expect(recs).toEqual([]);
  });

  it('falls back to mtime when there is no timestamp, and skips non-jsonl and non-dirs', async () => {
    const e = JSON.parse(line(path.join(tmp, 'repo'), 'main'));
    delete e.timestamp;
    const m = put('p/m.jsonl', JSON.stringify(e) + '\n');
    fs.utimesSync(m, new Date('2026-03-04T12:00:00Z'), new Date('2026-03-04T12:00:00Z'));
    put('p/notes.txt', 'x');
    put('stray.jsonl', line(path.join(tmp, 'repo'), 'main'));
    const recs = await claude.read({ ...repoOpts(), sinceDate: '2000-01-01' });
    expect(recs.map((r) => r.sessionId)).toEqual(['m']);
    expect(recs[0].date).toBe('2026-03-04');
  });

  it('reads the redacted fixture and honours CLAUDE_CONFIG_DIR with cwd as repo root', async () => {
    fs.copyFileSync(FIXTURE, put('p/fx.jsonl', ''));
    const saved = process.env.CLAUDE_CONFIG_DIR;
    process.env.CLAUDE_CONFIG_DIR = tmp;
    try {
      const recs = await claude.read({ sinceDate: '2026-01-01', cwd: '/example/repo', worktrees: ['/example/repo'] });
      expect(recs).toHaveLength(7);
      expect(recs[0].branch).toBe('feature/example');
    } finally {
      if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = saved;
    }
  });

  it('returns [] when there is no projects dir', async () => {
    expect(await claude.read({ projectsDir: path.join(tmp, 'nope') })).toEqual([]);
  });

  it('defaults the repo filter to the current repo, never ingesting other projects', async () => {
    put('p/o.jsonl', line(path.join(tmp, 'other'), 'main'));
    put('p/self.jsonl', line(process.cwd(), 'main'));
    const stats = {};
    const recs = await claude.read({ projectsDir: projects, stats });
    expect(recs.map((r) => r.sessionId)).toEqual(['self']);
    expect(stats.skippedOtherRepo).toBe(1);
  });
});
