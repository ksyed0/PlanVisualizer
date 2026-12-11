'use strict';

const {
  validateProposal,
  deriveTokenizers,
  ALLOWED_SOURCES,
  OUTPUT_INPUT_RATIO_RANGE,
} = require('../../tools/lib/rates-proposal');
const { DEFAULT_TOKENIZER_FACTORS } = require('../../tools/lib/compute-costs');
const DEFAULTS = require('../../tools/lib/default-rates.json');
const VALID = require('../fixtures/rates/proposal-valid.json');

const TABLE = DEFAULTS.models;
const ctx = (over = {}) => ({
  table: TABLE,
  today: '2026-12-09',
  allowedHosts: ALLOWED_SOURCES,
  tokenizers: deriveTokenizers(TABLE),
  ...over,
});
const clone = (v) => JSON.parse(JSON.stringify(v));
const SRC = [{ url: 'https://platform.claude.com/docs/en/about-claude/pricing', snippet: 'price' }];
const model = (over = {}) => ({
  id: 'claude-opus-5-6',
  provider: 'anthropic',
  new: true,
  rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 },
  sources: clone(SRC),
  ...over,
});
const prop = (m, over = {}) => ({ fetchedAt: '2026-12-09', models: [m], ...over });
const rejects = (p, pattern, c = ctx()) => {
  const r = validateProposal(p, c);
  expect(r.ok).toBe(false);
  expect(r.errors.join('\n')).toMatch(pattern);
};

describe('deriveTokenizers', () => {
  test('is the factor keys plus tokenizer values in the table (incl. arrays)', () => {
    const t = deriveTokenizers({
      a: { tokenizer: 'x' },
      b: [{ tokenizer: 'y' }, { provider: 'z' }],
      c: null,
    });
    expect([...t].sort()).toEqual([...Object.keys(DEFAULT_TOKENIZER_FACTORS), 'x', 'y'].sort());
    expect(deriveTokenizers(TABLE).has('openai')).toBe(true);
    expect(deriveTokenizers(TABLE).has('gemini')).toBe(true);
  });
});

describe('ratio range', () => {
  test('is the shipped min/max widened by 25%', () => {
    expect(OUTPUT_INPUT_RATIO_RANGE.min).toBeCloseTo(3.75, 5);
    expect(OUTPUT_INPUT_RATIO_RANGE.max).toBeCloseTo(10.4167, 3);
  });
});

describe('validateProposal accepts', () => {
  test('the valid fixture, with normalized models and no flags', () => {
    const r = validateProposal(clone(VALID), ctx());
    expect(r.ok).toBe(true);
    expect(r.needs).toEqual([]);
    expect(r.models.map((m) => m.id)).toEqual(['claude-opus-5-6', 'gpt-5.5']);
    expect(r.models[1].longContext.overTokens).toBe(272000);
    expect(r.models[0].new).toBe(true);
  });

  test('anthropic cacheWrite5m 1.27x', () => {
    const m = model({ rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5.08, cacheWrite1h: 8 } });
    expect(validateProposal(prop(m), ctx()).ok).toBe(true);
  });

  test('ignores unknown fields and a stray now key', () => {
    const m = model({
      evil: { __proto__: 1 },
      rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8, extra: 9 },
    });
    const r = validateProposal(prop(m, { zzz: 1 }), ctx({ now: new Date('2000-01-01') }));
    expect(r.ok).toBe(true);
    expect(r.models[0].evil).toBeUndefined();
    expect(r.models[0].rates.extra).toBeUndefined();
  });
});

