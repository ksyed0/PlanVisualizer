'use strict';

const { applyProposal, FETCH_DATE_NOTE } = require('../../tools/lib/rates-apply');
const { validateHistory } = require('../../tools/lib/rates-currency');
const { validateProposal, ALLOWED_SOURCES, deriveTokenizers } = require('../../tools/lib/rates-proposal');
const { FALLBACK_DEFAULT_MODEL } = require('../../tools/lib/pricing');
const DEFAULTS = require('../../tools/lib/default-rates.json');
const SMALL = require('../fixtures/rates/table-small.json');
const HISTORY = require('../fixtures/rates/table-history.json');
const VALID = require('../fixtures/rates/proposal-valid.json');

const clone = (v) => JSON.parse(JSON.stringify(v));
const FETCHED = '2026-12-09';
const SRC = [{ url: 'https://platform.claude.com/docs/en/about-claude/pricing', snippet: 'price' }];

/** NormalizedPatch builders (the shape validateProposal returns). */
const opusPatch = (rates = {}, over = {}) => ({
  id: 'claude-opus-5-5',
  provider: 'anthropic',
  rates: { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8, ...rates },
  sources: SRC,
  ...over,
});
const gptPatch = (over = {}) => ({
  id: 'gpt-5.5',
  provider: 'openai',
  rates: { input: 5, output: 30, cacheRead: 0.5, cacheWrite5m: 0, cacheWrite1h: 0 },
  longContext: { overTokens: 272000, input: 10, output: 45, cacheRead: 1 },
  sources: SRC,
  ...over,
});
const geminiPatch = (rates, over = {}) => ({
  id: 'gemini-3.8-flash',
  provider: 'google',
  rates: { cacheWrite5m: 0, cacheWrite1h: 0, ...rates },
  sources: SRC,
  ...over,
});
const OLD_GEMINI = { input: 0.75, output: 3.75, cacheRead: 0.075 };
const FUTURE_GEMINI = { input: 1.5, output: 7.5, cacheRead: 0.15 };

const apply = (table, models, opts = {}) =>
  applyProposal(table, models, { fetchedAt: FETCHED, target: 'defaults', shipped: table, ...opts });

const expectContiguous = (table) => expect(validateHistory(table)).toEqual([]);

describe('applyProposal — changed rate on a bare object', () => {
  const r = apply(SMALL, [opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 })]);
  const hist = r.table['claude-opus-5-5'];

  test('converts to a contiguous two-entry array closed at D-1', () => {
    expect(Array.isArray(hist)).toBe(true);
    expect(hist).toHaveLength(2);
    expect(hist[0].validUntil).toBe('2026-12-08');
    expect(hist[0].validFrom).toBeUndefined();
    expect(hist[0].input).toBe(4);
    expect(hist[1]).toMatchObject({ input: 5, output: 25, validFrom: FETCHED, verifiedAt: FETCHED });
    expect(hist[1].validUntil).toBeUndefined();
    expectContiguous(r.table);
  });

  test('carries provider, tokenizer, deprecatesOn and _note forward', () => {
    expect(hist[1].provider).toBe('anthropic');
    expect(hist[1].tokenizer).toBe('claude-5');
    expect(hist[1].deprecatesOn).toBe('2027-06-30');
    expect(hist[1]._note).toContain('kept note');
  });

  test('without effectiveDate, D is fetchedAt and the new entry says so in _note', () => {
    expect(hist[1]._note).toContain(FETCH_DATE_NOTE);
  });

  test('the diff reports a change with before/after values', () => {
    const line = r.diff.find((d) => d.id === 'claude-opus-5-5');
    expect(line.kind).toBe('changed');
    expect(line.validFrom).toBe(FETCHED);
    expect(line.changes).toEqual(expect.arrayContaining([{ field: 'input', from: 4, to: 5 }]));
  });

  test('a proposal tokenizer that differs counts as a change', () => {
    const t = apply(SMALL, [opusPatch({}, { tokenizer: 'claude-4' })]);
    expect(t.table['claude-opus-5-5'][1].tokenizer).toBe('claude-4');
    expect(t.diff[0].changes).toEqual([{ field: 'tokenizer', from: 'claude-5', to: 'claude-4' }]);
  });
});

