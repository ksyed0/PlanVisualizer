'use strict';

/**
 * rates-currency.js — rate-table currency checks (ENH-0016 / US-0295).
 *
 * Pure functions: `now` is always injected, nothing reads the clock. Dates are
 * UTC YYYY-MM-DD strings. Prices are never changed here; this only reports.
 */

const { resolveRate, isIsoDate, isPlainObject } = require('./pricing');
const { deduplicateSessions } = require('./parse-cost-log');

const DAY_MS = 86400000;
const PRICE_KEYS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'];

function toDay(date) {
  return date.toISOString().slice(0, 10);
}

function dayNumber(iso) {
  return Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
}

/** Add `n` (may be negative) UTC days to a YYYY-MM-DD string. */
function addDays(iso, n) {
  return toDay(new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS));
}

/** The price-bearing fields of a Rate (incl. longContext), ignoring verifiedAt/_note/_comment. */
function rateValues(rate) {
  const out = { provider: rate.provider };
  for (const k of PRICE_KEYS) out[k] = rate[k];
  if (rate.longContext !== undefined) {
    out.longContext = { ...rate.longContext };
    delete out.longContext._note;
    delete out.longContext._comment;
    delete out.longContext.verifiedAt;
  }
  return out;
}

function sameValues(a, b) {
  return JSON.stringify(sortKeys(rateValues(a))) === JSON.stringify(sortKeys(rateValues(b)));
}

function sortKeys(v) {
  if (!isPlainObject(v)) return v;
  return Object.fromEntries(
    Object.keys(v)
      .sort()
      .map((k) => [k, sortKeys(v[k])]),
  );
}

/** Deep equality of two whole model values (Rate or Rate[]), used to detect an override. */
function sameModel(a, b) {
  return JSON.stringify(sortKeys(wrap(a))) === JSON.stringify(sortKeys(wrap(b)));
}

function wrap(v) {
  return Array.isArray(v) ? v.map(sortKeys) : sortKeys(v);
}

/** Effective verifiedAt: the LATER of the entry's own stamp and a valid own-property verified[id]. */
function effectiveVerifiedAt(entry, id, verified) {
  const own = isIsoDate(entry.verifiedAt) ? entry.verifiedAt : null;
  const v = verified && Object.prototype.hasOwnProperty.call(verified, id) ? verified[id] : null;
  const cfg = isIsoDate(v) ? v : null;
  if (own && cfg) return own > cfg ? own : cfg;
  return own || cfg;
}

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const MAX_LISTED_IDS = 10;

/**
 * Render model ids for plain-text, agent-facing output. Ids are repo-controlled, so only
 * conservative names are echoed; the rest are replaced by a count, and the list is capped.
 */
function formatIds(ids) {
  const safe = [];
  let unusual = 0;
  for (const id of ids) {
    if (typeof id === 'string' && SAFE_ID_RE.test(id)) safe.push(id);
    else unusual++;
  }
  const parts = safe.slice(0, MAX_LISTED_IDS);
  let text = parts.join(', ');
  if (safe.length > MAX_LISTED_IDS) text += `${text ? ' ' : ''}and ${safe.length - MAX_LISTED_IDS} more`;
  if (unusual > 0) text += `${text ? ', ' : ''}+${unusual} ids with unusual names`;
  return text;
}

/**
 * Distinct models of ledger rows dated within the last `maxAgeDays` days of `now`
 * (future-dated rows count). Rows are de-duplicated per session first so lint and the
 * Costs caption agree.
 */
function usedModelIdsFromRows(rows, now, maxAgeDays) {
  const used = new Set();
  const cutoff = addDays(toDay(now), -maxAgeDays);
  for (const row of deduplicateSessions(rows)) {
    if (row.model && row.model !== 'unknown (legacy)' && row.date >= cutoff) used.add(row.model);
  }
  return used;
}

const ID_UNVERIFIED_RE = /id unverified/i;

/** True when the entry's top-level or longContext `_note` says "id unverified". */
function idUnverified(entry) {
  const notes = [entry._note, isPlainObject(entry.longContext) ? entry.longContext._note : undefined];
  return notes.some((n) => typeof n === 'string' && ID_UNVERIFIED_RE.test(n));
}

