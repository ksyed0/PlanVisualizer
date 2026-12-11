'use strict';

/**
 * rates-proposal.js — validation of a rate-refresh proposal (ENH-0016 / US-0296, TASK-0111).
 *
 * Pure: nothing reads the clock (`ctx.today` is supplied by the caller), the file system or the
 * network. The proposal is untrusted data (it is derived from fetched web pages), so every field
 * is checked and the result is rebuilt from plain literals; unknown keys are ignored, never copied.
 * Any hard error rejects the WHOLE proposal. Hostile or malformed input never throws.
 *
 * NormalizedPatch (one per accepted model, built field by field):
 *   {
 *     id: string,                       // matches ID_RE, never a prototype key
 *     provider: 'anthropic'|'openai'|'google',
 *     rates: { input, output, cacheRead, cacheWrite5m, cacheWrite1h },   // USD per MTok
 *     longContext?: { overTokens, input?, output?, cacheRead?, cacheWrite5m?, cacheWrite1h?, _note? },
 *     effectiveDate?: 'YYYY-MM-DD',
 *     tokenizer?: string,               // member of ctx.tokenizers
 *     new?: true,                       // id absent from ctx.table
 *     sources: [{ url, snippet }],      // https, allow-listed host + path, non-empty snippet
 *   }
 * Success result: { ok: true, fetchedAt, models: NormalizedPatch[], needs: string[] } where
 * `needs` holds 'backdate' and 'large-change:<id>'; the CLI enforces them with its confirm flags
 * (a proposal can request a confirmation but never grant it). Failure: { ok: false, errors }.
 */

const { URL } = require('url');
const { isIsoDate, isPlainObject } = require('./pricing');
const { DEFAULT_TOKENIZER_FACTORS } = require('./compute-costs');
const DEFAULT_RATES = require('./default-rates.json');

const RATE_KEYS = ['input', 'output', 'cacheRead', 'cacheWrite5m', 'cacheWrite1h'];
const ID_RE = /^(claude|gpt|gemini)-[a-z0-9.-]+$/;
const MAX_ID_LEN = 64;
const MAX_MODELS = 200;
const MAX_SOURCES = 10;
const MAX_SNIPPET = 1000;
const MAX_NOTE = 500;
const MAX_RATE = 1000; // real rates span ~0.01-180 USD/MTok; this only stops absurd values
const LARGE_CHANGE_FACTOR = 5; // change beyond 5x in either direction needs confirmation
const PROVIDER_BY_PREFIX = { claude: 'anthropic', gpt: 'openai', gemini: 'google' };
const EPS = 1e-9;

/**
 * Official pricing pages. A source matches when the parsed https host is equal and the path is the
 * prefix itself or lies beneath it (never a string-prefix match on the URL).
 */
const ALLOWED_SOURCES = Object.freeze([
  { host: 'platform.claude.com', pathPrefix: '/docs/en/about-claude/pricing', provider: 'anthropic' },
  { host: 'docs.anthropic.com', pathPrefix: '/en/docs/about-claude/pricing', provider: 'anthropic' },
  { host: 'www.anthropic.com', pathPrefix: '/pricing', provider: 'anthropic' },
  { host: 'platform.openai.com', pathPrefix: '/docs/pricing', provider: 'openai' },
  { host: 'openai.com', pathPrefix: '/api/pricing', provider: 'openai' },
  { host: 'ai.google.dev', pathPrefix: '/gemini-api/docs/pricing', provider: 'google' },
  { host: 'cloud.google.com', pathPrefix: '/vertex-ai/generative-ai/pricing', provider: 'google' },
]);

/**
 * Output/input price ratio range, derived from the shipped table (tools/lib/default-rates.json):
 * the observed ratios run from 5 (most models, e.g. claude-sonnet-4-6 3/15) to 8.333
 * (gemini-3.5-flash-lite 0.3/2.5); widened by 25% each way that gives min 3.75 and max 10.4167. A per-1K
 * look-alike keeps the ratio, so it is caught by the 5x change rule, not by this range.
 */
const OUTPUT_INPUT_RATIO_RANGE = (() => {
  let lo = Infinity;
  let hi = 0;
  for (const v of Object.values(DEFAULT_RATES.models)) {
    for (const e of [].concat(v)) {
      if (isPlainObject(e) && e.input > 0 && e.output > 0) {
        lo = Math.min(lo, e.output / e.input);
        hi = Math.max(hi, e.output / e.input);
      }
    }
  }
  return Object.freeze({ min: lo * 0.75, max: hi * 1.25 });
})();

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isRateNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_RATE;

/** Allowed tokenizer names: DEFAULT_TOKENIZER_FACTORS keys plus tokenizer values used in `table`. */
function deriveTokenizers(table) {
  const out = new Set(Object.keys(DEFAULT_TOKENIZER_FACTORS));
  if (!isPlainObject(table)) return out;
  for (const v of Object.values(table)) {
    for (const e of [].concat(v)) {
      if (isPlainObject(e) && typeof e.tokenizer === 'string') out.add(e.tokenizer);
    }
  }
  return out;
}

