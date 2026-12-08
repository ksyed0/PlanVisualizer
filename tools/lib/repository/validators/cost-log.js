'use strict';
const fs = require('fs');
const path = require('path');
const { parseCostLog, deduplicateSessions } = require('../../parse-cost-log');
const { loadRates } = require('../../pricing');

// Conflict markers on their own line (<<<<<<<, =======, >>>>>>>) and the
// space-separated ">" prefix left behind by a botched manual conflict-marker
// strip (BUG-0269). Both shapes are mechanically-introduced and must never
// re-land in the committed cost ledger.
const CONFLICT_MARKER_RE = /^(<{7}|={7}|>{7})(\s.*)?$/;
const CORRUPTED_PREFIX_RE = /^> > > > > > > /;

// A ledger data row starts with a date cell. Legacy rows have 7 cells, current
// rows 11; anything else is a partially written/hand-edited row. This 7/11 rule
// must stay consistent with parse-cost-log.js (which marks other widths malformed).
const DATA_ROW_RE = /^\|\s*\d{4}-\d{2}-\d{2}\s*\|/;

function countCells(line) {
  const parts = line.trim().split('|');
  return parts.length - 2; // leading and trailing empty segments
}

function lintCostLogContent(content) {
  const warnings = [];
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    if (CONFLICT_MARKER_RE.test(line) || CORRUPTED_PREFIX_RE.test(line)) {
      warnings.push({ code: 'cost-log-corruption', line: idx + 1, content: line });
    } else if (DATA_ROW_RE.test(line)) {
      const n = countCells(line);
      if (n !== 7 && n !== 11) warnings.push({ code: 'cost-log-malformed-width', line: idx + 1, content: line });
    }
  });
  return warnings;
}

function lintCostLog({ root = process.cwd(), file = 'docs/AI_COST_LOG.md' } = {}) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  return lintCostLogContent(content);
}

/** Count rows needing attention: fallback / unmeasured cost source, or a model with no shipped rate. */
function summarizeCostLog(content, config) {
  const known = new Set(Object.keys(loadRates(config).models));
  const summary = { fallback: 0, unmeasured: 0, unknownModel: 0 };
  for (const r of deduplicateSessions(parseCostLog(content))) {
    if (r.costSource === 'fallback') summary.fallback++;
    if (r.costSource === 'unmeasured') summary.unmeasured++;
    if (r.model !== 'unknown (legacy)' && !known.has(r.model)) summary.unknownModel++;
  }
  return summary;
}

function readConfig(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'plan-visualizer.config.json'), 'utf8'));
  } catch {
    return undefined; // missing or invalid config: shipped defaults only
  }
}

function summarizeCostLogFile({ root = process.cwd(), file = 'docs/AI_COST_LOG.md', config } = {}) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) return { fallback: 0, unmeasured: 0, unknownModel: 0 };
  return summarizeCostLog(fs.readFileSync(filePath, 'utf8'), config || readConfig(root));
}

module.exports = { lintCostLog, lintCostLogContent, summarizeCostLog, summarizeCostLogFile };
