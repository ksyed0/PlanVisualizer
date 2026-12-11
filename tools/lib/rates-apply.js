'use strict';

/**
 * rates-apply.js — pure dated-history transform for a validated rate proposal
 * (ENH-0016 / US-0296, TASK-0112).
 *
 * Pure: no I/O, no clock (every date comes from `opts.fetchedAt` / `effectiveDate`), inputs are
 * never mutated (they are deep-cloned). Any rule violation throws, so a caller that writes only
 * after a successful return can never write a half-applied table.
 *
 * applyProposal(table, models, opts) -> { table, verified, diff }
 *
 *   models: NormalizedPatch[] as returned by rates-proposal.js validateProposal().models.
 *   opts:   { fetchedAt: 'YYYY-MM-DD', target: 'defaults'|'config', shipped?: Record<id, Rate|Rate[]> }
 *
 *   Input contract per target:
 *   - 'defaults': `table` is DEFAULT_RATES.models; `shipped` is optional. The returned `table` is
 *     the whole new models map (key order kept, new models appended); `verified` is always {}.
 *   - 'config':   `table` is the installer's current costs.modelRates (overrides only, may be {});
 *     `shipped` is DEFAULT_RATES.models. The returned `table` holds ONLY the models changed or
 *     added by this run, each with its full dated history; the caller merges it into
 *     costs.modelRates. `verified` maps unchanged ids to fetchedAt for costs.ratesVerified.
 *   Base history of an id = own(table, id) ? table[id] : own(shipped, id) ? shipped[id] : none.
 *
 *   Rules (D = patch.effectiveDate, else fetchedAt; "current" = the entry valid on fetchedAt;
 *   E = the entry valid on D; "future" = an entry whose validFrom is after fetchedAt):
 *   - Changed (any rate, a supplied longContext key, or a supplied tokenizer differs from E):
 *     E is closed at D-1 and a new entry starts at D (keeping E's validUntil, so an insertion
 *     before a future entry ends at nextFrom-1). A bare Rate becomes an array. When E is a
 *     future entry and D equals its validFrom, E is replaced in place. Non-rate keys (provider,
 *     tokenizer, deprecatesOn, _note, any other key) carry forward; longContext is REPLACED by
 *     the proposal's (absent in the proposal -> removed; the diff says so). The new entry gets
 *     verifiedAt = fetchedAt, and FETCH_DATE_NOTE in _note when D fell back to fetchedAt.
 *     D at or before the current validFrom, D inside a past entry, or D not covered by any
 *     entry throws. Past and current entries are never edited (closing the current one aside).
 *   - Unchanged (longContext keys the proposal omits are not compared): E gets only
 *     verifiedAt = fetchedAt ('defaults') or the id is put in `verified` ('config', only when E
 *     is the current entry). Not stamped when E's top-level or longContext `_note` says
 *     "id unverified", or says "<field> inferred" and the proposal does not supply that field.
 *     An entry already verified on fetchedAt is a no-op, so a rerun changes nothing.
 *   - new: true adds a bare entry (no validFrom) stamped with fetchedAt. On an id that already
 *     exists it is treated as an unchanged/verify patch when the values match (so rerunning the
 *     literal proposal is a no-op) and throws when they differ.
 *   - Models absent from `models` are untouched. FALLBACK_DEFAULT_MODEL is never altered (in
 *     'config' an unchanged fallback may still be recorded in `verified`).
 *   - Every touched history must pass validateHistory, else it throws.
 *   Idempotent: for 'defaults', applying the same proposal (minus `new`) to the returned table
 *   returns a deep-equal table; for 'config', the merged modelRates/ratesVerified are unchanged.
 *
 * DiffLine (one per patch, in proposal order; printed by refresh-rates.js):
 *   {
 *     id: string,
 *     kind: 'changed'          // current entry closed, new entry appended/inserted
 *         | 'future-edited'    // a future-dated entry replaced or split
 *         | 'new'              // model added
 *         | 'verified'         // unchanged; verifiedAt stamped or recorded (or already was)
 *         | 'unchanged-skipped'// unchanged but not stamped/recorded (see `reason`)
 *         | 'protected',       // FALLBACK_DEFAULT_MODEL: nothing written (see `reason`)
 *     validFrom?: string,      // D, for changed / future-edited / new
 *     changes?: { field: string, from: unknown, to: unknown }[],  // 'removed'/'present' for dropped keys
 *     reason?: string,         // human-readable explanation for skipped / protected / no-op
 *   }
 */

