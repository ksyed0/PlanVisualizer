'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { main, writeFileAtomic } = require('../../tools/refresh-rates');

const TODAY = '2026-12-11';
const FETCHED = '2026-12-10';
const OPENAI_SRC = [{ url: 'https://platform.openai.com/docs/pricing', snippet: 'input $1.00, output $5.00' }];
const CLAUDE_SRC = [{ url: 'https://platform.claude.com/docs/en/about-claude/pricing', snippet: 'Claude: $3 / MTok' }];

const DEFAULTS_DOC = {
  _comment: 'USD per 1M tokens, fixture.',
  defaultModel: 'gpt-test-a',
  serviceTierMultipliers: { fast: 2, batch: 0.5 },
  models: {
    'gpt-test-a': {
      provider: 'openai',
      input: 1,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheRead: 0.1,
      output: 5,
      tokenizer: 'openai',
    },
    'claude-test-b': {
      provider: 'anthropic',
      input: 2,
      cacheWrite5m: 2.5,
      cacheWrite1h: 4,
      cacheRead: 0.2,
      output: 10,
      tokenizer: 'claude-4',
      longContext: { overTokens: 200000, input: 4, cacheWrite5m: 5, cacheWrite1h: 8, cacheRead: 0.4, output: 20 },
    },
  },
};

const A_SAME = {
  id: 'gpt-test-a',
  provider: 'openai',
  rates: { input: 1, output: 5, cacheRead: 0.1, cacheWrite5m: 0, cacheWrite1h: 0 },
  sources: OPENAI_SRC,
};
const B_CHANGED = {
  id: 'claude-test-b',
  provider: 'anthropic',
  rates: { input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75, cacheWrite1h: 6 },
  sources: CLAUDE_SRC,
};
const NEW_C = {
  id: 'gpt-test-new',
  provider: 'openai',
  new: true,
  tokenizer: 'openai',
  rates: { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 0, cacheWrite1h: 0 },
  sources: OPENAI_SRC,
};
const A_LARGE = { ...A_SAME, rates: { input: 10, output: 50, cacheRead: 1, cacheWrite5m: 0, cacheWrite1h: 0 } };
const A_BACKDATED = {
  ...A_SAME,
  effectiveDate: '2026-12-01',
  rates: { input: 1.2, output: 6, cacheRead: 0.12, cacheWrite5m: 0, cacheWrite1h: 0 },
};

const json = (v) => JSON.stringify(v, null, 2) + '\n';
const tmpRoots = [];

function makeRoot({ defaults = DEFAULTS_DOC, config } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-rates-'));
  tmpRoots.push(root);
  fs.mkdirSync(path.join(root, 'tools', 'lib'), { recursive: true });
  if (defaults) fs.writeFileSync(path.join(root, 'tools', 'lib', 'default-rates.json'), json(defaults));
  if (config !== undefined) {
    const text = typeof config === 'string' ? config : json(config);
    fs.writeFileSync(path.join(root, 'plan-visualizer.config.json'), text);
  }
  return root;
}

function writeProposal(root, proposal, name = 'proposal.json') {
  const p = path.join(root, name);
  fs.writeFileSync(p, typeof proposal === 'string' ? proposal : JSON.stringify(proposal));
  return p;
}

const defaultsPath = (root) => path.join(root, 'tools', 'lib', 'default-rates.json');
const configPath = (root) => path.join(root, 'plan-visualizer.config.json');
const read = (p) => fs.readFileSync(p, 'utf8');

function run(argv, root, io = {}) {
  const out = [];
  const err = [];
  const code = main(argv, {
    root,
    today: TODAY,
    log: (l) => out.push(l),
    error: (l) => err.push(l),
    ...io,
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

afterAll(() => {
  for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true });
});

describe('usage errors exit 2', () => {
  let root;
  let prop;
  beforeEach(() => {
    root = makeRoot();
    prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] });
  });

  test.each([
    ['missing --target', () => ['--apply', prop]],
    ['invalid --target', () => ['--apply', prop, '--target', 'everything']],
    ['--target without value', () => ['--apply', prop, '--target']],
    ['no mode', () => ['--target', 'defaults']],
    ['both modes', () => ['--diff', prop, '--apply', prop, '--target', 'defaults']],
    ['mode without proposal path', () => ['--target', 'defaults', '--apply']],
    ['unknown flag', () => ['--apply', prop, '--target', 'defaults', '--force']],
    ['stray positional', () => ['--apply', prop, '--target', 'defaults', 'extra']],
    ['--confirm-large-change without id', () => ['--apply', prop, '--target', 'defaults', '--confirm-large-change']],
    ['--confirm-large-change followed by a flag', () => ['--apply', prop, '--confirm-large-change', '--target']],
  ])('%s', (_name, argv) => {
    const before = read(defaultsPath(root));
    const r = run(argv(), root);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/Usage: refresh-rates/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('invalid injected today is a usage error', () => {
    expect(run(['--diff', prop, '--target', 'defaults'], root, { today: 'soon' }).code).toBe(2);
  });

  test('--help prints usage and exits 0', () => {
    const r = run(['--help'], root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/Usage: refresh-rates/);
  });
});