/** The entry valid on `today`, else the latest-starting one; null when there is none. */
function currentEntry(value, today) {
  const entries = [].concat(value).filter(isPlainObject);
  if (entries.length === 0) return null;
  const live = entries.find((e) => (!e.validFrom || e.validFrom <= today) && (!e.validUntil || e.validUntil >= today));
  if (live) return live;
  return [...entries].sort((a, b) => String(a.validFrom || '').localeCompare(String(b.validFrom || ''))).pop();
}

function sourceAllowed(rawUrl, provider, allowed) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) return false;
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  return allowed.some(
    (a) =>
      isPlainObject(a) &&
      a.host === u.hostname &&
      (u.pathname === a.pathPrefix || u.pathname.startsWith(`${a.pathPrefix}/`)) &&
      (a.provider === undefined || a.provider === provider),
  );
}

/** Cache-write price rules shared by rates and longContext (`r` may omit keys in longContext). */
function checkCacheWrites(r, provider, label, errs) {
  if (provider === 'anthropic') {
    if (r.input === undefined) return;
    const bands = [
      ['cacheWrite5m', 1.25],
      ['cacheWrite1h', 2],
    ];
    for (const [k, mult] of bands) {
      if (r[k] === undefined) continue;
      if (r[k] < r.input * mult * 0.9 - EPS || r[k] > r.input * mult * 1.1 + EPS) {
        errs.push(`${label}.${k} must be about ${mult}x input (+/-10%) for anthropic`);
      }
    }
  } else {
    for (const k of ['cacheWrite5m', 'cacheWrite1h']) {
      if (r[k] !== undefined && r[k] !== 0) errs.push(`${label}.${k} must be 0 for ${provider}`);
    }
  }
}

function readRates(src, keys, required, label, errs) {
  const out = {};
  if (!isPlainObject(src)) {
    errs.push(`${label} must be an object`);
    return out;
  }
  for (const k of keys) {
    if (!has(src, k) || src[k] === undefined) {
      if (required) errs.push(`${label}.${k} is required`);
      continue;
    }
    if (!isRateNumber(src[k])) errs.push(`${label}.${k} must be a finite number between 0 and ${MAX_RATE}`);
    else out[k] = src[k];
  }
  return out;
}

function validateLongContext(lc, provider, label, errs) {
  if (!isPlainObject(lc)) {
    errs.push(`${label} must be an object`);
    return undefined;
  }
  const out = {};
  if (typeof lc.overTokens !== 'number' || !Number.isFinite(lc.overTokens) || lc.overTokens <= 0) {
    errs.push(`${label}.overTokens must be a positive finite number`);
  } else {
    out.overTokens = lc.overTokens;
  }
  Object.assign(out, readRates(lc, RATE_KEYS, false, label, errs));
  checkCacheWrites(out, provider, label, errs);
  if (typeof lc._note === 'string') out._note = lc._note.slice(0, MAX_NOTE);
  return out;
}

function changedBeyondFactor(prev, next) {
  if (prev === next) return false;
  if (!(prev > 0)) return next > 0;
  const f = next / prev;
  return f > LARGE_CHANGE_FACTOR + EPS || f < 1 / LARGE_CHANGE_FACTOR - EPS;
}

