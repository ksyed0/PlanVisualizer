'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs, record, UsageError } = require('../../tools/pv-cost-record');
const { parseCostLog } = require('../../tools/lib/parse-cost-log');

const SCRIPT = path.join(__dirname, '..', '..', 'tools', 'pv-cost-record.js');
const NOW = new Date('2026-12-07T10:20:30Z');
const REQUIRED = [
  '--harness',
  'warp',
  '--provider',
  'anthropic',
  '--model',
  'claude-sonnet-5-5',
  '--in',
  '1000000',
  '--out',
  '100000',
  '--cache-read',
  '2000000',
];
const noGit = () => {
  throw new Error('git must not be consulted');
};
const opts = { now: NOW, getBranch: () => 'feature/x' };

let dir;
let logPath;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-cost-record-'));
  logPath = path.join(dir, 'AI_COST_LOG.md');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('parseArgs', () => {
  test('applies defaults and prefixes session', () => {
    const a = parseArgs(REQUIRED, opts);
    expect(a.date).toBe('2026-12-07');
    expect(a.branch).toBe('feature/x');
    expect(a.sessionId).toBe('warp:manual-20261207T102030Z');
    expect(a.tokens).toEqual({ input: 1000000, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 2000000, output: 100000 });
    expect(a.serviceTier).toBe('standard');
    expect(a.granularity).toBe('session');
  });

  test('adds harness prefix to --session only when absent; --branch skips git', () => {
    const a = parseArgs(
      [...REQUIRED, '--session', 'abc', '--branch', 'b1', '--cache-write', '5', '--cache-write-1h', '6'],
      {
        now: NOW,
        getBranch: noGit,
      },
    );
    expect(a.sessionId).toBe('warp:abc');
    expect(a.branch).toBe('b1');
    expect(a.tokens.cacheWrite5m).toBe(5);
    expect(a.tokens.cacheWrite1h).toBe(6);
    expect(parseArgs([...REQUIRED, '--session', 'warp:xyz', '--branch', 'b'], opts).sessionId).toBe('warp:xyz');
  });

  test.each([['a b'], ['x\ty'], ['a\u2028b'], ['a|b'], ['bad\u0000id']])(
    '--session %p (whitespace/control/pipe) -> UsageError naming --session',
    (sid) => {
      expect(() => parseArgs([...REQUIRED, '--session', sid, '--branch', 'b'], opts)).toThrow(UsageError);
      expect(() => parseArgs([...REQUIRED, '--session', sid, '--branch', 'b'], opts)).toThrow(/--session/);
    },
  );

  test('a harness with whitespace cannot smuggle a bad session id via the prefix', () => {
    const argv = [...REQUIRED];
    argv[argv.indexOf('--harness') + 1] = 'my harness';
    expect(() => parseArgs([...argv, '--branch', 'b'], opts)).toThrow(UsageError);
  });

  test.each(['--harness', '--provider', '--model', '--in', '--out', '--cache-read'])(
    'missing %s -> UsageError',
    (flag) => {
      const argv = [...REQUIRED];
      argv.splice(argv.indexOf(flag), 2);
      expect(() => parseArgs(argv, opts)).toThrow(UsageError);
      expect(() => parseArgs(argv, opts)).toThrow(/Usage:/);
    },
  );

  test.each([['-5'], ['1.5'], ['abc'], ['']])('invalid token value %p rejected', (v) => {
    const argv = [...REQUIRED];
    argv[argv.indexOf('--in') + 1] = v;
    expect(() => parseArgs(argv, opts)).toThrow(UsageError);
  });

  test('rejects bad date, unknown flag, dangling flag, empty value', () => {
    expect(() => parseArgs([...REQUIRED, '--date', '2026-13-45'], opts)).toThrow(/date/);
    expect(() => parseArgs([...REQUIRED, '--date', 'yesterday'], opts)).toThrow(UsageError);
    expect(() => parseArgs([...REQUIRED, '--bogus', 'x'], opts)).toThrow(/Unknown flag/);
    expect(() => parseArgs([...REQUIRED, '--tier'], opts)).toThrow(UsageError);
    expect(() => parseArgs([...REQUIRED, '--branch', ' '], opts)).toThrow(UsageError);
  });

  test('--tier accepts standard|fast|batch and rejects others', () => {
    for (const t of ['standard', 'fast', 'batch'])
      expect(parseArgs([...REQUIRED, '--tier', t], opts).serviceTier).toBe(t);
    expect(() => parseArgs([...REQUIRED, '--tier', 'turbo'], opts)).toThrow(/--tier must be one of/);
  });

  test('detached HEAD / no git without --branch errors asking for --branch', () => {
    expect(() => parseArgs(REQUIRED, { now: NOW, getBranch: () => 'HEAD' })).toThrow(/--branch/);
    expect(() => parseArgs(REQUIRED, { now: NOW, getBranch: () => null })).toThrow(/--branch/);
  });
});

describe('record', () => {
  const rows = () => parseCostLog(fs.readFileSync(logPath, 'utf8'));

  test('appends one priced row with hand-computed cost', () => {
    const args = parseArgs(REQUIRED, opts);
    const row = record({ args, config: {}, logPath, now: NOW, format: false });
    // sonnet-5-5: in 2 + cacheRead 0.1*2 + out 10*0.1 = 2 + 0.2 + 1 = 3.2
    expect(row.costUsd).toBeCloseTo(3.2, 6);
    expect(row.source).toBe('computed-approx');
    const text = fs.readFileSync(logPath, 'utf8');
    expect(text.split('\n').filter((l) => l.startsWith('| 2026-12-07')).length).toBe(1);
    expect(text).toContain(
      '| warp:manual-20261207T102030Z | feature/x | 1000000 | 100000 | 2000000 | 3.2000 | claude-sonnet-5-5 | anthropic | warp |',
    );
    expect(rows()).toHaveLength(1);
  });

  test('unknown model falls back and flags it', () => {
    const args = parseArgs(
      REQUIRED.map((v) => (v === 'claude-sonnet-5-5' ? 'mystery-model' : v)),
      opts,
    );
    const row = record({ args, config: {}, logPath, now: NOW, format: false });
    expect(row.source).toBe('fallback');
    expect(row.model).toBe('mystery-model');
  });
});

describe('main (spawned)', () => {
  const run = (argv) =>
    spawnSync('node', [SCRIPT, ...argv, '--log', logPath, '--no-format'], { encoding: 'utf8', cwd: dir });

  test('success prints one-line summary and appends', () => {
    const r = run([...REQUIRED, '--branch', 'feature/y', '--date', '2026-12-01']);
    expect(r.status).toBe(0);
    expect(r.stdout.trim().split('\n')).toHaveLength(1);
    expect(r.stdout).toMatch(/claude-sonnet-5-5.*\$3\.2000.*computed-approx/);
    expect(fs.readFileSync(logPath, 'utf8')).toContain('feature/y');
  });

  test('unknown model prints visible warning', () => {
    const r = run(REQUIRED.map((v) => (v === 'claude-sonnet-5-5' ? 'mystery-model' : v)).concat(['--branch', 'b']));
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/WARNING.*mystery-model/);
  });

  test('missing required flag exits 2 with usage and writes nothing', () => {
    const r = run(['--harness', 'warp']);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/Usage:/);
    expect(fs.existsSync(logPath)).toBe(false);
  });
});