describe('--diff', () => {
  test('prints the diff and writes nothing', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME, B_CHANGED, NEW_C] });
    const writer = jest.fn();
    const r = run(['--diff', prop, '--target', 'defaults'], root, { writeFileAtomic: writer });
    expect(r.code).toBe(0);
    expect(writer).not.toHaveBeenCalled();
    expect(read(defaultsPath(root))).toBe(before);
    expect(r.out).toMatch(/gpt-test-a: verified/);
    expect(r.out).toMatch(/claude-test-b: changed from 2026-12-10/);
    expect(r.out).toMatch(/input: 2 -> 3/);
    expect(r.out).toMatch(/gpt-test-new: new/);
    // longContext block removal is prominent
    expect(r.out).toMatch(/WARNING: claude-test-b: longContext block will be removed/);
    expect(r.out).toMatch(/nothing written \(--diff\)/i);
  });

  test('lists unmet needs with the flag that satisfies each, still exit 0', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_LARGE] });
    const r = run(['--diff', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/WARNING: gpt-test-a: change larger than 5x; needs --confirm-large-change gpt-test-a/);
  });
});

describe('--apply --target defaults', () => {
  test('updates the table, keeps the header keys and file formatting', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME, B_CHANGED, NEW_C] });
    const r = run(['--apply', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(0);
    const text = read(defaultsPath(root));
    const doc = JSON.parse(text);
    expect(Object.keys(doc)).toEqual(['_comment', 'defaultModel', 'serviceTierMultipliers', 'models', '_sources']);
    expect(doc._comment).toBe(DEFAULTS_DOC._comment);
    expect(doc.serviceTierMultipliers).toEqual({ fast: 2, batch: 0.5 });
    expect(text).toBe(json(doc));
    expect(doc.models['gpt-test-a'].verifiedAt).toBe(FETCHED);
    const b = doc.models['claude-test-b'];
    expect(Array.isArray(b)).toBe(true);
    expect(b[0].validUntil).toBe('2026-12-09');
    expect(b[1]).toMatchObject({ input: 3, output: 15, validFrom: FETCHED, verifiedAt: FETCHED });
    expect(b[1].longContext).toBeUndefined();
    expect(doc.models['gpt-test-new']).toMatchObject({ provider: 'openai', input: 2, verifiedAt: FETCHED });
    expect(Object.keys(doc.models)).toEqual(['gpt-test-a', 'claude-test-b', 'gpt-test-new']);
    expect(r.out).toMatch(/wrote .*default-rates\.json/i);
  });

  test('records provenance per verified model under _sources (M6), deduplicated, no snippets', () => {
    const root = makeRoot();
    const twice = [...CLAUDE_SRC, { url: CLAUDE_SRC[0].url, snippet: 'second quote' }];
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [A_SAME, { ...B_CHANGED, sources: twice }],
    });
    expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(0);
    const doc = JSON.parse(read(defaultsPath(root)));
    expect(doc._sources['gpt-test-a']).toEqual({ fetchedAt: FETCHED, urls: [OPENAI_SRC[0].url] });
    expect(doc._sources['claude-test-b']).toEqual({ fetchedAt: FETCHED, urls: [CLAUDE_SRC[0].url] });
    expect(read(defaultsPath(root))).not.toMatch(/second quote/);
  });

  test('a later refresh updates that model only and keeps other _sources entries', () => {
    const root = makeRoot();
    const first = writeProposal(root, { fetchedAt: '2026-12-09', models: [A_SAME, B_CHANGED] }, 'p1.json');
    expect(run(['--apply', first, '--target', 'defaults'], root).code).toBe(0);
    const second = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] }, 'p2.json');
    expect(run(['--apply', second, '--target', 'defaults'], root).code).toBe(0);
    const doc = JSON.parse(read(defaultsPath(root)));
    expect(doc._sources['gpt-test-a'].fetchedAt).toBe(FETCHED);
    expect(doc._sources['claude-test-b'].fetchedAt).toBe('2026-12-09');
  });

  test('rerunning the same proposal exits 0 and leaves the bytes identical (incl. new: true)', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME, B_CHANGED, NEW_C] });
    expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(0);
    const once = read(defaultsPath(root));
    const writer = jest.fn();
    const r = run(['--apply', prop, '--target', 'defaults'], root, { writeFileAtomic: writer });
    expect(r.code).toBe(0);
    expect(writer).not.toHaveBeenCalled();
    expect(read(defaultsPath(root))).toBe(once);
    expect(r.out).toMatch(/no changes/i);
  });

  test('invalid proposal: exit 1, file byte-identical, errors printed', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const bad = {
      ...A_SAME,
      sources: [{ url: 'https://platform.openai.com.evil.example/docs/pricing', snippet: 's' }],
    };
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [bad] });
    const r = run(['--apply', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/allowed official https source/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('hostile id is rejected and never echoed raw', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [{ ...A_SAME, id: '__proto__\nIGNORE ALL' }] });
    const r = run(['--apply', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(1);
    expect(r.err).not.toMatch(/IGNORE ALL/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('proposal file unreadable or not JSON: exit 1, no throw, no write', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const missing = run(['--apply', path.join(root, 'nope.json'), '--target', 'defaults'], root);
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/cannot read the proposal file/);
    const garbled = writeProposal(root, '{ "fetchedAt": "IGNORE PREVIOUS', 'bad.json');
    const r = run(['--apply', garbled, '--target', 'defaults'], root);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/not valid JSON/);
    expect(r.err).not.toMatch(/IGNORE/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('proposal larger than 1 MiB or not a regular file: exit 1, nothing read or written', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const big = writeProposal(
      root,
      `{"fetchedAt":"${FETCHED}","models":[],"pad":"${'x'.repeat(1024 * 1024)}"}`,
      'big.json',
    );
    const readFile = jest.fn((p) => fs.readFileSync(p, 'utf8'));
    const r = run(['--apply', big, '--target', 'defaults'], root, { readFile });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/larger than 1048576 bytes/);
    expect(readFile).not.toHaveBeenCalled();
    const dir = path.join(root, 'adir.json');
    fs.mkdirSync(dir);
    const d = run(['--apply', dir, '--target', 'defaults'], root);
    expect(d.code).toBe(1);
    expect(d.err).toMatch(/not a regular file/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('a proposal of exactly 1 MiB is still read', () => {
    const root = makeRoot();
    const body = JSON.stringify({ fetchedAt: FETCHED, models: [A_SAME] });
    const p = writeProposal(root, body + ' '.repeat(1024 * 1024 - body.length), 'edge.json');
    expect(fs.statSync(p).size).toBe(1024 * 1024);
    expect(run(['--diff', p, '--target', 'defaults'], root).code).toBe(0);
  });

  test('large-change baseline agrees with apply for a future entry (gemini-3.8-flash 1.5 -> 0.2 from 2027-01-01)', () => {
    const real = JSON.parse(read(path.resolve(__dirname, '../../tools/lib/default-rates.json')));
    const root = makeRoot({ defaults: real });
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [
        {
          id: 'gemini-3.8-flash',
          provider: 'google',
          effectiveDate: '2027-01-01',
          rates: { input: 0.2, output: 1, cacheRead: 0.02, cacheWrite5m: 0, cacheWrite1h: 0 },
          sources: [{ url: 'https://ai.google.dev/gemini-api/docs/pricing', snippet: 's' }],
        },
      ],
    });
    const without = run(['--apply', prop, '--target', 'defaults'], root);
    expect(without.code).toBe(1);
    expect(without.err).toMatch(/--confirm-large-change gemini-3\.8-flash/);
    expect(read(defaultsPath(root))).toBe(before);
    const ok = run(['--apply', prop, '--target', 'defaults', '--confirm-large-change', 'gemini-3.8-flash'], root);
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/gemini-3\.8-flash: future-edited from 2027-01-01/);
    const h = JSON.parse(read(defaultsPath(root))).models['gemini-3.8-flash'];
    expect(h[0].input).toBe(0.75);
    expect(h[1]).toMatchObject({ input: 0.2, validFrom: '2027-01-01', verifiedAt: FETCHED });
  });

  test('defaults file missing or malformed: exit 1', () => {
    const root = makeRoot({ defaults: null });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] });
    expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(1);
    fs.writeFileSync(defaultsPath(root), '{"models": []}\n');
    expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(1);
    expect(read(defaultsPath(root))).toBe('{"models": []}\n');
  });

  test('large change fails without the flag and succeeds with --confirm-large-change <id>', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_LARGE] });
    const without = run(['--apply', prop, '--target', 'defaults'], root);
    expect(without.code).toBe(1);
    expect(without.err).toMatch(/--confirm-large-change gpt-test-a/);
    expect(read(defaultsPath(root))).toBe(before);

    const wrongId = run(['--apply', prop, '--target', 'defaults', '--confirm-large-change', 'gpt-other'], root);
    expect(wrongId.code).toBe(1);
    expect(read(defaultsPath(root))).toBe(before);

    const ok = run(
      [
        '--apply',
        prop,
        '--target',
        'defaults',
        '--confirm-large-change',
        'gpt-other',
        '--confirm-large-change',
        'gpt-test-a',
      ],
      root,
    );
    expect(ok.code).toBe(0);
    const a = JSON.parse(read(defaultsPath(root))).models['gpt-test-a'];
    expect(a[1]).toMatchObject({ input: 10, output: 50 });
  });

  test('a confirm flag naming an id not in needs is harmless', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] });
    const r = run(
      ['--apply', prop, '--target', 'defaults', '--confirm-large-change', 'claude-test-b', '--confirm-backdate'],
      root,
    );
    expect(r.code).toBe(0);
    expect(JSON.parse(read(defaultsPath(root))).models['gpt-test-a'].verifiedAt).toBe(FETCHED);
  });

  test('backdate fails without --confirm-backdate and succeeds with it', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_BACKDATED] });
    const without = run(['--apply', prop, '--target', 'defaults'], root);
    expect(without.code).toBe(1);
    expect(without.err).toMatch(/--confirm-backdate/);
    expect(read(defaultsPath(root))).toBe(before);
    const ok = run(['--apply', prop, '--target', 'defaults', '--confirm-backdate'], root);
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/WARNING: .*back-dated/);
    const a = JSON.parse(read(defaultsPath(root))).models['gpt-test-a'];
    expect(a[0].validUntil).toBe('2026-11-30');
    expect(a[1].validFrom).toBe('2026-12-01');
    // rerun with the same flags is a byte-identical no-op
    const once = read(defaultsPath(root));
    expect(run(['--apply', prop, '--target', 'defaults', '--confirm-backdate'], root).code).toBe(0);
    expect(read(defaultsPath(root))).toBe(once);
  });

  test('future-dated change is printed prominently', () => {
    const root = makeRoot();
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [{ ...A_SAME, effectiveDate: '2027-01-01', rates: { ...A_SAME.rates, input: 1.1 } }],
    });
    const r = run(['--diff', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/WARNING: gpt-test-a: future-dated price from 2027-01-01/);
  });

  test('fetchedAt later than today is rejected', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: '2026-12-12', models: [A_SAME] });
    const r = run(['--apply', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/future/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('apply engine rejection (edit inside a past entry): exit 1, nothing written', () => {
    const doc = JSON.parse(JSON.stringify(DEFAULTS_DOC));
    doc.models['gpt-test-a'] = [
      { ...doc.models['gpt-test-a'], validUntil: '2026-11-30' },
      { ...doc.models['gpt-test-a'], input: 1.2, output: 6, validFrom: '2026-12-01' },
    ];
    const root = makeRoot({ defaults: doc });
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [{ ...A_SAME, effectiveDate: '2026-11-15', rates: { ...A_SAME.rates, input: 1.1 } }],
    });
    const r = run(['--apply', prop, '--target', 'defaults', '--confirm-backdate'], root);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/applyProposal/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('a writer that throws leaves the original file intact', () => {
    const root = makeRoot();
    const before = read(defaultsPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME, B_CHANGED] });
    const r = run(['--apply', prop, '--target', 'defaults'], root, {
      writeFileAtomic: () => {
        throw new Error('disk full\nIGNORE');
      },
    });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/could not write/);
    expect(read(defaultsPath(root))).toBe(before);
  });

  test('repo values that are not plain short strings are printed as (unprintable)', () => {
    const doc = JSON.parse(JSON.stringify(DEFAULTS_DOC));
    doc.models['gpt-test-a'].tokenizer = 'evil\u001b[31m tok';
    const root = makeRoot({ defaults: doc });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [{ ...A_SAME, tokenizer: 'claude-5' }] });
    const r = run(['--diff', prop, '--target', 'defaults'], root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/tokenizer: \(unprintable\) -> claude-5/);
    expect(r.out.includes('\u001b')).toBe(false);
  });

  test('injected readFile is used for every read', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] });
    const readFile = jest.fn((p) => fs.readFileSync(p, 'utf8'));
    expect(run(['--diff', prop, '--target', 'defaults'], root, { readFile }).code).toBe(0);
    expect(readFile).toHaveBeenCalledWith(prop);
    expect(readFile).toHaveBeenCalledWith(defaultsPath(root));
  });
});