describe('applyProposal — effectiveDate and back-dating', () => {
  test('effectiveDate is used for D and no fetch-date _note is added', () => {
    const r = apply(SMALL, [opusPatch({ cacheRead: 0.4 }, { effectiveDate: '2026-12-20' })]);
    const hist = r.table['claude-opus-5-5'];
    expect(hist[0].validUntil).toBe('2026-12-19');
    expect(hist[1].validFrom).toBe('2026-12-20');
    expect(hist[1].verifiedAt).toBe(FETCHED);
    expect(hist[1]._note).toBe('kept note');
  });

  test('D at the current validFrom throws', () => {
    expect(() =>
      apply(HISTORY, [
        {
          id: 'claude-haiku-4-5-20251001',
          provider: 'anthropic',
          rates: { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 2.5, cacheWrite1h: 4 },
          effectiveDate: '2026-11-01',
          sources: SRC,
        },
      ]),
    ).toThrow(/at or before the current validFrom/);
  });

  test('D inside a past entry throws (past entries are never edited)', () => {
    expect(() =>
      apply(HISTORY, [
        {
          id: 'claude-haiku-4-5-20251001',
          provider: 'anthropic',
          rates: { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 2.5, cacheWrite1h: 4 },
          effectiveDate: '2026-10-15',
          sources: SRC,
        },
      ]),
    ).toThrow(/at or before the current validFrom/);
  });

  test('a confirmed back-date inside the current entry splits it', () => {
    const r = apply(HISTORY, [
      {
        id: 'claude-haiku-4-5-20251001',
        provider: 'anthropic',
        rates: { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 2.5, cacheWrite1h: 4 },
        effectiveDate: '2026-12-01',
        sources: SRC,
      },
    ]);
    const hist = r.table['claude-haiku-4-5-20251001'];
    expect(hist.map((e) => [e.validFrom, e.validUntil])).toEqual([
      [undefined, '2026-10-31'],
      ['2026-11-01', '2026-11-30'],
      ['2026-12-01', undefined],
    ]);
    expect(hist[1].verifiedAt).toBe('2026-11-15'); // closed entry keeps its own stamp
    expectContiguous(r.table);
  });

  test('D after the last closed entry (a gap) throws', () => {
    const t = { 'claude-x-1': [{ ...SMALL['claude-opus-5-5'], validFrom: '2026-01-01', validUntil: '2026-06-30' }] };
    expect(() => apply(t, [opusPatch({}, { id: 'claude-x-1' })])).toThrow(/no entry/);
  });
});

