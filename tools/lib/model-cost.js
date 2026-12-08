'use strict';

const {
  rollupCostByModel,
  rollupCostByHarness,
  tokenMixWithSource,
  resolveTokenizerFactors,
} = require('./compute-costs');
const { loadRates } = require('./pricing');

/** ENH-0007 / US-0278: data for the Costs tab model + harness tables. Pure. */
function buildModelCost(costRows, config, now = new Date()) {
  const pricing = loadRates(config);
  const { mix, source } = tokenMixWithSource(costRows, { days: 30, now });
  return {
    rollups: rollupCostByModel(costRows, pricing.models),
    byHarness: rollupCostByHarness(costRows),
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
