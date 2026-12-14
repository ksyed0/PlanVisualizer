#!/usr/bin/env node
'use strict';

/**
 * refresh-rates.js — guarded rate-table refresh (ENH-0016 / US-0296, TASK-0113).
 *
 *   node tools/refresh-rates.js --diff|--apply <proposal.json> --target config|defaults
 *        [--confirm-backdate] [--confirm-large-change <id>]...
 *
 * The agent only writes proposal.json; this CLI validates it (rates-proposal.js), computes the new
 * dated history (rates-apply.js) and writes at most ONE file, atomically (temp file + rename in the
 * same directory). Any failure exits 1 before the write, so the target stays byte-identical.
 *   --target defaults  tools/lib/default-rates.json (this repo, via a PR); header keys are kept.
 *   --target config    plan-visualizer.config.json (resolved like generate-plan loadConfig); only
 *                      costs.modelRates (changed/new models) and costs.ratesVerified are touched.
 * This is the only place the clock is read (`io.today`, default: today's UTC date).
 * Exit codes: 0 success (or --diff), 1 validation/confirmation/read/apply/write failure, 2 usage.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validateProposal, deriveTokenizers } = require('./lib/rates-proposal');
const { applyProposal } = require('./lib/rates-apply');
const { isSafeId } = require('./lib/rates-currency');
const { isIsoDate, isPlainObject } = require('./lib/pricing');
const SHIPPED_RATES = require('./lib/default-rates.json');

const ROOT = path.join(__dirname, '..');
const DEFAULTS_FILE = path.join('tools', 'lib', 'default-rates.json');
const CONFIG_FILE = 'plan-visualizer.config.json';
const MAX_ERRORS = 20;
const MAX_PROPOSAL_BYTES = 1024 * 1024; // 1 MiB
const USAGE = [
  'Usage: refresh-rates (--diff|--apply) <proposal.json> --target config|defaults',
  '                     [--confirm-backdate] [--confirm-large-change <id>]...',
].join('\n');

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clone = (v) => JSON.parse(JSON.stringify(v));
const toJson = (v) => JSON.stringify(v, null, 2) + '\n';
const showId = (id) => (isSafeId(id) ? id : '(unusual id)');
/** Messages may carry repo/proposal text: printable ASCII only, capped. */
const clean = (s) =>
  String(s)
    .replace(/[^\x20-\x7E]/g, '?')
    .slice(0, 300);

function setOwn(obj, key, value) {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

function showValue(v) {
  if (v === undefined) return '(none)';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'string' && /^[A-Za-z0-9._ -]{1,64}$/.test(v)) return v;
  return '(unprintable)';
}