describe('applyProposal — future-dated entries (gemini-3.8-flash)', () => {
  test('inserting before the future entry gets validUntil = nextFrom - 1', () => {
    const r = apply(SMALL, [geminiPatch({ input: 1, output: 5, cacheRead: 0.1 }, { effectiveDate: '2026-12-20' })]);
    const hist = r.table['gemini-3.8-flash'];
    expect(hist.map((e) => [e.validFrom, e.validUntil, e.input])).toEqual([
      [undefined, '2026-12-19', 0.75],
      ['2026-12-20', '2026-12-31', 1],
      ['2027-01-01', undefined, 1.5],
    ]);
    expect(r.diff[0].kind).toBe('changed');
    expectContiguous(r.table);
  });

  test('D equal to the future validFrom replaces that entry in place', () => {
    const r = apply(SMALL, [geminiPatch({ input: 2, output: 10, cacheRead: 0.2 }, { effectiveDate: '2027-01-01' })]);
    const hist = r.table['gemini-3.8-flash'];
    expect(hist).toHaveLength(2);
    expect(hist[0]).toEqual(SMALL['gemini-3.8-flash'][0]);
    expect(hist[1]).toMatchObject({ input: 2, output: 10, validFrom: '2027-01-01', verifiedAt: FETCHED });
    expect(hist[1].validUntil).toBeUndefined();
    expect(r.diff[0].kind).toBe('future-edited');
    expectContiguous(r.table);
  });

  test('D after the future validFrom splits the future entry', () => {
    const r = apply(SMALL, [geminiPatch({ input: 2, output: 10, cacheRead: 0.2 }, { effectiveDate: '2027-02-01' })]);
    const hist = r.table['gemini-3.8-flash'];
    expect(hist.map((e) => [e.validFrom, e.validUntil])).toEqual([
      [undefined, '2026-12-31'],
      ['2027-01-01', '2027-01-31'],
      ['2027-02-01', undefined],
    ]);
    expect(r.diff[0].kind).toBe('future-edited');
    expectContiguous(r.table);
  });

  test('unchanged current price stamps only the current entry', () => {
    const r = apply(SMALL, [geminiPatch(OLD_GEMINI)]);
    const hist = r.table['gemini-3.8-flash'];
    expect(hist[0]).toEqual({ ...SMALL['gemini-3.8-flash'][0], verifiedAt: FETCHED });
    expect(hist[1]).toEqual(SMALL['gemini-3.8-flash'][1]);
    expect(r.diff[0].kind).toBe('verified');
  });

  test('unchanged future price stamps the future entry (defaults) but records nothing (config)', () => {
    const patch = geminiPatch(FUTURE_GEMINI, { effectiveDate: '2027-01-01' });
    const d = apply(SMALL, [patch]);
    expect(d.table['gemini-3.8-flash'][1].verifiedAt).toBe(FETCHED);
    expect(d.table['gemini-3.8-flash'][0].verifiedAt).toBeUndefined();
    const c = apply({}, [patch], { target: 'config', shipped: SMALL });
    expect(c.table).toEqual({});
    expect(c.verified).toEqual({});
    expect(c.diff[0].kind).toBe('unchanged-skipped');
  });
});

describe('applyProposal — longContext', () => {
  test('a change replaces longContext with the proposal one (stale block and keys dropped)', () => {
    const lc = { overTokens: 300000, input: 12, output: 50, _note: 'published' };
    const r = apply(SMALL, [gptPatch({ longContext: lc })]);
    const hist = r.table['gpt-5.5'];
    expect(hist[0].longContext).toEqual(SMALL['gpt-5.5'].longContext);
    expect(hist[1].longContext).toEqual({ overTokens: 300000, input: 12, output: 50, _note: 'published' });
    expect(Object.keys(hist[1].longContext)).toEqual(['overTokens', 'input', 'output', '_note']);
    expectContiguous(r.table);
  });

  test('a change to rates with longContext omitted removes it and the diff says so', () => {
    const p = gptPatch({ rates: { input: 6, output: 36, cacheRead: 0.6, cacheWrite5m: 0, cacheWrite1h: 0 } });
    delete p.longContext;
    const r = apply(SMALL, [p]);
    expect(r.table['gpt-5.5'][1].longContext).toBeUndefined();
    expect(r.diff[0].changes).toEqual(
      expect.arrayContaining([{ field: 'longContext', from: 'present', to: 'removed' }]),
    );
  });

  test('omitted longContext keys do not count as a difference when nothing else changed', () => {
    const p = gptPatch({ longContext: { overTokens: 272000, input: 10, output: 45 } });
    const r = apply(SMALL, [p]);
    expect(Array.isArray(r.table['gpt-5.5'])).toBe(false);
  });
});

