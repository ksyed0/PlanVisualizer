'use strict';

/**
 * pricing.js — the single place token cost is computed (ENH-0007 / US-0274).
 *
 * Rates are USD per 1M tokens, loaded from default-rates.json and overridden or
 * extended per model ID by config.costs.modelRates.
 *
 * Shape of `loadRates(config).models[id]`: `Rate | Rate[]`. A model ID maps to
 * one Rate, or to an array of dated Rates (validFrom/validUntil, inclusive
 * YYYY-MM-DD) so a scheduled price change is modelled as two entries; the one
 * valid on the record's date is used. Consumers must wrap with `[].concat(...)`.
 *
 * Robustness: entries are normalised at load. Non-anthropic entries may omit
 * cacheWrite5m/cacheWrite1h (default 0). An entry that is still not a full Rate
 * of finite non-negative numbers is dropped, so its model is "unknown" and is
 * priced at the default model with source 'fallback' (never NaN, never a throw).
 */

const DEFAULT_RATES = require('./default-rates.json');

const TOKEN_KEYS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'];
const FALLBACK_DEFAULT_MODEL = 'claude-sonnet-4-6';
const PER_MILLION = 1e6;
const UNKNOWN_MODEL = 'unknown';

// Least trusted first; the first match wins when several sources compete.
const SOURCE_TRUST_ORDER = ['unmeasured', 'fallback', 'computed-approx', 'computed-unverified', 'computed'];

