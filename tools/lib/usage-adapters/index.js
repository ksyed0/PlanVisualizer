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
const antigravity = require('./stubs/antigravity');
const warp = require('./stubs/warp');

// Extension point: add new adapters here (one entry per harness).
const ADAPTERS = [claudeCode, pi, codex, opencode, grokBuild, factory, antigravity, warp];

const MODES = ['native', 'otlp', 'off'];
const DEFAULT_MODES = { 'claude-code': 'native' };

/**
 * Resolve the enabled adapters. A harness is `native` (file/transcript
 * adapter), `otlp` (handled by the OTLP receiver, not an adapter here) or
 * `off`. Unknown or invalid modes are `off`. Harnesses absent from the map use
 * the default (claude-code native, others off). Because each harness has a
 * single mode, never more than one source is returned for it.
 * @returns {object[]} adapters to read natively
 */
function enabledAdapters(config) {
  const user = (config && config.costs && config.costs.adapters) || {};
  const out = [];
  for (const adapter of ADAPTERS) {
    const configured = Object.prototype.hasOwnProperty.call(user, adapter.name)
      ? user[adapter.name]
      : DEFAULT_MODES[adapter.name];
    const mode = MODES.includes(configured) ? configured : 'off';
    if (mode === 'native') out.push(adapter);
  }
  return out;
}

module.exports = { ADAPTERS, enabledAdapters };