describe('applyProposal — unchanged models and inferred notes', () => {
  test('unchanged model only gets verifiedAt bumped and stays a bare object', () => {
    const r = apply(SMALL, [opusPatch()]);
    expect(r.table['claude-opus-5-5']).toEqual({ ...SMALL['claude-opus-5-5'], verifiedAt: FETCHED });
    expect(r.diff[0]).toMatchObject({ id: 'claude-opus-5-5', kind: 'verified' });
    expect(r.verified).toEqual({});
  });

  test('nested "cacheRead inferred" note: stamped when the proposal supplies cacheRead', () => {
    const r = apply(SMALL, [gptPatch()]);
    expect(r.table['gpt-5.5'].verifiedAt).toBe(FETCHED);
    expect(r.table['gpt-5.5'].longContext._note).toBe(SMALL['gpt-5.5'].longContext._note);
  });

  test('nested "cacheRead inferred" note: not stamped when the proposal omits cacheRead', () => {
    const r = apply(SMALL, [gptPatch({ longContext: { overTokens: 272000, input: 10, output: 45 } })]);
    expect(r.table['gpt-5.5']).toEqual(SMALL['gpt-5.5']);
    expect(r.diff[0].kind).toBe('unchanged-skipped');
    expect(r.diff[0].reason).toMatch(/inferred/);
    const c = apply({}, [gptPatch({ longContext: { overTokens: 272000, input: 10, output: 45 } })], {
      target: 'config',
      shipped: SMALL,
    });
    expect(c.verified).toEqual({});
  });

  test('top-level "id unverified" note is never stamped by an unchanged-only proposal', () => {
    const p = {
      id: 'gemini-3.1-flash-lite',
      provider: 'google',
      rates: { input: 0.25, output: 1.5, cacheRead: 0.025, cacheWrite5m: 0, cacheWrite1h: 0 },
      sources: SRC,
    };
    const r = apply(SMALL, [p]);
    expect(r.table['gemini-3.1-flash-lite']).toEqual(SMALL['gemini-3.1-flash-lite']);
    expect(r.diff[0].kind).toBe('unchanged-skipped');
    expect(apply({}, [p], { target: 'config', shipped: SMALL }).verified).toEqual({});
  });

  test('an inferred note naming no field is never stamped', () => {
    const t = clone(SMALL);
    t['claude-opus-5-5']._note = 'price inferred from a blog post';
    const r = apply(t, [opusPatch()]);
    expect(r.table['claude-opus-5-5'].verifiedAt).toBeUndefined();
    expect(r.diff[0]).toMatchObject({ kind: 'unchanged-skipped', reason: expect.stringMatching(/inferred/) });
  });

  test('a non-anthropic entry without cache-write keys equals a proposal with 0', () => {
    const t = { 'gemini-x': { provider: 'google', input: 1, cacheRead: 0.1, output: 5 } };
    const r = apply(t, [geminiPatch({ input: 1, output: 5, cacheRead: 0.1 }, { id: 'gemini-x' })]);
    expect(r.table['gemini-x']).toEqual({ ...t['gemini-x'], verifiedAt: FETCHED });
  });

  test('unchanged values dated inside a past entry are not stamped', () => {
    const p = {
      id: 'claude-haiku-4-5-20251001',
      provider: 'anthropic',
      rates: { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite5m: 1, cacheWrite1h: 1.6 },
      effectiveDate: '2026-10-15',
      sources: SRC,
    };
    const r = apply(HISTORY, [p]);
    expect(r.table).toEqual(HISTORY);
    expect(r.diff[0]).toMatchObject({ kind: 'unchanged-skipped', reason: expect.stringMatching(/past entry/) });
  });

  test('an entry already verified on fetchedAt is a no-op', () => {
    const t = clone(SMALL);
    t['claude-opus-5-5'].verifiedAt = FETCHED;
    const d = apply(t, [opusPatch()]);
    expect(d.table).toEqual(t);
    const c = apply(t, [opusPatch()], { target: 'config', shipped: SMALL });
    expect(c.verified).toEqual({});
  });

  test('an existing verifiedAt later than fetchedAt throws', () => {
    const t = clone(SMALL);
    t['claude-opus-5-5'].verifiedAt = '2026-12-10';
    expect(() => apply(t, [opusPatch()])).toThrow(/older than an existing verifiedAt/);
  });
});

