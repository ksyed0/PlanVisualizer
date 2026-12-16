#!/usr/bin/env node
'use strict';
// US-0299: MCP stdio server exposing generate_image to Claude Code.
// Registered per project in .mcp.json by scripts/install.sh. Reads the
// imageGeneration block of plan-visualizer.config.json in the project root
// (the folder above tools/); IMAGE_* env vars override it. API keys come only
// from the environment. Logic lives in tools/lib/image-gen.js.

const path = require('path');
const { createInterface } = require('readline');
const { resolveConfig, loadImageConfig, handleRpc } = require('./lib/image-gen');

const ROOT = path.resolve(__dirname, '..');
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');

let config;
try {
  config = resolveConfig(loadImageConfig(ROOT), process.env);
} catch (err) {
  process.stderr.write(`[plan-visualizer-image] ${err.message}\n`);
  process.exit(1);
}
const ctx = { config, env: process.env, root: ROOT };

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  handleRpc(msg, ctx).then(
    (reply) => reply && send(reply),
    (err) => send({ jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: err.message } }),
  );
});
