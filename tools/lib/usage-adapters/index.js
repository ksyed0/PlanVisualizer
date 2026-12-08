'use strict';

/**
 * Adapter registry (ENH-0007 / US-0279).
 *
 * To add an adapter: create a module exporting
 * `{ name, verified, detect(cwd), read(opts) }` and append it to ADAPTERS.
 * Exactly one source per harness is enabled, chosen via `config.costs.adapters`.
 */

const claudeCode = require('./claude-code');
const pi = require('./pi');
const codex = require('./codex');
const opencode = require('./opencode');
const grokBuild = require('./grok-build');
const factory = require('./factory');
const geminiCli = require('./gemini-cli');
const otlpFile = require('./otlp-file');
const antigravity = require('./stubs/antigravity');
const warp = require('./stubs/warp');

// Extension point: add new adapters here (one entry per harness).
const ADAPTERS = [claudeCode, pi, codex, opencode, grokBuild, factory, geminiCli, antigravity, warp];

const MODES = ['native', 'otlp', 'off'];
const DEFAULT_MODES = { 'claude-code': 'native' };

/**
 * Resolve the enabled adapters. Each harness has ONE source:
 *  - `native`: its file/transcript adapter (gemini-cli has none: warned, off);
 *  - `otlp`: the OTLP-file adapter with that harness's mapping profile
 *    (claude-code, codex, grok-build, gemini-cli, factory; any other harness is
 *    warned and off);
 *  - `off`.
 * A value naming BOTH native and otlp (an array like `['native','otlp']`, or a
 * string such as `"native+otlp"` / `"native,otlp"`) is rejected: nothing is
 * enabled for that harness and a warning is returned, so a session can never be
 * read twice under different ids. Other unknown or invalid modes are `off`.
 * Harnesses absent from the map use the default (claude-code native, others off).
 * @returns {{adapters: object[], warnings: string[]}}
 */
function resolveAdapters(config) {
  const adapters = [];
  const warnings = [];
  for (const adapter of ADAPTERS) {
    const name = adapter.name;
    const { mode, warning } = modeFor(config, name);
    if (warning) warnings.push(warning);
    if (mode === 'native') {
      if (adapter.source === 'otlp') warnings.push(`${name}: has no native adapter (OTLP only); set it to "otlp"`);
      else adapters.push(adapter);
    } else if (mode === 'otlp') {
      if (adapter.source === 'otlp') adapters.push(adapter);
      else if (otlpFile.PROFILES[name]) adapters.push(otlpFile.forHarness(name));
      else warnings.push(`${name}: has no OTLP mapping profile; nothing enabled`);
    }
  }
  return { adapters, warnings };
}

/**
 * The single normalisation of `costs.adapters[name]` (shared by resolveAdapters and
 * the Claude Code Stop hook). A multi-valued or unknown value is `off`.
 * @returns {{mode: 'native'|'otlp'|'off', warning?: string}}
 */
function modeFor(config, name) {
  const user = (config && config.costs && config.costs.adapters) || {};
  const configured = Object.prototype.hasOwnProperty.call(user, name) ? user[name] : DEFAULT_MODES[name];
  const parts = (
    Array.isArray(configured) ? configured : typeof configured === 'string' ? configured.split(/[\s,+|]+/) : []
  )
    .filter((x) => typeof x === 'string' && x)
    .map((x) => x.trim().toLowerCase());
  if (Array.isArray(configured) || parts.length > 1) {
    return {
      mode: 'off',
      warning:
        parts.includes('native') && parts.includes('otlp')
          ? `${name}: costs.adapters enables both native and otlp; exactly one source per harness is allowed, so none is enabled`
          : `${name}: invalid costs.adapters value ${JSON.stringify(configured)}; treated as off`,
    };
  }
  const norm = typeof configured === 'string' ? configured.trim().toLowerCase() : configured;
  const mode = MODES.includes(norm) ? norm : 'off';
  if (configured !== undefined && configured !== null && mode === 'off' && norm !== 'off') {
    return { mode, warning: `${name}: invalid costs.adapters value ${JSON.stringify(configured)}; treated as off` };
  }
  return { mode };
}

/** @returns {object[]} adapters to read (see resolveAdapters for the rules and warnings) */
function enabledAdapters(config) {
  return resolveAdapters(config).adapters;
}

module.exports = { ADAPTERS, enabledAdapters, resolveAdapters, modeFor };