describe('applyProposal — new, absent and fallback models', () => {
  const NEW = {
    id: 'claude-opus-5-6',
    provider: 'anthropic',
    rates: { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 },
    tokenizer: 'claude-5',
    new: true,
    sources: SRC,
  };

  test('new: true adds a bare entry stamped with fetchedAt', () => {
    const r = apply(SMALL, [NEW]);
    expect(r.table['claude-opus-5-6']).toEqual({
      provider: 'anthropic',
      input: 4,
      cacheWrite5m: 5,
      cacheWrite1h: 8,
      cacheRead: 0.4,
      output: 20,
      tokenizer: 'claude-5',
      verifiedAt: FETCHED,
    });
    expect(r.diff[0].kind).toBe('new');
  });

  test('new: true for an existing id with different values, or an unknown id without new, throws', () => {
    expect(() => apply(SMALL, [{ ...NEW, id: 'claude-opus-5-5' }])).toThrow(/already exists with different values/);
    const p = { ...NEW };
    delete p.new;
    expect(() => apply(SMALL, [p])).toThrow(/unknown model/);
  });

  test('new: true on an existing id with equal values is a verify/no-op, not an error', () => {
    const r1 = apply(SMALL, [NEW]);
    const r2 = apply(r1.table, [NEW]);
    expect(r2.table).toEqual(r1.table);
    expect(r2.diff[0]).toMatchObject({ id: 'claude-opus-5-6', kind: 'verified' });
    const same = { ...opusPatch(), new: true };
    expect(apply(SMALL, [same]).table['claude-opus-5-5'].verifiedAt).toBe(FETCHED);
  });

  test('models absent from the proposal are untouched', () => {
    const r = apply(SMALL, [opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 })]);
    for (const id of Object.keys(SMALL)) {
      if (id !== 'claude-opus-5-5') expect(r.table[id]).toEqual(SMALL[id]);
    }
    expect(Object.keys(r.table)).toEqual(Object.keys(SMALL));
  });

  test(`${FALLBACK_DEFAULT_MODEL} is stamped and changed like any model, and never removed`, () => {
    const base = {
      id: FALLBACK_DEFAULT_MODEL,
      provider: 'anthropic',
      rates: { input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75, cacheWrite1h: 6 },
      sources: SRC,
    };
    const same = apply(SMALL, [base]);
    expect(same.table[FALLBACK_DEFAULT_MODEL]).toEqual({ ...SMALL[FALLBACK_DEFAULT_MODEL], verifiedAt: FETCHED });
    expect(same.diff[0].kind).toBe('verified');
    const newRates = { ...base.rates, input: 4, cacheWrite5m: 5, cacheWrite1h: 8 };
    const changed = apply(SMALL, [{ ...base, rates: newRates }]);
    const hist = changed.table[FALLBACK_DEFAULT_MODEL];
    expect(hist.map((e) => [e.validFrom, e.validUntil, e.input])).toEqual([
      [undefined, '2026-12-08', 3],
      [FETCHED, undefined, 4],
    ]);
    expect(changed.diff[0].kind).toBe('changed');
    expectContiguous(changed.table);
    // Still present and resolvable through pricing, before and after D.
    const { loadRates, resolveRate } = require('../../tools/lib/pricing');
    const rates = loadRates({ costs: { modelRates: { [FALLBACK_DEFAULT_MODEL]: hist } } });
    expect(resolveRate(rates.models, FALLBACK_DEFAULT_MODEL, '2026-12-01').input).toBe(3);
    expect(resolveRate(rates.models, FALLBACK_DEFAULT_MODEL, FETCHED).input).toBe(4);
    expect(rates.defaultModel).toBe(FALLBACK_DEFAULT_MODEL);
    const cfg = apply({}, [base], { target: 'config', shipped: SMALL });
    expect(cfg.table).toEqual({});
    expect(cfg.verified).toEqual({ [FALLBACK_DEFAULT_MODEL]: FETCHED });
    const cfgChanged = apply({}, [{ ...base, rates: newRates }], { target: 'config', shipped: SMALL });
    expect(Object.keys(cfgChanged.table)).toEqual([FALLBACK_DEFAULT_MODEL]);
    expect(cfgChanged.verified).toEqual({});
  });
});