describe('validateProposal rejects the whole proposal', () => {
  test.each([['__proto__'], ['constructor'], ['gpt 4'], ['GPT-5'], ['Claude-x'], ['llama-3'], ['claude-'], ['']])(
    'id %j',
    (id) => rejects(prop(model({ id })), /id/i),
  );

  test.each([
    ['http scheme', 'http://platform.claude.com/docs/en/about-claude/pricing'],
    ['look-alike host', 'https://anthropic.com.evil.example/docs/en/about-claude/pricing'],
    ['userinfo trick', 'https://platform.claude.com@evil.example/docs/en/about-claude/pricing'],
    ['credentials', 'https://user:pw@platform.claude.com/docs/en/about-claude/pricing'],
    ['path outside list', 'https://platform.claude.com/evil'],
    ['path prefix trick', 'https://platform.claude.com/docs/en/about-claude/pricing-evil'],
    ['non-default port', 'https://platform.claude.com:8443/docs/en/about-claude/pricing'],
    ['wrong provider host', 'https://platform.openai.com/docs/pricing'],
    ['garbage', 'not a url'],
    ['non-string', 42],
  ])('source url: %s', (_n, url) => rejects(prop(model({ sources: [{ url, snippet: 'x' }] })), /source/i));

  test('missing or empty sources / snippets', () => {
    rejects(prop(model({ sources: [] })), /source/i);
    rejects(prop(model({ sources: undefined })), /source/i);
    rejects(prop(model({ sources: [{ url: SRC[0].url }] })), /snippet/i);
    rejects(prop(model({ sources: [{ url: SRC[0].url, snippet: '   ' }] })), /snippet/i);
  });

  test('unknown tokenizer', () => {
    rejects(prop(model({ tokenizer: 'llama' })), /tokenizer/i);
  });

  test.each([[-1], [Infinity], [NaN], ['4'], [null]])('rate value %p', (v) =>
    rejects(
      prop(model({ rates: { input: v, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 } })),
      /input/,
    ),
  );

  test('missing rate key', () => {
    rejects(prop(model({ rates: { input: 4, output: 20 } })), /cacheRead/);
  });

  test('output/input ratio outside the derived range', () => {
    rejects(
      prop(model({ rates: { input: 4, output: 100, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 } })),
      /ratio/i,
    );
    rejects(
      prop(model({ rates: { input: 4, output: 4, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 } })),
      /ratio/i,
    );
  });

  test('anthropic cacheWrite5m 1.5x and cacheWrite1h off 2x', () => {
    rejects(
      prop(model({ rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 6, cacheWrite1h: 8 } })),
      /cacheWrite5m/,
    );
    rejects(
      prop(model({ rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 12 } })),
      /cacheWrite1h/,
    );
  });

  test('OpenAI and Gemini writes must be 0', () => {
    const gpt = (w) => ({
      id: 'gpt-9',
      provider: 'openai',
      new: true,
      rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: w, cacheWrite1h: 0 },
      sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
    });
    expect(validateProposal(prop(gpt(0)), ctx()).ok).toBe(true);
    rejects(prop(gpt(6.25)), /cacheWrite5m/);
    rejects(
      prop({
        id: 'gemini-9',
        provider: 'google',
        new: true,
        rates: { input: 2, output: 12, cacheRead: 0.2, cacheWrite5m: 0, cacheWrite1h: 1 },
        sources: [{ url: 'https://ai.google.dev/gemini-api/docs/pricing', snippet: 's' }],
      }),
      /cacheWrite1h/,
    );
  });

  test('provider must match the id prefix and the existing entry', () => {
    rejects(prop(model({ provider: 'openai' })), /provider/i);
    rejects(prop(model({ provider: 'evil' })), /provider/i);
  });

  test('new flag must agree with the table', () => {
    rejects(prop(model({ id: 'gpt-5.5', provider: 'openai', new: false })), /new must be true or absent/i);
    rejects(prop(model({ id: 'gpt-5.5', provider: 'openai', new: 'yes' })), /new must be true or absent/i);
    rejects(prop(model({ new: undefined })), /unknown|new/i);
  });

  test('new: true on an existing id is an ordinary patch (idempotent rerun)', () => {
    const m = model({
      id: 'gpt-5.5',
      provider: 'openai',
      new: true,
      rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 },
      sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
    });
    const r = validateProposal(prop(m), ctx());
    expect(r.ok).toBe(true);
    expect(r.models[0].new).toBeUndefined();
    expect(r.needs).toEqual([]);
  });

  test('fetchedAt malformed or in the future', () => {
    rejects(prop(model(), { fetchedAt: '2026-13-40' }), /fetchedAt/);
    rejects(prop(model(), { fetchedAt: undefined }), /fetchedAt/);
    rejects(prop(model(), { fetchedAt: '2026-12-10' }), /future/i);
  });

  test('fetchedAt older than an existing verifiedAt', () => {
    const table = { 'gpt-5.5': { ...TABLE['gpt-5.5'], verifiedAt: '2026-12-08' } };
    const m = model({
      id: 'gpt-5.5',
      provider: 'openai',
      new: undefined,
      rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 },
      sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
    });
    rejects(prop(m, { fetchedAt: '2026-12-07' }), /verifiedAt/, ctx({ table, tokenizers: deriveTokenizers(table) }));
  });

  test('missing or invalid ctx.today', () => {
    rejects(prop(model()), /today/, ctx({ today: undefined }));
    rejects(prop(model()), /today/, ctx({ today: 'yesterday' }));
  });

  test('bad effectiveDate, duplicate ids, empty or non-array models', () => {
    rejects(prop(model({ effectiveDate: '2026-02-30' })), /effectiveDate/);
    rejects({ fetchedAt: '2026-12-09', models: [model(), model()] }, /duplicate/i);
    rejects({ fetchedAt: '2026-12-09', models: [] }, /models/);
    rejects({ fetchedAt: '2026-12-09', models: 'x' }, /models/);
  });

  test('input floor: new per-1K model rejected, cheap model above the floor accepted', () => {
    const gem = (input, output) => ({
      id: 'gemini-9',
      provider: 'google',
      new: true,
      rates: { input, output, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 },
      sources: [{ url: 'https://ai.google.dev/gemini-api/docs/pricing', snippet: 's' }],
    });
    rejects(prop(gem(0.005, 0.03)), /floor/);
    expect(validateProposal(prop(gem(0.02, 0.1)), ctx()).ok).toBe(true);
  });

  test('input and output must be greater than 0', () => {
    rejects(
      prop(model({ rates: { input: 0, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 } })),
      /input must be greater than 0/,
    );
    rejects(
      prop(model({ rates: { input: 4, output: 0, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 } })),
      /output must be greater than 0/,
    );
  });

  test('rate above the derived cap is rejected', () => {
    rejects(
      prop(model({ rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8000 } })),
      /cacheWrite1h/,
    );
  });

  test('longContext: floor, ratio and cache-write rules apply', () => {
    const gptLc = (lc) => ({
      id: 'gpt-5.5',
      provider: 'openai',
      rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 },
      longContext: lc,
      sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
    });
    rejects(prop(gptLc({ overTokens: 272000, input: 0.005, output: 0.03 })), /longContext.*floor/);
    rejects(prop(gptLc({ overTokens: 272000, input: 10, output: 500 })), /longContext output\/input ratio/);
    rejects(prop(gptLc({ overTokens: 272000, input: 10, cacheWrite5m: 12 })), /longContext\.cacheWrite5m/);
    rejects(
      prop(model({ longContext: { overTokens: 1000, input: 8, output: 40, cacheWrite5m: 15 } })),
      /longContext\.cacheWrite5m/,
    );
  });

  test('too many sources or models', () => {
    const many = Array.from({ length: 11 }, () => ({ url: SRC[0].url, snippet: 's' }));
    rejects(prop(model({ sources: many })), /sources/);
    const models = Array.from({ length: 201 }, (_, i) => model({ id: `claude-x${i}` }));
    rejects({ fetchedAt: '2026-12-09', models }, /models must be/);
  });

  test('longContext must be well formed', () => {
    rejects(prop(model({ longContext: { overTokens: -1, input: 8 } })), /longContext/);
    rejects(prop(model({ longContext: 5 })), /longContext/);
    rejects(prop(model({ longContext: { overTokens: 1000, input: -8 } })), /longContext/);
  });

  test.each([[null], [undefined], [42], ['x'], [[]], [{}], [{ fetchedAt: '2026-12-09' }]])(
    'non-proposal %p never throws',
    (p) => {
      expect(validateProposal(p, ctx()).ok).toBe(false);
    },
  );

  test('hostile getters / entries never throw', () => {
    const evil = {
      fetchedAt: '2026-12-09',
      get models() {
        throw new Error('boom');
      },
    };
    expect(validateProposal(evil, ctx()).ok).toBe(false);
    expect(validateProposal({ fetchedAt: '2026-12-09', models: [null, 5, 'x'] }, ctx()).ok).toBe(false);
    expect(
      validateProposal(JSON.parse('{"fetchedAt":"2026-12-09","models":[{"__proto__":{"id":"x"}}]}'), ctx()).ok,
    ).toBe(false);
  });

  test('errors are accumulated, not just the first', () => {
    const r = validateProposal(prop(model({ id: 'BAD', tokenizer: 'llama' })), ctx());
    expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('needs flags', () => {
  const gpt = (rates, extra = {}) => ({
    id: 'gpt-5.5',
    provider: 'openai',
    rates,
    sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
    ...extra,
  });
  const cur = { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 };

  test('per-1K look-alike (1000x below) is not an error but needs large-change', () => {
    const r = validateProposal(
      prop(gpt({ input: 0.005, output: 0.03, cacheRead: 0.0005, cacheWrite5m: 0, cacheWrite1h: 0 })),
      ctx(),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/floor.*per-1K/);
  });

  test('a 100x-below existing price just above the floor is flagged, not rejected', () => {
    const r = validateProposal(
      prop(gpt({ input: 0.05, output: 0.3, cacheRead: 0.005, cacheWrite5m: 0, cacheWrite1h: 0 })),
      ctx(),
    );
    expect(r.ok).toBe(true);
    expect(r.needs).toContain('large-change:gpt-5.5');
  });

  test('longContext >5x vs the existing longContext is flagged once', () => {
    const r = validateProposal(
      prop(gpt(cur, { longContext: { overTokens: 272000, input: 100, output: 450, cacheRead: 10 } })),
      ctx(),
    );
    expect(r.ok).toBe(true);
    expect(r.needs).toEqual(['large-change:gpt-5.5']);
    const both = validateProposal(
      prop(
        gpt(
          { ...cur, input: 60, output: 360, cacheRead: 6 },
          { longContext: { overTokens: 272000, input: 100, output: 450 } },
        ),
      ),
      ctx(),
    );
    expect(both.needs).toEqual(['large-change:gpt-5.5']);
  });

  test('more than 5x up needs large-change; exactly 5x does not', () => {
    const up = validateProposal(prop(gpt({ ...cur, input: 26, output: 156, cacheRead: 2.6 })), ctx());
    expect(up.needs).toContain('large-change:gpt-5.5');
    const edge = validateProposal(prop(gpt({ ...cur, input: 25, output: 150, cacheRead: 2.5 })), ctx());
    expect(edge.needs).toEqual([]);
  });

  test('small change, unchanged, and new models need nothing', () => {
    expect(validateProposal(prop(gpt({ ...cur, input: 6, output: 36 })), ctx()).needs).toEqual([]);
    expect(validateProposal(prop(gpt(cur)), ctx()).needs).toEqual([]);
    expect(validateProposal(prop(model()), ctx()).needs).toEqual([]);
  });

  test('effectiveDate before fetchedAt needs backdate; equal or later does not', () => {
    expect(validateProposal(prop(gpt(cur, { effectiveDate: '2026-12-01' })), ctx()).needs).toEqual(['backdate']);
    expect(validateProposal(prop(gpt(cur, { effectiveDate: '2026-12-09' })), ctx()).needs).toEqual([]);
    expect(validateProposal(prop(gpt(cur, { effectiveDate: '2026-12-20' })), ctx()).needs).toEqual([]);
  });

  test('compares against the entry valid today in a history array', () => {
    const table = {
      'gpt-5.5': [
        {
          ...TABLE['gpt-5.5'],
          input: 50,
          output: 300,
          cacheRead: 5,
          validFrom: '2026-01-01',
          validUntil: '2026-06-30',
        },
        { ...TABLE['gpt-5.5'], validFrom: '2026-07-01' },
      ],
    };
    const r = validateProposal(
      prop(gpt({ ...cur, input: 6, output: 36 })),
      ctx({ table, tokenizers: deriveTokenizers(table) }),
    );
    expect(r.needs).toEqual([]);
  });

  test('baseline is the entry covering effectiveDate: future gemini-3.8-flash entry 1.5 -> 0.2 is flagged', () => {
    const gem = (over = {}) => ({
      id: 'gemini-3.8-flash',
      provider: 'google',
      rates: { input: 0.2, output: 1, cacheRead: 0.02, cacheWrite5m: 0, cacheWrite1h: 0 },
      sources: [{ url: 'https://ai.google.dev/gemini-api/docs/pricing', snippet: 's' }],
      ...over,
    });
    // vs the future 2027 entry (input 1.5): 7.5x down
    const future = validateProposal(prop(gem({ effectiveDate: '2027-01-01' })), ctx());
    expect(future.ok).toBe(true);
    expect(future.needs).toEqual(['large-change:gemini-3.8-flash']);
    // vs today's entry (input 0.75): 3.75x down, not flagged
    expect(validateProposal(prop(gem()), ctx()).needs).toEqual([]);
  });
});

describe('effectiveDate on new models and longContext notes', () => {
  test('effectiveDate on a new model is rejected and never demands backdate', () => {
    const r = validateProposal(prop(model({ effectiveDate: '2026-12-01' })), ctx());
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/effectiveDate is not allowed on a new model/);
    expect(validateProposal(prop(model({ effectiveDate: '2026-12-09' })), ctx()).ok).toBe(false);
  });

  test('new: true on an existing id keeps effectiveDate (ordinary patch)', () => {
    const r = validateProposal(
      prop(
        model({
          id: 'gpt-5.5',
          provider: 'openai',
          new: true,
          effectiveDate: '2026-12-20',
          rates: { input: 6, output: 36, cacheRead: 0.6, cacheWrite5m: 0, cacheWrite1h: 0 },
          sources: [{ url: 'https://platform.openai.com/docs/pricing', snippet: 's' }],
        }),
      ),
      ctx(),
    );
    expect(r.ok).toBe(true);
    expect(r.models[0].effectiveDate).toBe('2026-12-20');
    expect(r.models[0].new).toBeUndefined();
  });

  test('longContext._note must be printable ASCII; long notes are capped at 500', () => {
    const lc = (note) => model({ longContext: { overTokens: 1000, input: 8, output: 40, _note: note } });
    rejects(prop(lc('ok\u001b[2J')), /longContext\._note must be printable ASCII/);
    rejects(prop(lc('caf\u00e9')), /printable ASCII/);
    const r = validateProposal(prop(lc('x'.repeat(600))), ctx());
    expect(r.ok).toBe(true);
    expect(r.models[0].longContext._note).toHaveLength(500);
  });
});