/** Write `content` to `target` (symlinks resolved) through a same-directory temp file and rename. */
function writeFileAtomic(target, content) {
  // Write through a symlink to its real file, so the rename never replaces the link itself.
  let file = target;
  try {
    file = fs.realpathSync(target);
  } catch {
    // does not exist yet: create it at the given path
  }
  const tmp = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`,
  );
  try {
    fs.writeFileSync(tmp, content, { encoding: 'utf8', flag: 'wx' });
    try {
      fs.chmodSync(tmp, fs.statSync(file).mode & 0o777);
    } catch {
      // new file: keep the default mode
    }
    fs.renameSync(tmp, file);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // temp file was never created or is already gone
    }
    throw err;
  }
}

/** @returns {{ mode, proposal, target, backdate, largeIds:Set<string>, help? } | null} null = usage error */
function parseArgs(argv) {
  const a = { mode: null, proposal: null, target: null, backdate: false, largeIds: new Set() };
  const value = (i) => (i < argv.length && !String(argv[i]).startsWith('--') ? argv[i] : null);
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--help' || flag === '-h') return { help: true };
    if (flag === '--diff' || flag === '--apply') {
      const p = value(i + 1);
      if (a.mode || !p) return null;
      a.mode = flag.slice(2);
      a.proposal = p;
      i++;
    } else if (flag === '--target') {
      const t = value(i + 1);
      if (t !== 'config' && t !== 'defaults') return null;
      a.target = t;
      i++;
    } else if (flag === '--confirm-backdate') {
      a.backdate = true;
    } else if (flag === '--confirm-large-change') {
      const id = value(i + 1);
      if (!id) return null;
      a.largeIds.add(id);
      i++;
    } else {
      return null;
    }
  }
  return a.mode && a.target ? a : null;
}

/** Read + parse a JSON file. Returns { ok, value, text, missing } or { ok:false, message }. */
function readJson(io, file, label, { allowMissing = false } = {}) {
  let text;
  try {
    text = io.readFile(file);
  } catch (err) {
    if (allowMissing && err && err.code === 'ENOENT') return { ok: true, value: {}, text: null, missing: true };
    return { ok: false, message: `cannot read the ${label}` };
  }
  try {
    return { ok: true, value: JSON.parse(text), text };
  } catch {
    return { ok: false, message: `the ${label} is not valid JSON` };
  }
}

const absentOrObject = (v) => v === undefined || v === null || isPlainObject(v);

/** Load the target file and the tables validate/apply need. */
function loadTarget(io, target) {
  if (target === 'defaults') {
    const file = path.join(io.root, DEFAULTS_FILE);
    const r = readJson(io, file, 'defaults file (tools/lib/default-rates.json)');
    if (!r.ok) return r;
    if (!isPlainObject(r.value) || !isPlainObject(r.value.models)) {
      return { ok: false, message: 'the defaults file has no models object' };
    }
    const table = r.value.models;
    return { ok: true, file, doc: r.value, validateTable: table, applyTable: table, shipped: undefined };
  }
  const file = path.join(io.root, CONFIG_FILE);
  const r = readJson(io, file, `config file (${CONFIG_FILE})`, { allowMissing: true });
  if (!r.ok) return r;
  const cfg = r.value;
  if (!isPlainObject(cfg)) return { ok: false, message: 'the config file is not a JSON object' };
  const costs = cfg.costs;
  if (!absentOrObject(costs)) return { ok: false, message: 'config costs is not an object' };
  const c = isPlainObject(costs) ? costs : {};
  if (!absentOrObject(c.modelRates)) return { ok: false, message: 'config costs.modelRates is not an object' };
  if (!absentOrObject(c.ratesVerified)) return { ok: false, message: 'config costs.ratesVerified is not an object' };
  // Same override semantics as pricing.loadRates: an object value replaces the whole shipped value.
  const overrides = {};
  for (const [id, v] of Object.entries(isPlainObject(c.modelRates) ? c.modelRates : {})) {
    if (v !== null && typeof v === 'object') setOwn(overrides, id, v);
  }
  const shipped = SHIPPED_RATES.models;
  const merged = {};
  for (const [id, v] of Object.entries(shipped)) setOwn(merged, id, v);
  for (const [id, v] of Object.entries(overrides)) setOwn(merged, id, v);
  const verified = isPlainObject(c.ratesVerified) ? c.ratesVerified : {};
  return {
    ok: true,
    file,
    doc: cfg,
    missing: !!r.missing,
    validateTable: merged,
    applyTable: overrides,
    shipped,
    verified,
  };
}

/** The document to write, or the unchanged one. */
function buildOutput(loaded, target, result, prov) {
  const doc = clone(loaded.doc);
  if (target === 'defaults') {
    doc.models = result.table;
    // Provenance (M6): which official pages each verified model was checked against, and when.
    // Top-level only: pricing.js reads `models`, and per-model entries stay free of metadata.
    const sources = isPlainObject(doc._sources) ? doc._sources : {};
    for (const m of prov.models) {
      const urls = [...new Set(m.sources.map((s) => s.url))];
      setOwn(sources, m.id, { fetchedAt: prov.fetchedAt, urls });
    }
    doc._sources = sources;
    return doc;
  }
  const changedIds = Object.keys(result.table);
  const verifiedIds = Object.keys(result.verified);
  if (changedIds.length === 0 && verifiedIds.length === 0) return doc;
  if (!isPlainObject(doc.costs)) doc.costs = {};
  if (changedIds.length > 0) {
    if (!isPlainObject(doc.costs.modelRates)) doc.costs.modelRates = {};
    for (const id of changedIds) setOwn(doc.costs.modelRates, id, result.table[id]);
  }
  if (verifiedIds.length > 0) {
    if (!isPlainObject(doc.costs.ratesVerified)) doc.costs.ratesVerified = {};
    for (const id of verifiedIds) setOwn(doc.costs.ratesVerified, id, result.verified[id]);
  }
  return doc;
}

/** Diff lines plus the prominent WARNING lines (block removal, future-dated, needs). */
function formatReport(diff, needs, fetchedAt, args) {
  const lines = [];
  const warnings = [];
  for (const d of diff) {
    const id = showId(d.id);
    let head = `  ${id}: ${d.kind}`;
    if (d.validFrom) head += ` from ${showValue(d.validFrom)}`;
    if (d.reason) head += ` (${clean(d.reason)})`;
    lines.push(head);
    for (const ch of d.changes || []) {
      lines.push(`      ${showValue(ch.field)}: ${showValue(ch.from)} -> ${showValue(ch.to)}`);
      if (ch.to === 'removed') {
        warnings.push(
          ch.field === 'longContext'
            ? `WARNING: ${id}: longContext block will be removed (the proposal has none)`
            : `WARNING: ${id}: ${showValue(ch.field)} will be removed`,
        );
      }
    }
    if (d.kind === 'future-edited' || (d.validFrom && d.validFrom > fetchedAt)) {
      warnings.push(`WARNING: ${id}: future-dated price from ${showValue(d.validFrom)}`);
    }
  }
  const unmet = [];
  for (const n of needs) {
    if (n === 'backdate') {
      const ok = args.backdate;
      warnings.push(
        `WARNING: proposal is back-dated (effectiveDate before fetchedAt); needs --confirm-backdate${ok ? ' (confirmed)' : ''}`,
      );
      if (!ok) unmet.push('--confirm-backdate');
    } else if (n.startsWith('large-change:')) {
      const id = n.slice('large-change:'.length);
      const ok = args.largeIds.has(id);
      warnings.push(
        `WARNING: ${showId(id)}: change larger than 5x; needs --confirm-large-change ${showId(id)}${ok ? ' (confirmed)' : ''}`,
      );
      if (!ok) unmet.push(`--confirm-large-change ${showId(id)}`);
    }
  }
  return { lines, warnings, unmet };
}

/**
 * @param {string[]} argv
 * @param {{ root?: string, today?: string, readFile?: (p: string) => string,
 *           stat?: (p: string) => fs.Stats, writeFileAtomic?: (p: string, s: string) => void,
 *           log?: Function, error?: Function }} [io]
 * @returns {number} exit code
 */
function main(argv = process.argv.slice(2), io = {}) {
  const log = io.log || console.log;
  const error = io.error || console.error;
  const env = {
    root: io.root || ROOT,
    readFile: io.readFile || ((p) => fs.readFileSync(p, 'utf8')),
    stat: io.stat || ((p) => fs.statSync(p)),
    write: io.writeFileAtomic || writeFileAtomic,
  };
  const today = io.today === undefined ? new Date().toISOString().slice(0, 10) : io.today;

  const args = parseArgs(argv);
  if (args && args.help) {
    log(USAGE);
    return 0;
  }
  if (!args || !isIsoDate(today)) {
    error(USAGE);
    return 2;
  }

  const proposalPath = path.resolve(args.proposal);
  let st;
  try {
    st = env.stat(proposalPath);
  } catch {
    error('refresh-rates: cannot read the proposal file; nothing written');
    return 1;
  }
  if (!st.isFile()) {
    error('refresh-rates: the proposal is not a regular file; nothing written');
    return 1;
  }
  if (st.size > MAX_PROPOSAL_BYTES) {
    error(`refresh-rates: the proposal file is larger than ${MAX_PROPOSAL_BYTES} bytes; nothing written`);
    return 1;
  }
  const prop = readJson(env, proposalPath, 'proposal file');
  if (!prop.ok) {
    error(`refresh-rates: ${prop.message}; nothing written`);
    return 1;
  }
  const loaded = loadTarget(env, args.target);
  if (!loaded.ok) {
    error(`refresh-rates: ${loaded.message}; nothing written`);
    return 1;
  }

  const v = validateProposal(prop.value, {
    table: loaded.validateTable,
    today,
    tokenizers: deriveTokenizers(loaded.validateTable),
  });
  if (!v.ok) {
    error('refresh-rates: proposal rejected; nothing written');
    for (const e of v.errors.slice(0, MAX_ERRORS)) error(`  ${clean(e)}`);
    if (v.errors.length > MAX_ERRORS) error(`  and ${v.errors.length - MAX_ERRORS} more`);
    return 1;
  }
  // Config target: an existing costs.ratesVerified date counts like an entry's verifiedAt.
  const older = v.models.filter((m) => {
    const prev = loaded.verified && has(loaded.verified, m.id) ? loaded.verified[m.id] : null;
    return isIsoDate(prev) && prev > v.fetchedAt;
  });
  if (older.length > 0) {
    for (const m of older) {
      error(`refresh-rates: fetchedAt is older than costs.ratesVerified for ${showId(m.id)}; nothing written`);
    }
    return 1;
  }

  let result;
  try {
    result = applyProposal(loaded.applyTable, v.models, {
      fetchedAt: v.fetchedAt,
      target: args.target,
      shipped: loaded.shipped,
    });
  } catch (err) {
    error(`refresh-rates: ${clean(err && err.message)}; nothing written`);
    return 1;
  }

  const rel = path.relative(env.root, loaded.file) || loaded.file;
  const report = formatReport(result.diff, v.needs, v.fetchedAt, args);
  log(`Rate refresh (target ${args.target}, ${clean(rel)}, fetchedAt ${v.fetchedAt}):`);
  for (const l of report.lines) log(l);
  for (const w of report.warnings) log(w);

  if (args.mode === 'diff') {
    log('Nothing written (--diff).');
    return 0;
  }
  if (report.unmet.length > 0) {
    error(`refresh-rates: confirmation required; rerun with ${report.unmet.join(' ')}. Nothing written.`);
    return 1;
  }

  const next = buildOutput(loaded, args.target, result, { fetchedAt: v.fetchedAt, models: v.models });
  if (!loaded.missing && JSON.stringify(next) === JSON.stringify(loaded.doc)) {
    log(`No changes; ${clean(rel)} left as is.`);
    return 0;
  }
  if (loaded.missing && Object.keys(next).length === 0) {
    log('No changes; no config file created.');
    return 0;
  }
  try {
    env.write(loaded.file, toJson(next));
  } catch (err) {
    error(
      `refresh-rates: could not write ${clean(rel)} (${clean(err && err.code ? err.code : 'error')}); original left intact`,
    );
    return 1;
  }
  log(`Wrote ${clean(rel)}.`);
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, writeFileAtomic, parseArgs };
