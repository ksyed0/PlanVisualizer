'use strict';

/**
 * gemini-cli.js - thin wrapper over the OTLP-file adapter using the
 * `gemini-cli` mapping profile (ENH-0007 / US-0286). Gemini has no native
 * adapter, so this is its only source. Thinking tokens are added to output
 * (profile token type `thought` / `thinking`).
 */

const { forHarness } = require('./otlp-file');

module.exports = forHarness('gemini-cli');