function leastTrusted(sources) {
  return SOURCE_TRUST_ORDER.find((s) => sources.includes(s)) || 'computed';
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isRate(r) {
  return TOKEN_KEYS.every((k) => Number.isFinite(r[k]) && r[k] >= 0);
}

/** True only for a real calendar date written exactly as YYYY-MM-DD (UTC). */
function isIsoDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Normalise one Rate entry; returns null when it is not a usable full Rate. */
function normalizeEntry(entry) {
  if (!isPlainObject(entry)) return null;
  const rate = { ...entry };
  // An invalid verifiedAt is treated as absent; it never drops the entry (ENH-0016).
  if (rate.verifiedAt !== undefined && !isIsoDate(rate.verifiedAt)) delete rate.verifiedAt;
  if (rate.provider !== 'anthropic') {
    if (rate.cacheWrite5m === undefined) rate.cacheWrite5m = 0;
    if (rate.cacheWrite1h === undefined) rate.cacheWrite1h = 0;
  }
  if (!isRate(rate)) return null;
  if (rate.longContext !== undefined) {
    const lc = rate.longContext;
    if (!isPlainObject(lc) || !Number.isFinite(lc.overTokens) || !isRate({ ...rate, ...lc })) {
      delete rate.longContext;
    }
  }
  return rate;
}

function normalizeModel(value) {
  const entries = [].concat(value).map(normalizeEntry).filter(Boolean);
  if (entries.length === 0) return null;
  return Array.isArray(value) ? entries : entries[0];
}

/** Merge shipped defaults with config.costs overrides. Tolerates a missing/malformed costs block. */
function loadRates(config) {
  const costs = (config && isPlainObject(config.costs) && config.costs) || {};
  const overrides = isPlainObject(costs.modelRates) ? costs.modelRates : {};

  const raw = { ...DEFAULT_RATES.models };
  for (const [id, value] of Object.entries(overrides)) {
    if (value !== null && typeof value === 'object') raw[id] = value; // skip null / primitives
  }
  const models = {};
  for (const [id, value] of Object.entries(raw)) {
    const normalized = normalizeModel(value);
    if (normalized) models[id] = normalized;
  }
  // Last-resort safety net: the shipped default model must always be resolvable.
  if (!models[FALLBACK_DEFAULT_MODEL]) {
    models[FALLBACK_DEFAULT_MODEL] = normalizeModel(DEFAULT_RATES.models[FALLBACK_DEFAULT_MODEL]);
  }

  const wanted = costs.defaultModel || DEFAULT_RATES.defaultModel;
  const defaultModel =
    typeof wanted === 'string' && Object.prototype.hasOwnProperty.call(models, wanted)
      ? wanted
      : FALLBACK_DEFAULT_MODEL;

  const tiers = isPlainObject(costs.serviceTierMultipliers) ? costs.serviceTierMultipliers : {};
  return {
    models,
    defaultModel,
    serviceTierMultipliers: { ...DEFAULT_RATES.serviceTierMultipliers, ...tiers },
  };
}

/**
 * Round fractional counts to the nearest non-negative integer (some harnesses
 * report floats); null when any bucket is negative, non-finite or not a number.
 */
function normalizeTokens(tokens) {
  if (!tokens || typeof tokens !== 'object') return null;
  const out = {};
  for (const k of TOKEN_KEYS) {
    const n = tokens[k];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
    out[k] = Math.round(n);
  }
  return out;
}

function normalizeDate(date) {
  const d = String(date ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

/**
 * Pick the Rate entry valid on `date` for a model ID. With no usable date, pick
 * the current price (an entry with no validUntil). Null if none applies.
 */
function resolveRate(models, modelId, date) {
  if (typeof modelId !== 'string' || !Object.prototype.hasOwnProperty.call(models, modelId)) {
    return null;
  }
  const entries = [].concat(models[modelId]);
  const day = normalizeDate(date);
  if (!day) return entries.find((r) => !r.validUntil) || entries[0];
  return entries.find((r) => (!r.validFrom || day >= r.validFrom) && (!r.validUntil || day <= r.validUntil)) || null;
}

function selectTier(rate, tokens, granularity) {
  const lc = rate.longContext;
  if (!lc || granularity === 'session') return rate;
  // Total input-side tokens of this one request. The providers' tables state the
  // threshold on prompt/input length; Anthropic's Haiku note says it counts cache
  // reads and writes, and OpenAI/Gemini prompts include cached tokens, so we use
  // input + cache writes + cache reads for all three.
  const inputSide = tokens.input + tokens.cacheWrite5m + tokens.cacheWrite1h + tokens.cacheRead;
  if (inputSide <= lc.overTokens) return rate;
  return { ...rate, ...lc };
}

function costOf(rate, tokens) {
  return (
    (tokens.input * rate.input +
      tokens.cacheWrite5m * rate.cacheWrite5m +
      tokens.cacheWrite1h * rate.cacheWrite1h +
      tokens.cacheRead * rate.cacheRead +
      tokens.output * rate.output) /
    PER_MILLION
  );
}

function priceWith(rates, record, opts) {
  const tokens = record && record.measured !== false ? normalizeTokens(record.tokens) : null;
  if (!tokens) return { costUsd: 0, source: 'unmeasured' };
  const { models, defaultModel, serviceTierMultipliers } = rates;
  const sources = ['computed'];

  let rate = resolveRate(models, record.model, record.date);
  if (!rate) {
    sources.push('fallback');
    rate = resolveRate(models, defaultModel, record.date) || [].concat(models[defaultModel])[0];
  }
  if (record.granularity === 'session') sources.push('computed-approx');
  if (opts && opts.verified === false) sources.push('computed-unverified');

  const tier = selectTier(rate, tokens, record.granularity);
  const multiplier = serviceTierMultipliers[record.serviceTier] ?? 1;
  return { costUsd: costOf(tier, tokens) * multiplier, source: leastTrusted(sources), tokens };
}

/**
 * Price one usage record. Per-request pricing only: long-context tiers key off
 * this single record's tokens. Returns unrounded USD.
 */
function priceRecord(record, config, opts) {
  const { costUsd, source } = priceWith(loadRates(config), record, opts);
  return { costUsd, source };
}

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

/** Price each record on its own, then aggregate to one row per (sessionId, model). */
function priceRecords(records, config, opts) {
  const rates = loadRates(config);
  const rows = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    if (!isPlainObject(r)) continue;
    // A record with no model is priced at the default model's RATES (see priceWith) but
    // labelled honestly, so it cannot collide with a real default-model key.
    const model = typeof r.model === 'string' ? r.model : UNKNOWN_MODEL;
    const key = JSON.stringify([r.sessionId, model]);
    let row = rows.get(key);
    if (!row) {
      row = {
        sessionId: r.sessionId,
        model,
        provider: r.provider,
        harness: r.harness,
        date: r.date,
        branch: r.branch ?? null,
        tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
        costUsd: 0,
        sources: [],
      };
      rows.set(key, row);
    }
    const priced = priceWith(rates, r, opts);
    row.costUsd += priced.costUsd;
    row.sources.push(priced.source);
    if (priced.source !== 'unmeasured') {
      for (const k of TOKEN_KEYS) row.tokens[k] += priced.tokens[k];
    }
  }
  return [...rows.values()].map(({ sources, costUsd, ...row }) => ({
    ...row,
    costUsd: round6(costUsd),
    source: leastTrusted(sources),
  }));
}

module.exports = {
  loadRates,
  priceRecord,
  priceRecords,
  resolveRate,
  normalizeDate,
  isIsoDate,
  isPlainObject,
  FALLBACK_DEFAULT_MODEL,
};
