'use strict';

/**
 * pricing.js — the single place token cost is computed (ENH-0007 / US-0274).
 *
 * Rates are USD per 1M tokens, loaded from default-rates.json and overridden or
 * extended per model ID by config.costs.modelRates. A model ID maps to one Rate
 * or to an array of Rates with validFrom/validUntil (inclusive YYYY-MM-DD) so a
 * scheduled price change is modelled as two entries; the one valid on the
 * record's date is used.
 */

const DEFAULT_RATES = require('./default-rates.json');

const TOKEN_KEYS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'];
const FALLBACK_DEFAULT_MODEL = 'claude-sonnet-4-6';
const PER_MILLION = 1e6;

// Least trusted first; the first match wins when several sources compete.
const SOURCE_TRUST_ORDER = ['unmeasured', 'fallback', 'computed-approx', 'computed-unverified', 'computed'];

function leastTrusted(sources) {
  return SOURCE_TRUST_ORDER.find((s) => sources.includes(s)) || 'computed';
}

/** Merge shipped defaults with config.costs overrides. Tolerates a missing costs block. */
function loadRates(config) {
  const costs = (config && config.costs) || {};
  return {
    models: { ...DEFAULT_RATES.models, ...(costs.modelRates || {}) },
    defaultModel: costs.defaultModel || DEFAULT_RATES.defaultModel || FALLBACK_DEFAULT_MODEL,
    serviceTierMultipliers: {
      ...DEFAULT_RATES.serviceTierMultipliers,
      ...(costs.serviceTierMultipliers || {}),
    },
  };
}

function isValidTokenCount(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

function tokensAreValid(tokens) {
  return !!tokens && TOKEN_KEYS.every((k) => isValidTokenCount(tokens[k]));
}

/** Pick the Rate entry valid on `date` for a model ID, or null if none is. */
function resolveRate(models, modelId, date) {
  if (typeof modelId !== 'string' || !Object.prototype.hasOwnProperty.call(models, modelId)) return null;
  const entries = [].concat(models[modelId]);
  return entries.find((r) => (!r.validFrom || date >= r.validFrom) && (!r.validUntil || date <= r.validUntil)) || null;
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

/**
 * Price one usage record. Per-request pricing only: long-context tiers key off
 * this single record's tokens. Returns unrounded USD.
 */
function priceRecord(record, config, opts) {
  if (!record || record.measured === false || !tokensAreValid(record.tokens)) {
    return { costUsd: 0, source: 'unmeasured' };
  }
  const { models, defaultModel, serviceTierMultipliers } = loadRates(config);
  const sources = ['computed'];

  let rate = resolveRate(models, record.model, record.date);
  if (!rate) {
    sources.push('fallback');
    rate = resolveRate(models, defaultModel, record.date) || [].concat(models[defaultModel])[0];
  }
  if (record.granularity === 'session') sources.push('computed-approx');
  if (opts && opts.verified === false) sources.push('computed-unverified');

  const tier = selectTier(rate, record.tokens, record.granularity);
  const multiplier = serviceTierMultipliers[record.serviceTier] ?? 1;
  return { costUsd: costOf(tier, record.tokens) * multiplier, source: leastTrusted(sources) };
}

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

/** Price each record on its own, then aggregate to one row per (sessionId, model). */
function priceRecords(records, config, opts) {
  const { defaultModel } = loadRates(config);
  const rows = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    const model = typeof r.model === 'string' ? r.model : defaultModel;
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
    const priced = priceRecord(r, config, opts);
    row.costUsd += priced.costUsd;
    row.sources.push(priced.source);
    if (priced.source !== 'unmeasured') {
      for (const k of TOKEN_KEYS) row.tokens[k] += r.tokens[k];
    }
  }
  return [...rows.values()].map(({ sources, costUsd, ...row }) => ({
    ...row,
    costUsd: round6(costUsd),
    source: leastTrusted(sources),
  }));
}

module.exports = { loadRates, priceRecord, priceRecords };
