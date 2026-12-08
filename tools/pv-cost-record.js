#!/usr/bin/env node
'use strict';

/**
 * cost:record — manually record AI usage for a harness without an adapter
 * (ENH-0007 / US-0279). Prices the entered token totals via tools/lib/pricing.js
 * and appends one row to the cost ledger. Totals are session-level, so no
 * per-request long-context tiering applies and the row's Cost Source is
 * `computed-approx` (or `fallback` for an unknown model).
 */

const path = require('path');
const { execFileSync } = require('child_process');
const { loadConfig } = require('./capture-cost');
const { priceRecords } = require('./lib/pricing');
const { appendRows } = require('./lib/ledger-writer');

const ROOT = path.join(__dirname, '..');

const USAGE = `Usage: npm run cost:record -- --harness <name> --provider <name> --model <id> --in <n> --out <n> --cache-read <n> [options]

Required:
  --harness <name>     e.g. warp, antigravity
  --provider <name>    e.g. anthropic, openai, google
  --model <id>         model id as in tools/lib/default-rates.json
  --in <n>             direct input tokens
  --out <n>            output tokens
  --cache-read <n>     cache-read tokens (0 if none)
Optional:
  --cache-write <n>     5-minute cache-write tokens
  --cache-write-1h <n>  1-hour cache-write tokens
  --session <id>        session id (prefixed with "<harness>:" if missing)
  --branch <name>       git branch (default: current HEAD branch)
  --date <YYYY-MM-DD>   default: today (UTC)
  --tier <name>         service tier (default: standard)
  --log <path>          ledger path (default: configured docs.costLog)
  --no-format           skip prettier on the ledger`;

class UsageError extends Error {
  constructor(message) {
    super(`${message}\n\n${USAGE}`);
    this.name = 'UsageError';
  }
}

const VALUE_FLAGS = new Set([
  '--harness',
  '--provider',
  '--model',
  '--in',
  '--out',
  '--cache-read',
  '--cache-write',
  '--cache-write-1h',
  '--session',
  '--branch',
  '--date',
  '--tier',
  '--log',
]);
// Must round-trip through the ledger parser, which reads the Session ID as `\S+`.
// eslint-disable-next-line no-control-regex
const SESSION_RE = /^[^\s\u0000-\u001f\u007f-\u009f|]+$/;
const TIERS = ['standard', 'fast', 'batch'];
const REQUIRED = ['--harness', '--provider', '--model', '--in', '--out', '--cache-read'];

function defaultBranch() {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function tokenValue(flag, v) {
  if (v === undefined) return 0;
  if (!/^\d+$/.test(v)) throw new UsageError(`${flag} must be a non-negative integer (got "${v}")`);
  return Number(v);
}

function isRealDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Parse argv (without node/script) into a UsageRecord plus `log`/`format` extras.
 * @throws {UsageError}
 */
function parseArgs(argv, { now = new Date(), getBranch = defaultBranch } = {}) {
  const f = {};
  let format = true;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--no-format') {
      format = false;
      continue;
    }
    if (!VALUE_FLAGS.has(flag)) throw new UsageError(`Unknown flag: ${flag}`);
    const v = argv[++i];
    if (v === undefined || v.startsWith('--')) throw new UsageError(`${flag} requires a value`);
    f[flag] = v;
  }
  for (const flag of REQUIRED) if (f[flag] === undefined) throw new UsageError(`Missing required flag ${flag}`);
  for (const [flag, v] of Object.entries(f)) {
    if (v.trim() === '') throw new UsageError(`${flag} must not be empty`);
  }

  const date = f['--date'] ?? now.toISOString().slice(0, 10);
  if (!isRealDate(date)) throw new UsageError(`--date must be a valid YYYY-MM-DD (got "${date}")`);

  const tier = f['--tier'] ?? 'standard';
  if (!TIERS.includes(tier)) throw new UsageError(`--tier must be one of ${TIERS.join('|')} (got "${tier}")`);

  let branch = f['--branch'];
  if (branch === undefined) {
    branch = getBranch();
    if (!branch || branch === 'HEAD') {
      throw new UsageError('Cannot determine git branch (detached HEAD or no git); pass --branch <name>');
    }
  }

  const harness = f['--harness'];
  let sessionId = f['--session'] ?? `manual-${now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`;
  if (!sessionId.startsWith(`${harness}:`)) sessionId = `${harness}:${sessionId}`;
  if (!SESSION_RE.test(sessionId)) {
    throw new UsageError(
      `--session / --harness must not contain whitespace, control characters or "|" (got "${sessionId}")`,
    );
  }

  return {
    harness,
    provider: f['--provider'],
    model: f['--model'],
    sessionId,
    date,
    branch,
    tokens: {
      input: tokenValue('--in', f['--in']),
      cacheWrite5m: tokenValue('--cache-write', f['--cache-write']),
      cacheWrite1h: tokenValue('--cache-write-1h', f['--cache-write-1h']),
      cacheRead: tokenValue('--cache-read', f['--cache-read']),
      output: tokenValue('--out', f['--out']),
    },
    serviceTier: tier,
    reportedCostUsd: null,
    measured: true,
    granularity: 'session',
    log: f['--log'],
    format,
  };
}

/** Price one manual entry and append it to the ledger. Returns the AggregatedRow. */
function record({ args, config = {}, logPath, format = args.format }) {
  const usage = { ...args };
  delete usage.log;
  delete usage.format;
  const [row] = priceRecords([usage], config);
  appendRows(logPath, [row], { format });
  return row;
}

/* istanbul ignore next -- thin process wrapper; behaviour covered via spawnSync tests */
function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
    throw err;
  }
  const config = loadConfig();
  const logPath = args.log ? path.resolve(args.log) : path.join(ROOT, config.docs.costLog);
  const row = record({ args, config, logPath });
  if (row.source === 'fallback') {
    process.stderr.write(
      `WARNING: unknown model "${row.model}" — priced at the default model's rates (Cost Source: fallback)\n`,
    );
  }
  process.stdout.write(
    `Recorded ${row.model} | $${row.costUsd.toFixed(4)} | ${row.source} | ${args.sessionId} -> ${logPath}\n`,
  );
  return 0;
}

module.exports = { parseArgs, record, UsageError, USAGE };

/* istanbul ignore next */
if (require.main === module) process.exitCode = main();