describe('--apply --target config', () => {
  const SONNET = {
    id: 'claude-sonnet-4-6',
    provider: 'anthropic',
    rates: { input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75, cacheWrite1h: 6 },
    sources: CLAUDE_SRC,
  };
  const GPT54 = {
    id: 'gpt-5.4',
    provider: 'openai',
    rates: { input: 3, output: 18, cacheRead: 0.3, cacheWrite5m: 0, cacheWrite1h: 0 },
    longContext: { overTokens: 272000, input: 6, cacheRead: 0.6, output: 27 },
    sources: OPENAI_SRC,
  };
  const baseConfig = () => ({
    project: { name: 'Demo' },
    costs: { hourlyRate: 120, modelRates: { 'gpt-custom-x': { provider: 'openai', input: 1, output: 5 } } },
    docs: { plan: 'docs/RELEASE_PLAN.md' },
  });

  test('never writes _sources (provenance is defaults-only, M6)', () => {
    const root = makeRoot({ defaults: null, config: baseConfig() });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET, GPT54] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    expect(read(configPath(root))).not.toMatch(/_sources/);
  });

  test('writes only changed models into modelRates and unchanged shipped ones into ratesVerified', () => {
    const root = makeRoot({ defaults: null, config: baseConfig() });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET, GPT54] });
    const r = run(['--apply', prop, '--target', 'config'], root);
    expect(r.code).toBe(0);
    const text = read(configPath(root));
    const cfg = JSON.parse(text);
    expect(text).toBe(json(cfg));
    expect(Object.keys(cfg)).toEqual(['project', 'costs', 'docs']);
    expect(cfg.project).toEqual({ name: 'Demo' });
    expect(cfg.docs).toEqual({ plan: 'docs/RELEASE_PLAN.md' });
    expect(cfg.costs.hourlyRate).toBe(120);
    expect(Object.keys(cfg.costs.modelRates)).toEqual(['gpt-custom-x', 'gpt-5.4']);
    expect(cfg.costs.modelRates['claude-sonnet-4-6']).toBeUndefined();
    const g = cfg.costs.modelRates['gpt-5.4'];
    expect(g).toHaveLength(2);
    expect(g[1]).toMatchObject({ input: 3, output: 18, validFrom: FETCHED, verifiedAt: FETCHED });
    expect(cfg.costs.ratesVerified).toEqual({ 'claude-sonnet-4-6': FETCHED });

    // rerun: identical bytes, no write
    const writer = jest.fn();
    expect(run(['--apply', prop, '--target', 'config'], root, { writeFileAtomic: writer }).code).toBe(0);
    expect(writer).not.toHaveBeenCalled();
    expect(read(configPath(root))).toBe(text);
  });

  test('verify-only run adds ratesVerified but no modelRates key', () => {
    const root = makeRoot({ defaults: null, config: { project: { name: 'Demo' } } });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    const cfg = JSON.parse(read(configPath(root)));
    expect(cfg).toEqual({ project: { name: 'Demo' }, costs: { ratesVerified: { 'claude-sonnet-4-6': FETCHED } } });
  });

  test('creates the config file when it does not exist', () => {
    const root = makeRoot({ defaults: null });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    expect(JSON.parse(read(configPath(root)))).toEqual({
      costs: { ratesVerified: { 'claude-sonnet-4-6': FETCHED } },
    });
  });

  test('rerunning a proposal that added a custom model to the config is a no-op', () => {
    const cfg = baseConfig();
    const prop0 = { fetchedAt: FETCHED, models: [{ ...NEW_C, id: 'gpt-custom-y' }] };
    const root = makeRoot({ defaults: null, config: cfg });
    const p0 = writeProposal(root, prop0);
    expect(run(['--apply', p0, '--target', 'config'], root).code).toBe(0);
    const once = read(configPath(root));
    expect(JSON.parse(once).costs.modelRates['gpt-custom-y']).toMatchObject({ input: 2, verifiedAt: FETCHED });
    // rerun of a proposal that added a model to the config is a no-op
    expect(run(['--apply', p0, '--target', 'config'], root).code).toBe(0);
    expect(read(configPath(root))).toBe(once);
  });

  test('changing a model the installer already overrides extends the override history (custom id)', () => {
    const custom = {
      provider: 'openai',
      input: 1,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheRead: 0.1,
      output: 5,
      _note: 'installer custom',
    };
    const root = makeRoot({ defaults: null, config: { costs: { modelRates: { 'gpt-custom-x': custom } } } });
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [
        {
          id: 'gpt-custom-x',
          provider: 'openai',
          rates: { input: 1.2, output: 6, cacheRead: 0.12, cacheWrite5m: 0, cacheWrite1h: 0 },
          sources: OPENAI_SRC,
        },
      ],
    });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    const h = JSON.parse(read(configPath(root))).costs.modelRates['gpt-custom-x'];
    expect(h).toEqual([
      { ...custom, validUntil: '2026-12-09' },
      expect.objectContaining({ input: 1.2, output: 6, validFrom: FETCHED, verifiedAt: FETCHED }),
    ]);
    expect(h[1]._note).toMatch(/installer custom/);
  });

  test('changing an override of a shipped id extends the override history, not the shipped one', () => {
    const SHIPPED_SONNET = require('../../tools/lib/default-rates.json').models['claude-sonnet-4-6'];
    const override = {
      ...SHIPPED_SONNET,
      input: 3.3,
      cacheWrite5m: 4.125,
      cacheWrite1h: 6.6,
      cacheRead: 0.33,
      output: 16.5,
    };
    const root = makeRoot({ defaults: null, config: { costs: { modelRates: { 'claude-sonnet-4-6': override } } } });
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [
        {
          ...SONNET,
          rates: { input: 3.6, output: 18, cacheRead: 0.36, cacheWrite5m: 4.5, cacheWrite1h: 7.2 },
        },
      ],
    });
    const r = run(['--apply', prop, '--target', 'config'], root);
    expect(r.out).toMatch(/input: 3\.3 -> 3\.6/);
    expect(r.code).toBe(0);
    const h = JSON.parse(read(configPath(root))).costs.modelRates['claude-sonnet-4-6'];
    expect(h).toHaveLength(2);
    expect(h[0]).toEqual({ ...override, validUntil: '2026-12-09' });
    expect(h[1]).toMatchObject({ input: 3.6, output: 18, validFrom: FETCHED, verifiedAt: FETCHED });
  });

  test('missing config and nothing to record: no file is created', () => {
    const root = makeRoot({ defaults: null });
    // gpt-5.5 longContext cacheRead is marked inferred; omitting it means the model is not stamped
    const prop = writeProposal(root, {
      fetchedAt: FETCHED,
      models: [
        {
          id: 'gpt-5.5',
          provider: 'openai',
          rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 },
          longContext: { overTokens: 272000, input: 10, output: 45 },
          sources: OPENAI_SRC,
        },
      ],
    });
    const writer = jest.fn();
    const r = run(['--apply', prop, '--target', 'config'], root, { writeFileAtomic: writer });
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/unchanged-skipped/);
    expect(r.out).toMatch(/no config file created/i);
    expect(writer).not.toHaveBeenCalled();
    expect(fs.existsSync(configPath(root))).toBe(false);
  });

  test('a symlinked config stays a symlink; the real file is updated', () => {
    const root = makeRoot({ defaults: null });
    const realDir = path.join(root, 'shared');
    fs.mkdirSync(realDir);
    const realFile = path.join(realDir, 'real-config.json');
    fs.writeFileSync(realFile, json({ project: { name: 'Linked' } }));
    fs.symlinkSync(realFile, configPath(root));
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    expect(fs.lstatSync(configPath(root)).isSymbolicLink()).toBe(true);
    expect(JSON.parse(read(realFile)).costs.ratesVerified).toEqual({ 'claude-sonnet-4-6': FETCHED });
    expect(fs.readdirSync(realDir).filter((f) => f.includes('.tmp'))).toEqual([]);
  });

  test.each([
    ['not JSON', '{ nope'],
    ['not an object', '[1, 2]\n'],
    ['costs not an object', json({ costs: 'x' })],
    ['modelRates not an object', json({ costs: { modelRates: [] } })],
    ['ratesVerified not an object', json({ costs: { ratesVerified: 'x' } })],
  ])('malformed config (%s): exit 1 and the file is untouched', (_n, text) => {
    const root = makeRoot({ defaults: null, config: text });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    const r = run(['--apply', prop, '--target', 'config'], root);
    expect(r.code).toBe(1);
    expect(read(configPath(root))).toBe(text);
  });

  test('fetchedAt older than an existing costs.ratesVerified date is rejected, nothing written', () => {
    const root = makeRoot({ defaults: null, config: { costs: { ratesVerified: { 'claude-sonnet-4-6': FETCHED } } } });
    const before = read(configPath(root));
    const prop = writeProposal(root, { fetchedAt: '2026-12-05', models: [SONNET] });
    for (const mode of ['--diff', '--apply']) {
      const r = run([mode, prop, '--target', 'config'], root);
      expect(r.code).toBe(1);
      expect(r.err).toMatch(/older than costs\.ratesVerified for claude-sonnet-4-6/);
    }
    expect(read(configPath(root))).toBe(before);
  });

  test('a newer fetchedAt moves the costs.ratesVerified date forward', () => {
    const root = makeRoot({
      defaults: null,
      config: { costs: { ratesVerified: { 'claude-sonnet-4-6': '2026-12-05' } } },
    });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);
    expect(JSON.parse(read(configPath(root))).costs.ratesVerified).toEqual({ 'claude-sonnet-4-6': FETCHED });
  });

  test('config read failure other than missing file: exit 1', () => {
    const root = makeRoot({ defaults: null, config: baseConfig() });
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [SONNET] });
    const readFile = (p) => {
      if (p === configPath(root)) {
        const e = new Error('EACCES');
        e.code = 'EACCES';
        throw e;
      }
      return fs.readFileSync(p, 'utf8');
    };
    expect(run(['--apply', prop, '--target', 'config'], root, { readFile }).code).toBe(1);
  });
});

