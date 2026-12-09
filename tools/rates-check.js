#!/usr/bin/env node
'use strict';
const { checkRates, actionLine } = require('./lib/repository/validators/rates');

const USAGE = 'Usage: rates-check [--now YYYY-MM-DD]';

function parseNow(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

/** Report lines for a staleModels result. ACTION line is present only when something is stale. */
function formatRatesReport(result) {
  const lines = [];
  if (result.stale.length > 0) {
    lines.push('Stale (unverified or older than the limit):');
    for (const s of result.stale) {
      lines.push(`  ${s.id}: ${s.verifiedAt ? `${s.ageDays} days old, verified ${s.verifiedAt}` : 'never verified'}`);
    }
  }
  if (result.superseded.length > 0) {
    lines.push('Superseded (config override differs from the shipped rate):');
    for (const id of result.superseded) lines.push(`  ${id}`);
  }
  if (result.unverifiable.length > 0) {
    lines.push('Unverifiable (deprecated or no current rate; shown once, never nags):');
    for (const id of result.unverifiable) lines.push(`  ${id}`);
  }
  if (result.missing.length > 0) {
    lines.push('Missing (used in the ledger, no rate configured):');
    for (const id of result.missing) lines.push(`  ${id}`);
  }
  if (lines.length === 0) lines.push('All rates in use are current.');
  if (result.stale.length > 0) lines.push(actionLine(result.stale.map((s) => s.id)));
  return lines;
}

function main(argv = process.argv.slice(2), io = {}) {
  const log = io.log || console.log;
  const error = io.error || console.error;
  const root = io.root || process.cwd();
  let now = new Date();
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--now') {
      now = parseNow(argv[++i]);
      if (!now) {
        error(USAGE);
        return 2;
      }
    } else {
      error(USAGE);
      return 2;
    }
  }
  const { result } = checkRates({ root, now });
  for (const line of formatRatesReport(result)) log(line);
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, formatRatesReport };
