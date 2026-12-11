'use strict';
const fs = require('fs');
const path = require('path');
const { parseCostLog } = require('../../parse-cost-log');
const { loadRates, isPlainObject } = require('../../pricing');
const DEFAULT_RATES = require('../../default-rates.json');
const { staleModels, validateHistory, formatIds, usedModelIdsFromRows } = require('../../rates-currency');

const ACTION_PREFIX = 'ACTION: rates are stale for';

/** The imperative line the agent acts on; printed only when something is stale. */
function actionLine(ids) {
  return `${ACTION_PREFIX} ${formatIds(ids)}; ask the user whether to refresh now (see docs/RATE_REFRESH.md)`;
}

/** Same, reading the ledger file at `root`. Absent ledger -> empty set. */
function usedModelIds({ root, now, maxAgeDays, file = 'docs/AI_COST_LOG.md' }) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) return new Set();
  const rows = parseCostLog(fs.readFileSync(filePath, 'utf8'));
  return usedModelIdsFromRows(rows, now, maxAgeDays);
}

function resolveConfig(root, config) {
  if (config) return config;
  // Lazy: generate-plan.js is a heavy module and the validator must stay cheap to load.
  const { loadConfig } = require('../../../generate-plan');
  return loadConfig(root);
}

/**
 * Classify rate currency for the project at `root`. No network; `now` is injected.
 * @returns {{ result: ReturnType<typeof staleModels>, violations: object[] }}
 */
function checkRates({ root = process.cwd(), now = new Date(), config } = {}) {
  const cfg = resolveConfig(root, config);
  const costs = (cfg && isPlainObject(cfg.costs) && cfg.costs) || {};
  const maxAgeDays =
    typeof costs.ratesMaxAgeDays === 'number' && costs.ratesMaxAgeDays > 0 ? costs.ratesMaxAgeDays : 30;
  const usedIds = usedModelIds({ root, now, maxAgeDays });
  const result = staleModels(loadRates(cfg).models, now, {
    maxAgeDays,
    usedIds,
    // Normalized (same as `rates`): override detection deep-compares whole values.
    shipped: loadRates({}).models,
    verified: isPlainObject(costs.ratesVerified) ? costs.ratesVerified : {},
  });

  const violations = [];
  if (result.stale.length > 0) {
    const models = result.stale.map(({ id, ageDays, verifiedAt }) => ({ id, ageDays, verifiedAt }));
    violations.push({
      code: 'rates-stale',
      models,
      message: `${models.length} model rate(s) in use are unverified or older than ${maxAgeDays} days`,
    });
  }
  for (const id of result.superseded) violations.push({ code: 'rates-override-superseded', id });

  // History validity is checked on the RAW tables, not the normalized ones.
  const sources = [
    ['defaults', DEFAULT_RATES.models],
    ['config', costs.modelRates],
  ];
  for (const [source, raw] of sources) {
    for (const { id, problem } of validateHistory(raw)) {
      violations.push({ code: 'rates-history-invalid', id, problem, source });
    }
  }
  return { result, violations };
}

function lintRates(opts = {}) {
  return checkRates(opts).violations;
}

module.exports = { lintRates, checkRates, actionLine, ACTION_PREFIX, usedModelIds };