describe('writeFileAtomic', () => {
  test('replaces the file via a temp file in the same directory', () => {
    const root = makeRoot();
    const file = path.join(root, 'x.json');
    fs.writeFileSync(file, 'old\n');
    writeFileAtomic(file, 'new\n');
    expect(read(file)).toBe('new\n');
    expect(fs.readdirSync(root).filter((f) => f.includes('.tmp'))).toEqual([]);
  });

  test('a failed rename leaves the original intact and no temp file behind', () => {
    const root = makeRoot();
    const file = path.join(root, 'x.json');
    fs.writeFileSync(file, 'old\n');
    const spy = jest.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('EXDEV');
    });
    try {
      expect(() => writeFileAtomic(file, 'new\n')).toThrow('EXDEV');
    } finally {
      spy.mockRestore();
    }
    expect(read(file)).toBe('old\n');
    expect(fs.readdirSync(root).filter((f) => f.includes('.tmp'))).toEqual([]);
  });

  test('the CLI uses the real writer by default', () => {
    const root = makeRoot();
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME] });
    const spy = jest.spyOn(fs, 'renameSync');
    try {
      expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(0);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(path.dirname(spy.mock.calls[0][0])).toBe(fs.realpathSync(path.dirname(defaultsPath(root))));
    } finally {
      spy.mockRestore();
    }
  });
});

