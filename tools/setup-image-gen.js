#!/usr/bin/env node
'use strict';
// US-0299: set up agent image generation for a project.
//
//   node tools/setup-image-gen.js [TARGET_DIR]            interactive setup
//   node tools/setup-image-gen.js --refresh [TARGET_DIR]  re-render skill + .mcp.json from saved config
//
// Called by scripts/install.sh (interactive) and scripts/update.sh (--refresh).
// Logic lives in tools/lib/image-setup.js.

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { execFileSync, spawnSync } = require('child_process');
const { runSetup, refresh } = require('./lib/image-setup');

const REPO_ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const isRefresh = args.includes('--refresh');
const target = path.resolve(args.find((a) => !a.startsWith('--')) || process.cwd());
const log = (line) => console.log(line);

// Argument arrays only, never a shell string: paths such as $HOME are not parsed by a shell.
function exec(file, args, opts) {
  if (opts && opts.inherit) return { ok: spawnSync(file, args, { stdio: 'inherit' }).status === 0, stdout: '' };
  try {
    return { ok: true, stdout: execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) };
  } catch {
    return { ok: false, stdout: '' };
  }
}

async function main() {
  if (isRefresh) {
    if (!refresh(target, REPO_ROOT, log)) log('[image] No imageGeneration config in this project; nothing to refresh.');
    return;
  }
  // Queue lines instead of rl.question(): piped answers can arrive before the
  // next question is asked, and question() would drop them.
  const rl = readline.createInterface({ input: process.stdin });
  const lines = [];
  const waiting = [];
  let closed = false;
  rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
  rl.on('close', () => {
    closed = true;
    while (waiting.length) waiting.shift()('');
  });
  const ask = (q) => {
    process.stdout.write(q);
    if (lines.length) return Promise.resolve(lines.shift());
    if (closed) return Promise.resolve('');
    return new Promise((resolve) => waiting.push(resolve));
  };
  try {
    await runSetup(
      {
        ask,
        log,
        exec,
        exists: (p) => fs.existsSync(p),
        fetchImpl: globalThis.fetch,
        platform: process.platform,
        arch: process.arch,
        homedir: os.homedir(),
        env: process.env,
      },
      target,
      REPO_ROOT,
    );
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(`[image] Setup failed: ${err.message}`);
  process.exit(1);
});