const { isIsoDate, isPlainObject, FALLBACK_DEFAULT_MODEL } = require('./pricing');
const { validateHistory, addDays } = require('./rates-currency');

const RATE_KEYS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output']; // shipped order
const LC_KEYS = ['overTokens', ...RATE_KEYS];
const ID_RE = /^(claude|gpt|gemini)-[a-z0-9.-]+$/;
const MAX_ID_LEN = 64;
const FETCH_DATE_NOTE = 'validFrom is the proposal fetchedAt (no effective date was published)';
const NOTE_SEP = '; ';
const UNVERIFIED_RE = /id unverified/i;
const INFERRED_RE = /inferred/i;
const INFERRED_FIELD_RE = /\b(input|output|cacheRead|cacheWrite5m|cacheWrite1h)\s+inferred\b/g;
// Keys the new entry builds itself; everything else on E is carried forward verbatim.
const BUILT_KEYS = new Set([
  'provider',
  ...RATE_KEYS,
  'tokenizer',
  'longContext',
  '_note',
  'validFrom',
  'validUntil',
  'verifiedAt',
]);

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clone = (v) => JSON.parse(JSON.stringify(v));
const covers = (e, day) => (!e.validFrom || e.validFrom <= day) && (!e.validUntil || day <= e.validUntil);