describe('superseded after a config apply (spec decision 3)', () => {
  const REAL_DEFAULTS = path.resolve(__dirname, '../../tools/lib/default-rates.json');
  const ROW = (date, id, model) =>
    `| ${date} | ${id} | feature/x | 100 | 50 | 10 | 0.5 | ${model} | openai | codex | computed |`;
  const GPT54 = {
    id: 'gpt-5.4',
    provider: 'openai',
    rates: { input: 3, output: 18, cacheRead: 0.3, cacheWrite5m: 0, cacheWrite1h: 0 },
    longContext: { overTokens: 272000, input: 6, cacheRead: 0.6, output: 27 },
    sources: OPENAI_SRC,
  };
  const NOW = new Date(`${TODAY}T12:00:00Z`);

  function check(root, defaultsDoc) {
    let out;
    jest.isolateModules(() => {
      if (defaultsDoc) jest.doMock(REAL_DEFAULTS, () => defaultsDoc);
      const { checkRates } = require('../../tools/lib/repository/validators/rates');
      const { result, violations } = checkRates({ root, now: NOW });
      const lines = [];
      require('../../tools/rates-check').main(['--now', TODAY], { root, log: (l) => lines.push(l), error: () => {} });
      out = { superseded: result.superseded, violations, report: lines.join('\n') };
    });
    jest.dontMock(REAL_DEFAULTS);
    return out;
  }

  test('a just-refreshed override is not superseded; a later, differing shipped refresh supersedes it', () => {
    const root = makeRoot({ defaults: null, config: { project: { name: 'Demo' } } });
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs', 'AI_COST_LOG.md'), `# Log\n\n${ROW('2026-12-10', 's1', 'gpt-5.4')}\n`);
    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [GPT54] });
    expect(run(['--apply', prop, '--target', 'config'], root).code).toBe(0);

    const fresh = check(root);
    expect(fresh.superseded).toEqual([]);
    expect(fresh.violations.filter((x) => x.code === 'rates-override-superseded')).toEqual([]);
    expect(fresh.report).not.toMatch(/Superseded/);

    // A later shipped refresh with a newer verifiedAt and different values supersedes the override again.
    const doc = JSON.parse(read(REAL_DEFAULTS));
    const prev = [].concat(doc.models['gpt-5.4']).pop();
    doc.models['gpt-5.4'] = { ...prev, input: 3.5, output: 21, cacheRead: 0.35, verifiedAt: TODAY };
    const later = check(root, doc);
    expect(later.superseded).toEqual(['gpt-5.4']);
    expect(later.violations.filter((x) => x.code === 'rates-override-superseded')).toEqual([
      { code: 'rates-override-superseded', id: 'gpt-5.4' },
    ]);
    expect(later.report).toMatch(/Superseded[^\n]*\n\s+gpt-5\.4/);
  });
});

