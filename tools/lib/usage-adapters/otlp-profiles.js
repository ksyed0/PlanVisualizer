'use strict';

/**
 * otlp-profiles.js - per-harness mapping profiles for the OTLP-file adapter
 * (ENH-0007 / US-0286).
 *
 * UNVERIFIED: the spec names only three metric names (Claude Code
 * `claude_code.token.usage` with `type` input/output/cacheRead/cacheCreation;
 * Grok `grok_code.token.usage`; Gemini `gen_ai.client.token.usage`). EVERY other
 * attribute name below (session id, model, cwd, branch, token-type labels for
 * Codex / Grok / Gemini / Factory) and the Codex and Factory metric names are
 * ASSUMPTIONS to be checked against real exports (see the spec's pending
 * verification list).
 *
 * A profile:
 *   metrics:        accepted metric names (data points of other metrics are ignored)
 *   tokenTypeAttr:  attribute holding the token type
 *   tokenTypes:     label value -> bucket: input | output | cacheRead | cacheWrite5m | thinking
 *                   (`thinking` is ADDED to output; labels not listed are ignored,
 *                   e.g. a "total" label, so nothing is double counted)
 *   sessionAttrs:   attributes holding the native session id (first present wins)
 *   modelAttrs:     attributes holding the model id
 *   inputIncludesCache: true when the reported input already contains cached tokens
 *                   (cached tokens are then subtracted from input, never below 0)
 *   namespaceSession: session ids are `<harness>:<id>`; claude-code stays
 *                   un-namespaced so the Stop hook, ingest and legacy rows share a key
 *   provider:       fixed provider, else derived from the model id
 *
 * cwd / branch attribute names are shared (OTLP has no standard for them; they
 * are normally set through OTEL_RESOURCE_ATTRIBUTES) and may sit on the
 * resource or the data point (the data point wins).
 */

const CWD_ATTRS = ['cwd', 'working_directory', 'process.working_directory', 'process.cwd', 'pv.cwd'];
const BRANCH_ATTRS = ['git.branch', 'git_branch', 'vcs.ref.head.name', 'vcs.repository.ref.name', 'branch'];

const PROFILES = {
  'claude-code': {
    metrics: ['claude_code.token.usage'],
    tokenTypeAttr: 'type',
    tokenTypes: { input: 'input', output: 'output', cacheRead: 'cacheRead', cacheCreation: 'cacheWrite5m' },
    sessionAttrs: ['session.id'],
    modelAttrs: ['model'],
    inputIncludesCache: false,
    namespaceSession: false,
    provider: 'anthropic',
  },
  codex: {
    metrics: ['codex.token.usage'], // assumed name
    tokenTypeAttr: 'type',
    // reasoning is believed to be inside output (as in the rollout adapter), so it is not listed.
    tokenTypes: { input: 'input', output: 'output', cached_input: 'cacheRead' },
    sessionAttrs: ['conversation.id', 'session.id'],
    modelAttrs: ['model'],
    inputIncludesCache: true,
    namespaceSession: true,
    provider: 'openai',
  },
  'grok-build': {
    metrics: ['grok_code.token.usage'],
    tokenTypeAttr: 'type',
    tokenTypes: { input: 'input', output: 'output', cacheRead: 'cacheRead', reasoning: 'thinking' },
    sessionAttrs: ['session.id'],
    modelAttrs: ['model'],
    inputIncludesCache: true, // matches the native grok adapter's assumption (input - cached),
    namespaceSession: true,
    provider: 'xai',
  },
  'gemini-cli': {
    metrics: ['gen_ai.client.token.usage'],
    tokenTypeAttr: 'gen_ai.token.type',
    // Gemini reports thinking separately from output but bills it as output: ADD it.
    tokenTypes: {
      input: 'input',
      output: 'output',
      cache: 'cacheRead',
      cached: 'cacheRead',
      cacheRead: 'cacheRead',
      thought: 'thinking',
      thinking: 'thinking',
    },
    sessionAttrs: ['session.id', 'gen_ai.conversation.id'],
    modelAttrs: ['gen_ai.request.model', 'gen_ai.response.model', 'model'],
    inputIncludesCache: true, // spec: Gemini cached tokens are subtracted from input,
    namespaceSession: true,
    provider: 'google',
  },
  factory: {
    metrics: ['factory.token.usage'], // assumed name
    tokenTypeAttr: 'type',
    tokenTypes: { input: 'input', output: 'output', cacheRead: 'cacheRead', cacheCreation: 'cacheWrite5m' },
    sessionAttrs: ['session.id'],
    modelAttrs: ['model'],
    inputIncludesCache: false,
    namespaceSession: true,
    provider: null, // derived from the model id
  },
};

module.exports = { PROFILES, CWD_ATTRS, BRANCH_ATTRS };