/** Define an own enumerable property (safe even for a key such as "__proto__"). */
function setOwn(obj, key, value) {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

function fail(msg) {
  throw new Error(`applyProposal: ${msg}`);
}

function checkPatch(p, i) {
  if (!isPlainObject(p)) fail(`models[${i}] must be an object`);
  if (typeof p.id !== 'string' || p.id.length > MAX_ID_LEN || !ID_RE.test(p.id)) {
    fail(`models[${i}] has an invalid model id`);
  }
  if (!isPlainObject(p.rates)) fail(`${p.id}: rates must be an object`);
  for (const k of RATE_KEYS) {
    const v = p.rates[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fail(`${p.id}: rates.${k} must be a finite number >= 0`);
  }
  if (p.effectiveDate !== undefined && !isIsoDate(p.effectiveDate)) fail(`${p.id}: effectiveDate must be YYYY-MM-DD`);
  if (p.tokenizer !== undefined && typeof p.tokenizer !== 'string') fail(`${p.id}: tokenizer must be a string`);
  if (p.longContext !== undefined) {
    if (!isPlainObject(p.longContext) || !Number.isFinite(p.longContext.overTokens)) {
      fail(`${p.id}: longContext must be an object with a finite overTokens`);
    }
  }
}

/** Raw value with the non-anthropic cache-write default normalizeEntry applies (absent -> 0). */
function rateOf(e, k) {
  if (e[k] === undefined && e.provider !== 'anthropic' && (k === 'cacheWrite5m' || k === 'cacheWrite1h')) return 0;
  return e[k];
}

/** Differences between the proposal and entry E; omitted longContext keys do not count. */
function diffFields(E, p) {
  const changes = [];
  for (const k of RATE_KEYS) {
    if (rateOf(E, k) !== p.rates[k]) changes.push({ field: k, from: E[k], to: p.rates[k] });
  }
  if (p.tokenizer !== undefined && p.tokenizer !== E.tokenizer) {
    changes.push({ field: 'tokenizer', from: E.tokenizer, to: p.tokenizer });
  }
  const lcE = isPlainObject(E.longContext) ? E.longContext : null;
  if (p.longContext) {
    for (const k of LC_KEYS) {
      const before = lcE && has(lcE, k) ? lcE[k] : undefined;
      if (has(p.longContext, k) && p.longContext[k] !== before) {
        changes.push({ field: `longContext.${k}`, from: before, to: p.longContext[k] });
      }
    }
  }
  if (changes.length === 0) return changes;
  // A real change replaces longContext: report what the replacement drops.
  if (lcE && !p.longContext) changes.push({ field: 'longContext', from: 'present', to: 'removed' });
  if (lcE && p.longContext) {
    for (const k of LC_KEYS) {
      if (has(lcE, k) && !has(p.longContext, k))
        changes.push({ field: `longContext.${k}`, from: lcE[k], to: 'removed' });
    }
  }
  return changes;
}

/** Why an unchanged entry must not be stamped (inferred / id-unverified notes), else null. */
function inferredBlock(E, p) {
  const lcE = isPlainObject(E.longContext) ? E.longContext : null;
  const checks = [
    ['_note', E._note, p.rates],
    ['longContext._note', lcE && lcE._note, p.longContext],
  ];
  for (const [label, note, block] of checks) {
    if (typeof note !== 'string') continue;
    if (UNVERIFIED_RE.test(note)) return `${label} says "id unverified"; only a person can clear it`;
    if (!INFERRED_RE.test(note)) continue;
    const fields = [...note.matchAll(INFERRED_FIELD_RE)].map((m) => m[1]);
    const missing = fields.filter((f) => !block || !has(block, f));
    if (fields.length === 0) return `${label} marks a value as inferred; only a person can clear it`;
    if (missing.length > 0)
      return `${label} marks ${missing.join(', ')} as inferred and the proposal does not supply it`;
  }
  return null;
}

function orderedLongContext(lc) {
  const out = {};
  for (const k of LC_KEYS) if (has(lc, k)) out[k] = lc[k];
  if (typeof lc._note === 'string') out._note = lc._note;
  return out;
}

/** The new dated entry: proposal rates, carried-forward non-rate keys of E, then dates. */
function buildEntry(E, p, fetchedAt, validFrom, validUntil) {
  const n = {};
  n.provider = p.provider || E.provider;
  for (const k of RATE_KEYS) n[k] = p.rates[k];
  const tokenizer = p.tokenizer !== undefined ? p.tokenizer : E.tokenizer;
  if (tokenizer !== undefined) n.tokenizer = tokenizer;
  for (const k of Object.keys(E)) if (!BUILT_KEYS.has(k)) setOwn(n, k, clone(E[k]));
  if (p.longContext) n.longContext = orderedLongContext(p.longContext);
  const notes = typeof E._note === 'string' ? E._note.split(NOTE_SEP).filter((s) => s && s !== FETCH_DATE_NOTE) : [];
  if (p.effectiveDate === undefined && validFrom !== undefined) notes.push(FETCH_DATE_NOTE);
  if (notes.length > 0) n._note = notes.join(NOTE_SEP);
  if (validFrom !== undefined) n.validFrom = validFrom;
  if (validUntil !== undefined) n.validUntil = validUntil;
  n.verifiedAt = fetchedAt;
  return n;
}

/**
 * Plan one existing model. Returns { value, kind, validFrom?, changes?, reason?, record? }
 * where `value` is the (cloned) new model value and `record` asks for a config `verified` entry.
 */
function planExisting(id, baseRaw, p, fetchedAt, isConfig) {
  const wasArray = Array.isArray(baseRaw);
  const entries = clone([].concat(baseRaw));
  if (entries.length === 0 || !entries.every(isPlainObject)) fail(`${id}: existing history has a malformed entry`);
  if (entries.some((e) => isIsoDate(e.verifiedAt) && e.verifiedAt > fetchedAt)) {
    fail(`${id}: fetchedAt ${fetchedAt} is older than an existing verifiedAt`);
  }
  const shape = () => (wasArray || entries.length > 1 ? entries : entries[0]);
  const D = p.effectiveDate !== undefined ? p.effectiveDate : fetchedAt;
  const cur = entries.find((e) => covers(e, fetchedAt)) || null;
  const idx = entries.findIndex((e) => covers(e, D));
  if (idx < 0) fail(`${id}: no entry of its history covers ${D}; gaps are not filled automatically`);
  const E = entries[idx];
  const isFuture = !!E.validFrom && E.validFrom > fetchedAt;
  const changes = diffFields(E, p);

  if (changes.length === 0) {
    if (E !== cur && !isFuture)
      return { value: shape(), kind: 'unchanged-skipped', reason: `${D} falls in a past entry` };
    const blocked = inferredBlock(E, p);
    if (blocked) return { value: shape(), kind: 'unchanged-skipped', reason: blocked };
    if (E.verifiedAt === fetchedAt)
      return { value: shape(), kind: 'verified', reason: `already verified on ${fetchedAt}` };
    if (isConfig) {
      if (E !== cur) {
        return {
          value: shape(),
          kind: 'unchanged-skipped',
          reason: 'unchanged future price; costs.ratesVerified vouches for the current entry only',
        };
      }
      return { value: shape(), kind: 'verified', record: true };
    }
    E.verifiedAt = fetchedAt;
    return { value: shape(), kind: 'verified' };
  }

  if (!isFuture) {
    if (cur && cur.validFrom && D <= cur.validFrom) {
      fail(`${id}: effective date ${D} is at or before the current validFrom ${cur.validFrom}`);
    }
    if (E !== cur) fail(`${id}: effective date ${D} falls in a past entry; past entries are never edited`);
  }

  if (isFuture && D === E.validFrom) {
    entries[idx] = buildEntry(E, p, fetchedAt, E.validFrom, E.validUntil);
  } else {
    const until = E.validUntil;
    E.validUntil = addDays(D, -1);
    entries.splice(idx + 1, 0, buildEntry(E, p, fetchedAt, D, until));
  }
  return { value: entries, kind: isFuture ? 'future-edited' : 'changed', validFrom: D, changes };
}

function buildNew(p, fetchedAt) {
  const n = { provider: p.provider };
  for (const k of RATE_KEYS) n[k] = p.rates[k];
  if (p.tokenizer !== undefined) n.tokenizer = p.tokenizer;
  if (p.longContext) n.longContext = orderedLongContext(p.longContext);
  n.verifiedAt = fetchedAt;
  return n;
}

/**
 * @param {Record<string, object|object[]>} table see the target contract above
 * @param {object[]} models NormalizedPatch[]
 * @param {{fetchedAt: string, target: 'defaults'|'config', shipped?: Record<string, object|object[]>}} opts
 */
function applyProposal(table, models, opts) {
  if (!isPlainObject(table)) fail('table must be an object');
  if (!Array.isArray(models)) fail('models must be an array');
  const o = isPlainObject(opts) ? opts : {};
  if (!isIsoDate(o.fetchedAt)) fail('opts.fetchedAt must be a YYYY-MM-DD date');
  if (o.target !== 'defaults' && o.target !== 'config') fail("opts.target must be 'defaults' or 'config'");
  if (o.shipped !== undefined && !isPlainObject(o.shipped)) fail('opts.shipped must be an object');
  const { fetchedAt } = o;
  const shipped = o.shipped || {};
  const isConfig = o.target === 'config';

  const out = isConfig ? {} : clone(table);
  const verified = {};
  const diff = [];
  const seen = new Set();

  models.forEach((p, i) => {
    checkPatch(p, i);
    const { id } = p;
    if (seen.has(id)) fail(`${id}: duplicate id in proposal`);
    seen.add(id);
    let baseRaw;
    if (has(table, id)) baseRaw = table[id];
    else if (has(shipped, id)) baseRaw = shipped[id];

    if (p.new === true && baseRaw === undefined) {
      setOwn(out, id, buildNew(p, fetchedAt));
      diff.push({ id, kind: 'new', changes: RATE_KEYS.map((k) => ({ field: k, from: undefined, to: p.rates[k] })) });
      return;
    }
    if (baseRaw === undefined) fail(`${id}: unknown model (set new: true to add it)`);

    const plan = planExisting(id, baseRaw, p, fetchedAt, isConfig);
    // Rerunning a proposal that added this model: equal values are a no-op, a real collision throws.
    if (p.new === true && plan.changes) fail(`${id}: marked new but already exists with different values`);

    if (id === FALLBACK_DEFAULT_MODEL) {
      if (isConfig && plan.record) {
        setOwn(verified, id, fetchedAt);
        diff.push({ id, kind: 'verified' });
        return;
      }
      const line = { id, kind: 'protected', reason: `${id} is the fallback default model and is never altered` };
      if (plan.changes) line.changes = plan.changes;
      diff.push(line);
      return;
    }

    if (plan.kind === 'changed' || plan.kind === 'future-edited') {
      const problems = validateHistory(Object.defineProperty({}, id, { value: plan.value, enumerable: true }));
      if (problems.length > 0) {
        fail(`${id}: resulting history is invalid (${problems.map((x) => x.problem).join(', ')})`);
      }
      setOwn(out, id, plan.value);
    } else if (!isConfig) {
      setOwn(out, id, plan.value);
    }
    if (plan.record) setOwn(verified, id, fetchedAt);

    const line = { id, kind: plan.kind };
    if (plan.validFrom) line.validFrom = plan.validFrom;
    if (plan.changes) line.changes = plan.changes;
    if (plan.reason) line.reason = plan.reason;
    diff.push(line);
  });

  return { table: out, verified, diff };
}

module.exports = { applyProposal, FETCH_DATE_NOTE };