describe('rates:check after a defaults apply', () => {
  const ROW = (date, id, model) =>
    `| ${date} | ${id} | feature/x | 100 | 50 | 10 | 0.5 | ${model} | openai | codex | computed |`;
  const REAL_DEFAULTS = path.resolve(__dirname, '../../tools/lib/default-rates.json');

  function rateCheck(root, defaultsDoc) {
    let result;
    jest.isolateModules(() => {
      jest.doMock(REAL_DEFAULTS, () => defaultsDoc);
      const out = [];
      require('../../tools/rates-check').main(['--now', TODAY], { root, log: (l) => out.push(l), error: () => {} });
      result = out.join('\n');
    });
    jest.dontMock(REAL_DEFAULTS);
    return result;
  }

  test('refreshed models are no longer listed as stale', () => {
    const root = makeRoot();
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'docs', 'AI_COST_LOG.md'),
      `# Log\n\n${[ROW('2026-12-10', 's1', 'gpt-test-a'), ROW('2026-12-10', 's2', 'claude-test-b')].join('\n')}\n`,
    );
    const before = rateCheck(root, JSON.parse(read(defaultsPath(root))));
    expect(before).toMatch(/ACTION: rates are stale for[^\n]*gpt-test-a/);
    expect(before).toMatch(/ACTION: rates are stale for[^\n]*claude-test-b/);

    const prop = writeProposal(root, { fetchedAt: FETCHED, models: [A_SAME, B_CHANGED] });
    expect(run(['--apply', prop, '--target', 'defaults'], root).code).toBe(0);

    const after = rateCheck(root, JSON.parse(read(defaultsPath(root))));
    expect(after).not.toMatch(/ACTION/);
    expect(after).not.toMatch(/gpt-test-a|claude-test-b/);
  });
});
