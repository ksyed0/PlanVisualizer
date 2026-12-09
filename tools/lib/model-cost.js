'use strict';

const {
  rollupCostByModel,
  rollupCostByHarness,
  tokenMixWithSource,
  resolveTokenizerFactors,
  computeDrift,
} = require('./compute-costs');
const { loadRates, resolveRate, isPlainObject } = require('./pricing');
const { staleModels, effectiveVerifiedAt } = require('./rates-currency');
const { usedModelIdsFromRows } = require('./repository/validators/rates');

/** US-0295: rate currency over in-use models, or null when none are in use. Pure (clock injected). */
function buildCurrency(costRows, config, now, effectiveRates) {
  const costs = (config && isPlainObject(config.costs) && config.costs) || {};
  const maxAgeDays =
    typeof costs.ratesMaxAgeDays === 'number' && costs.ratesMaxAgeDays > 0 ? costs.ratesMaxAgeDays : 30;
  const usedIds = usedModelIdsFromRows(costRows, now, maxAgeDays);
  if (usedIds.size === 0) return null;
  const shipped = loadRates({}).models;
  const verified = isPlainObject(costs.ratesVerified) ? costs.ratesVerified : {};
  const r = staleModels(effectiveRates, now, { maxAgeDays, usedIds, shipped, verified });
  const today = now.toISOString().slice(0, 10);
  const has = (o, id) => Object.prototype.hasOwnProperty.call(o, id);
  let oldest = null;
  for (const id of usedIds) {
    if (!has(effectiveRates, id)) continue;
    const entry = resolveRate(effectiveRates, id, today);
    if (!entry || (entry.deprecatesOn && entry.deprecatesOn < today)) continue;
    const isOverride = !has(shipped, id) || JSON.stringify(effectiveRates[id]) !== JSON.stringify(shipped[id]);
    const v = effectiveVerifiedAt(entry, id, isOverride, verified);
    if (v && (oldest === null || v < oldest)) oldest = v;
  }
  return { oldestVerifiedAt: oldest, staleCount: r.stale.length, superseded: r.superseded };
}

/** ENH-0007 / US-0278: data for the Costs tab model + harness tables. Pure. */
function buildModelCost(costRows, config, now = new Date(), reported = null) {
  const pricing = loadRates(config);
  const { mix, source } = tokenMixWithSource(costRows, { days: 30, now });
  const rollups = rollupCostByModel(costRows, pricing.models);
  // US-0281 / AC-1119: harness-reported vs computed cost; only models / harnesses with reported sessions get `drift`.
  const tolerance = config && config.costs ? config.costs.driftTolerance : undefined;
  for (const [model, drift] of computeDrift(costRows, reported, { tolerance })) {
    const r = rollups.find((x) => x.key === model);
    if (r) r.drift = drift;
  }
  const byHarness = rollupCostByHarness(costRows);
  for (const [harness, drift] of computeDrift(costRows, reported, { tolerance, groupBy: 'harness' })) {
    const r = byHarness.find((x) => x.key === harness);
    if (r) r.drift = drift;
  }
  return {
    rollups,
    byHarness,
    currency: buildCurrency(costRows, config, now, pricing.models),
    basis: {
      baseline: pricing.defaultModel,
      mix,
      mixSource: source,
      rates: pricing.models,
      factors: resolveTokenizerFactors(config),
    },
  };
}

module.exports = { buildModelCost };