/**
 * Classify the models in use by how current their rate data is.
 * @param {Record<string, object|object[]>} rates effective table (loadRates(config).models)
 * @param {Date} now injected clock
 * @param {{maxAgeDays:number, usedIds:Set<string>, shipped?:object, verified?:Record<string,string>}} opts
 */
function staleModels(rates, now, opts) {
  const { maxAgeDays, usedIds, shipped = {}, verified = {} } = opts;
  const today = toDay(now);
  const result = { stale: [], unverifiable: [], missing: [], superseded: [], verifiedAtById: {} };
  const has = (obj, id) => Object.prototype.hasOwnProperty.call(obj, id);

  for (const id of usedIds) {
    if (!has(rates, id)) {
      result.missing.push(id);
      continue;
    }
    const entry = resolveRate(rates, id, today);
    const isOverride = !has(shipped, id) || !sameModel(rates[id], shipped[id]);

    // Superseded: values differ AND the override is unverified or the shipped entry was verified later.
    if (isOverride && has(shipped, id) && entry) {
      const shippedEntry = resolveRate(shipped, id, today);
      if (shippedEntry && !sameValues(entry, shippedEntry)) {
        const own = effectiveVerifiedAt(entry, id, verified);
        const shippedAt = isIsoDate(shippedEntry.verifiedAt) ? shippedEntry.verifiedAt : null;
        if (!own || (shippedAt && shippedAt > own)) result.superseded.push(id);
      }
    }

    // Deprecated, no current rate, or an "id unverified" note (only a person can clear it; a refresh
    // never stamps such an entry): listed once as unverifiable, never stale, so it never nags.
    if (!entry || (entry.deprecatesOn && entry.deprecatesOn < today) || idUnverified(entry)) {
      result.unverifiable.push(id);
      continue;
    }

    const verifiedAt = effectiveVerifiedAt(entry, id, verified);
    result.verifiedAtById[id] = verifiedAt;

    if (!verifiedAt) {
      result.stale.push({ id, verifiedAt: null, ageDays: null });
      continue;
    }
    const ageDays = Math.floor(dayNumber(today) - dayNumber(verifiedAt));
    if (ageDays > maxAgeDays) result.stale.push({ id, verifiedAt, ageDays });
  }
  return result;
}

/**
 * Check dated-history contiguity on RAW rate JSON: sorted by validFrom, each
 * validUntil + 1 day must equal the next validFrom. Bare objects are fine.
 */
function validateHistory(raw) {
  const problems = [];
  if (!isPlainObject(raw)) return problems;
  for (const [id, value] of Object.entries(raw)) {
    if (!Array.isArray(value)) continue;
    const add = (problem) => {
      if (!problems.some((p) => p.id === id && p.problem === problem)) problems.push({ id, problem });
    };
    if (value.some((e) => !isPlainObject(e))) {
      add('bad-entry');
      continue;
    }
    const dateOk = (d) => d === undefined || isIsoDate(d);
    if (value.some((e) => !dateOk(e.validFrom) || !dateOk(e.validUntil))) {
      add('bad-entry');
      continue;
    }
    const sorted = [...value].sort((a, b) => (a.validFrom || '').localeCompare(b.validFrom || ''));
    const bad = sorted.some(
      (e, i) => i < sorted.length - 1 && (!isIsoDate(e.validUntil) || !isIsoDate(sorted[i + 1].validFrom)),
    );
    if (bad) {
      add('bad-entry');
      continue;
    }
    for (let i = 0; i < sorted.length - 1; i++) {
      const expected = addDays(sorted[i].validUntil, 1);
      const next = sorted[i + 1].validFrom;
      if (next > expected) add('gap');
      else if (next < expected) add('overlap');
    }
  }
  return problems;
}

module.exports = {
  isSafeId: (id) => typeof id === 'string' && SAFE_ID_RE.test(id),
  staleModels,
  effectiveVerifiedAt,
  validateHistory,
  addDays,
  formatIds,
  usedModelIdsFromRows,
};
