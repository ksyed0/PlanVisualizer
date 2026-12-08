'use strict';

/**
 * reported-cost.js - sidecar for harness-reported session cost (ENH-0007 / US-0281, AC-1119).
 *
 * Some harnesses (e.g. Pi) report their own cost per session
 * (`UsageRecord.reportedCostUsd`); the ledger has no column for it. `cost:ingest`
 * writes it to `docs/.cost-reported.json` (override `costs.reportedPath`), a flat map
 * `"<sessionId>|<model>" -> { reportedCostUsd, harness, updatedAt }` with sorted keys.
 * The dashboard reads it to badge drift against the computed ledger cost. The reported
 * figure never overrides the computed one.
 */

const fs = require('fs');
const path = require('path');
const { safeSessionId } = require('./ledger-writer');

const DEFAULT_REPORTED_PATH = 'docs/.cost-reported.json';

const reportedKey = (sessionId, model) => `${sessionId}|${model}`;

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const validAmount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const round6 = (n) => Math.round(n * 1e6) / 1e6;

/**
 * Sum `reportedCostUsd` per (ledger-safe session id, model) over UsageRecords.
 * Records without a string model or without a finite reported value >= 0 are skipped.
 * @returns {Map<string,{reportedCostUsd:number,harness:string}>}
 */
function collectReported(records) {
  const out = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    if (!isPlain(r) || !validAmount(r.reportedCostUsd) || typeof r.model !== 'string' || !r.model) continue;
    const key = reportedKey(safeSessionId(r.sessionId), r.model);
    const cur = out.get(key);
    if (cur) cur.reportedCostUsd = round6(cur.reportedCostUsd + r.reportedCostUsd);
    else out.set(key, { reportedCostUsd: round6(r.reportedCostUsd), harness: String(r.harness || 'unknown') });
  }
  return out;
}

/** Valid entries of a parsed sidecar object (invalid ones are dropped). */
function sanitize(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) {
    const e = obj[key];
    if (isPlain(e) && validAmount(e.reportedCostUsd)) out[key] = e;
  }
  return out;
}

/**
 * Merge-update the sidecar: a key is rewritten only when its value or harness changed
 * (so unchanged re-runs leave the file byte-identical). Throws on a corrupt existing
 * file rather than overwriting it.
 * @returns {{written:boolean, changed:number}}
 */
function updateSidecar(file, collected, now = new Date()) {
  if (!collected || collected.size === 0) return { written: false, changed: 0 };
  let existing = {};
  if (fs.existsSync(file)) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isPlain(parsed)) throw new Error(`${file} is not a JSON object`);
    existing = sanitize(parsed);
  }
  const merged = { ...existing };
  let changed = 0;
  for (const [key, v] of collected) {
    const cur = existing[key];
    if (cur && cur.reportedCostUsd === v.reportedCostUsd && cur.harness === v.harness) continue;
    merged[key] = { reportedCostUsd: v.reportedCostUsd, harness: v.harness, updatedAt: new Date(now).toISOString() };
    changed += 1;
  }
  if (changed === 0) return { written: false, changed: 0 };
  const sorted = {};
  for (const k of Object.keys(merged).sort()) sorted[k] = merged[k];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
  return { written: true, changed };
}

/**
 * Load the sidecar for the dashboard. Missing file: `{}` silently. Unreadable, corrupt
 * or wrong-shaped: `{}` plus one warning. Never throws.
 */
function loadReported(file, warn = (m) => console.warn(m)) {
  if (!file || !fs.existsSync(file)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isPlain(parsed)) throw new Error('not a JSON object');
    return sanitize(parsed);
  } catch (err) {
    warn(`[cost] ignoring reported-cost sidecar ${file}: ${err.message}`);
    return {};
  }
}

module.exports = { DEFAULT_REPORTED_PATH, reportedKey, collectReported, updateSidecar, loadReported };