function validateModel(raw, i, c, fetchedAt, needs, errs) {
  const label = `models[${i}]`;
  if (!isPlainObject(raw)) {
    errs.push(`${label} must be an object`);
    return null;
  }
  const before = errs.length;
  const idOk = typeof raw.id === 'string' && raw.id.length <= MAX_ID_LEN && ID_RE.test(raw.id);
  if (!idOk) errs.push(`${label}.id is invalid (must match ${ID_RE})`);
  const id = idOk ? raw.id : null;
  const expected = id ? PROVIDER_BY_PREFIX[id.split('-')[0]] : null;
  if (typeof raw.provider !== 'string' || (expected && raw.provider !== expected)) {
    errs.push(`${label}.provider must be ${expected || 'anthropic, openai or google'} for this id`);
  }
  const provider = expected && raw.provider === expected ? expected : null;

  const existing = id && has(c.table, id) ? c.table[id] : undefined;
  const cur = existing !== undefined ? currentEntry(existing, c.today) : null;
  if (id) {
    if (existing !== undefined && raw.new !== undefined) {
      errs.push(`${label}.new is set but ${id} already exists in the rate table`);
    } else if (existing === undefined && raw.new !== true) {
      errs.push(`${label}: unknown model id; set new: true to add it`);
    }
    if (cur && provider && cur.provider !== provider) errs.push(`${label}.provider differs from the existing entry`);
    if (existing !== undefined) {
      for (const e of [].concat(existing)) {
        if (isPlainObject(e) && isIsoDate(e.verifiedAt) && e.verifiedAt > fetchedAt) {
          errs.push(`${label}: fetchedAt is older than an existing verifiedAt`);
          break;
        }
      }
    }
  }

  const rates = readRates(raw.rates, RATE_KEYS, true, `${label}.rates`, errs);
  if (RATE_KEYS.every((k) => rates[k] !== undefined)) {
    if (rates.input <= 0 || rates.output <= 0) {
      errs.push(`${label}.rates input and output must be greater than 0`);
    } else {
      const ratio = rates.output / rates.input;
      if (ratio < OUTPUT_INPUT_RATIO_RANGE.min - EPS || ratio > OUTPUT_INPUT_RATIO_RANGE.max + EPS) {
        errs.push(
          `${label}.rates output/input ratio ${ratio.toFixed(2)} is outside ` +
            `${OUTPUT_INPUT_RATIO_RANGE.min.toFixed(2)}-${OUTPUT_INPUT_RATIO_RANGE.max.toFixed(2)} (per-1K values?)`,
        );
      }
    }
    if (provider) checkCacheWrites(rates, provider, `${label}.rates`, errs);
  }

  const out = { id, provider, rates };
  if (raw.longContext !== undefined) {
    out.longContext = validateLongContext(raw.longContext, provider, `${label}.longContext`, errs);
  }
  if (raw.effectiveDate !== undefined) {
    if (!isIsoDate(raw.effectiveDate)) errs.push(`${label}.effectiveDate must be a real YYYY-MM-DD date`);
    else {
      out.effectiveDate = raw.effectiveDate;
      if (raw.effectiveDate < fetchedAt && !needs.includes('backdate')) needs.push('backdate');
    }
  }
  if (raw.tokenizer !== undefined) {
    if (typeof raw.tokenizer !== 'string' || !c.tokenizers.has(raw.tokenizer)) {
      errs.push(`${label}.tokenizer is not in the allowed tokenizer list`);
    } else out.tokenizer = raw.tokenizer;
  }
  if (existing === undefined && raw.new === true) out.new = true;

  out.sources = [];
  if (!Array.isArray(raw.sources) || raw.sources.length === 0 || raw.sources.length > MAX_SOURCES) {
    errs.push(`${label}.sources must be a list of 1-${MAX_SOURCES} sources`);
  } else {
    raw.sources.forEach((s, j) => {
      const sl = `${label}.sources[${j}]`;
      if (!isPlainObject(s)) return errs.push(`${sl} must be an object`);
      if (!sourceAllowed(s.url, provider, c.allowedHosts))
        errs.push(`${sl}.url is not an allowed official https source`);
      if (typeof s.snippet !== 'string' || s.snippet.trim() === '' || s.snippet.length > MAX_SNIPPET) {
        errs.push(`${sl}.snippet must be a non-empty quoted snippet (max ${MAX_SNIPPET} chars)`);
      }
      if (typeof s.url === 'string' && typeof s.snippet === 'string') {
        out.sources.push({ url: s.url, snippet: s.snippet });
      }
    });
  }

  if (cur && id && errs.length === before && RATE_KEYS.some((k) => changedBeyondFactor(cur[k], rates[k]))) {
    needs.push(`large-change:${id}`);
  }
  return errs.length === before ? out : null;
}

/**
 * @param {unknown} proposal
 * @param {{ table: object, today: string, allowedHosts?: object[], tokenizers?: Set<string> }} ctx
 */
function validateProposal(proposal, ctx) {
  const errs = [];
  const needs = [];
  try {
    const c = isPlainObject(ctx) ? ctx : {};
    if (!isIsoDate(c.today)) errs.push('ctx.today must be a YYYY-MM-DD date');
    const table = isPlainObject(c.table) ? c.table : {};
    const cc = {
      table,
      today: c.today,
      allowedHosts: Array.isArray(c.allowedHosts) ? c.allowedHosts : ALLOWED_SOURCES,
      tokenizers: c.tokenizers instanceof Set ? c.tokenizers : deriveTokenizers(table),
    };
    if (!isPlainObject(proposal)) return { ok: false, errors: [...errs, 'proposal must be an object'] };
    const fetchedAt = proposal.fetchedAt;
    if (!isIsoDate(fetchedAt)) errs.push('fetchedAt must be a real YYYY-MM-DD date');
    else if (isIsoDate(cc.today) && fetchedAt > cc.today) errs.push('fetchedAt is in the future');
    const list = proposal.models;
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_MODELS) {
      errs.push(`models must be a list of 1-${MAX_MODELS} entries`);
    }
    if (errs.length > 0 || !Array.isArray(list)) return { ok: false, errors: errs };

    const seen = new Set();
    const models = [];
    list.forEach((raw, i) => {
      const m = validateModel(raw, i, cc, fetchedAt, needs, errs);
      if (isPlainObject(raw) && typeof raw.id === 'string') {
        if (seen.has(raw.id)) errs.push(`models[${i}]: duplicate id`);
        seen.add(raw.id);
      }
      if (m) models.push(m);
    });
    if (errs.length > 0) return { ok: false, errors: errs };
    return { ok: true, fetchedAt, models, needs };
  } catch (err) {
    return { ok: false, errors: [...errs, `proposal could not be read (${err && err.name ? err.name : 'error'})`] };
  }
}

module.exports = { validateProposal, deriveTokenizers, ALLOWED_SOURCES, OUTPUT_INPUT_RATIO_RANGE };
