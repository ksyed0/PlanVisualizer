'use strict';

const {
  rollupCostByModel,
  rollupCostByHarness,
  tokenMixWithSource,
  resolveTokenizerFactors,
  computeDrift,
} = require('./compute-costs');
const { loadRates } = require('./pricing');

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