describe('applyProposal — config target', () => {
  const change = opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 });

  test('writes only changed/new models with full shipped history; unchanged go to verified', () => {
    const r = apply({}, [change, gptPatch(), geminiPatch(OLD_GEMINI)], { target: 'config', shipped: SMALL });
    expect(Object.keys(r.table)).toEqual(['claude-opus-5-5']);
    expect(r.table['claude-opus-5-5'][0]).toEqual({ ...SMALL['claude-opus-5-5'], validUntil: '2026-12-08' });
    expect(r.table['claude-opus-5-5'][1]).toMatchObject({ validFrom: FETCHED, input: 5 });
    expect(r.verified).toEqual({ 'gpt-5.5': FETCHED, 'gemini-3.8-flash': FETCHED });
    expectContiguous(r.table);
  });

  test('an existing override is the base history, not the shipped value', () => {
    const overrides = { 'claude-opus-5-5': { ...SMALL['claude-opus-5-5'], input: 4.5 } };
    const r = apply(overrides, [change], { target: 'config', shipped: SMALL });
    expect(r.table['claude-opus-5-5'][0].input).toBe(4.5);
  });

  test('new models are written to the config table', () => {
    const p = { ...opusPatch(), id: 'claude-opus-5-6', new: true };
    const r = apply({}, [p], { target: 'config', shipped: SMALL });
    expect(Object.keys(r.table)).toEqual(['claude-opus-5-6']);
  });
});

describe('applyProposal — idempotence', () => {
  const proposal = [
    opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 }),
    gptPatch(),
    geminiPatch({ input: 1, output: 5, cacheRead: 0.1 }, { effectiveDate: '2026-12-20' }),
    gptPatch({ id: 'gpt-x', provider: 'openai', new: true }),
  ];

  test('defaults: applying to its own output is deep-equal', () => {
    const r1 = apply(SMALL, proposal);
    const r2 = apply(r1.table, proposal);
    expect(r2.table).toEqual(r1.table);
    expect(JSON.stringify(r2.table)).toBe(JSON.stringify(r1.table));
    expect(r2.verified).toEqual(r1.verified);
  });

  test('config: merged modelRates and ratesVerified unchanged by a second run', () => {
    const o = { target: 'config', shipped: SMALL };
    const r1 = apply({}, proposal, o);
    const state1 = { modelRates: { ...r1.table }, ratesVerified: { ...r1.verified } };
    const r2 = apply(state1.modelRates, proposal, o);
    const state2 = {
      modelRates: { ...state1.modelRates, ...r2.table },
      ratesVerified: { ...state1.ratesVerified, ...r2.verified },
    };
    expect(JSON.stringify(state2)).toBe(JSON.stringify(state1));
  });

  test('two successive changes do not stack the auto-generated _note', () => {
    const r1 = apply(SMALL, [opusPatch({ cacheRead: 0.4 })]);
    const r2 = apply(r1.table, [opusPatch({ cacheRead: 0.5 })], { fetchedAt: '2026-12-20' });
    const hist = r2.table['claude-opus-5-5'];
    expect(hist).toHaveLength(3);
    expect(hist[2]._note.split(FETCH_DATE_NOTE)).toHaveLength(2);
    expect(hist[2]._note).toContain('kept note');
    expectContiguous(r2.table);
  });
});

describe('applyProposal — shipped table and proposal-valid.json end to end', () => {
  test('validated fixture proposal applies cleanly and is idempotent', () => {
    const table = DEFAULTS.models;
    const v = validateProposal(clone(VALID), {
      table,
      today: FETCHED,
      allowedHosts: ALLOWED_SOURCES,
      tokenizers: deriveTokenizers(table),
    });
    expect(v.ok).toBe(true);
    const r1 = applyProposal(table, v.models, { fetchedAt: v.fetchedAt, target: 'defaults', shipped: table });
    expect(r1.table['claude-opus-5-6'].verifiedAt).toBe(FETCHED);
    expect(r1.table['gpt-5.5'].verifiedAt).toBe(FETCHED);
    expectContiguous(r1.table);
    const r2 = applyProposal(r1.table, v.models, { fetchedAt: v.fetchedAt, target: 'defaults', shipped: table });
    expect(JSON.stringify(r2.table)).toBe(JSON.stringify(r1.table));
  });
});

