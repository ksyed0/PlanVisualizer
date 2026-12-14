#!/usr/bin/env node
'use strict';
const path = require('path');
const { Repository } = require('./lib/repository');
const { indexAll } = require('./lib/repository/indexers');
const { runCrossEntityChecks } = require('./lib/repository/validators/cross-entity');
const { lintCostLog, summarizeCostLogFile } = require('./lib/repository/validators/cost-log');
const { lintRates, actionLine } = require('./lib/repository/validators/rates');
const { classify, TIER } = require('./lib/repository/validation');

// Script-relative like refresh-rates and generate-plan, so the project root never depends on cwd.
const ROOT = path.join(__dirname, '..');

function main({ root = ROOT, now = new Date(), config } = {}) {
  const repo = Repository.getInstance({ root });
  try {
    const indexResult = indexAll({ index: repo.index, markdown: repo.markdown, warningsChannel: repo.warningsChannel });
    const crossWarnings = runCrossEntityChecks({ index: repo.index });
    const costLogWarnings = lintCostLog({ root });
    const rateWarnings = lintRates({ root, now, config });
    for (const w of crossWarnings) repo.warningsChannel.append(w);
    for (const w of costLogWarnings) repo.warningsChannel.append(w);
    for (const w of rateWarnings) repo.warningsChannel.append(w);
    const all = [...indexResult.warnings, ...crossWarnings, ...costLogWarnings, ...rateWarnings];
    const tiered = { error: [], warning: [], report: [] };
    for (const w of all) tiered[classify(w)].push(w);
    console.log(
      `[plan:lint] errors: ${tiered.error.length}, warnings: ${tiered.warning.length}, reports: ${tiered.report.length}`,
    );
    for (const e of tiered.error) console.log('  ERROR  ', JSON.stringify(e));
    for (const w of tiered.warning) console.log('  warn   ', JSON.stringify(w));
    const stale = rateWarnings.find((w) => w.code === 'rates-stale');
    if (stale) console.log(actionLine(stale.models.map((m) => m.id)));
    for (const r of tiered.report.slice(0, 20)) console.log('  report ', JSON.stringify(r));
    const cs = summarizeCostLogFile({ root });
    if (cs.fallback > 0 || cs.unmeasured > 0 || cs.unknownModel > 0) {
      console.log(
        `[plan:lint] cost-log: ${cs.fallback} fallback, ${cs.unmeasured} unmeasured, ${cs.unknownModel} unknown-model session/model rows`,
      );
    }
    if (tiered.error.length > 0) process.exitCode = 1;
  } finally {
    try {
      repo.close();
    } catch {
      /* ignore */
    }
    Repository._reset();
  }
}
if (require.main === module) main();
module.exports = { main };