describe('applyProposal — purity and safety', () => {
  test('inputs are never mutated', () => {
    const table = clone(SMALL);
    const models = [
      opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 }),
      gptPatch({ longContext: { overTokens: 1, input: 12, output: 50 } }),
      geminiPatch(OLD_GEMINI),
    ];
    const before = JSON.stringify({ table, models });
    const r = apply(table, models);
    expect(JSON.stringify({ table, models })).toBe(before);
    r.table['gemini-3.8-flash'][0].input = 99;
    expect(table['gemini-3.8-flash'][0].input).toBe(0.75);
  });

  test('opts.shipped is never mutated by a config-target change', () => {
    const shipped = clone(SMALL);
    const before = JSON.stringify(shipped);
    const r = apply({}, [opusPatch({ input: 5, cacheWrite5m: 6.25, cacheWrite1h: 10, output: 25 })], {
      target: 'config',
      shipped,
    });
    expect(r.table['claude-opus-5-5'][0].validUntil).toBe('2026-12-08');
    expect(JSON.stringify(shipped)).toBe(before);
    r.table['claude-opus-5-5'][0].input = 99;
    expect(shipped['claude-opus-5-5'].input).toBe(4);
  });

  test('hostile ids are rejected and prototypes stay clean', () => {
    const hostileTable = JSON.parse('{"__proto__": {"polluted": true}, "claude-opus-5-5": {"provider":"anthropic"}}');
    for (const id of ['__proto__', 'constructor', 'toString', 'claude-opus-5-5\n']) {
      expect(() => apply(SMALL, [{ ...opusPatch(), id }])).toThrow(/invalid model id/);
      expect(() => apply({}, [{ ...opusPatch(), id, new: true }], { target: 'config', shipped: SMALL })).toThrow(
        /invalid model id/,
      );
    }
    const r = apply(hostileTable, [{ ...opusPatch(), id: 'claude-opus-9', new: true }]);
    expect(Object.prototype.hasOwnProperty.call(r.table, '__proto__')).toBe(true);
    expect({}.polluted).toBeUndefined();
    expect(Object.getPrototypeOf(r.table)).toBe(Object.prototype);
  });

  test('ids inherited from Object.prototype are not treated as existing models', () => {
    expect(() => apply({}, [{ ...opusPatch(), id: 'claude-hasownproperty' }])).toThrow(/unknown model/);
  });

  test('bad options and bad patches throw', () => {
    expect(() => apply(SMALL, [opusPatch()], { fetchedAt: '2026-13-01' })).toThrow(/fetchedAt/);
    expect(() => apply(SMALL, [opusPatch()], { target: 'both' })).toThrow(/target/);
    expect(() => apply(SMALL, 'nope')).toThrow(/models/);
    expect(() => apply(null, [opusPatch()])).toThrow(/table/);
    expect(() => apply(SMALL, [opusPatch(), opusPatch()])).toThrow(/duplicate/);
    expect(() => apply(SMALL, [opusPatch({ input: undefined })])).toThrow(/rates.input/);
    expect(() => apply(SMALL, [opusPatch({}, { effectiveDate: 'soon' })])).toThrow(/effectiveDate/);
    expect(() => apply({}, [opusPatch()], { target: 'config', shipped: 'x' })).toThrow(/shipped/);
  });

  test('a broken existing history for a touched model is reported, not written', () => {
    const t = clone(SMALL);
    t['gemini-3.8-flash'][1].validFrom = '2027-01-05';
    expect(() => apply(t, [geminiPatch({ input: 1, output: 5, cacheRead: 0.1 })])).toThrow(/history/);
  });
});
