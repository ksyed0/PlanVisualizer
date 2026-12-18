// tests/e2e/image-setup.spec.js
//
// Suite: US-0299 — install.sh / update.sh / setup-image-gen.js wire agent image
// generation into an installed project. No network or downloads: the setup run
// picks a custom OpenAI-compatible endpoint and no cloud fallback.
//
// Same non-interactive stdin trick as install.spec.js / rate-scripts.spec.js.

'use strict';
const fs = require('fs');
const path = require('path');
const { createTempProject, runScript } = require('./helpers');

const INSTALL_OPTS = { timeout: 120000, input: 'n\nn\nn\nn\nn\n' };
const SKILL_REL = path.join('.claude', 'skills', 'pv-image-generation', 'SKILL.md');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
// The custom-endpoint option is 2 on Apple Silicon (Osaurus is 1), else 1.
const CUSTOM = process.platform === 'darwin' && process.arch === 'arm64' ? '2' : '1';

describe('Suite: agent image generation setup (US-0299)', () => {
  let proj;
  let installOut;
  beforeAll(() => {
    proj = createTempProject();
    installOut = runScript('scripts/install.sh', [proj.dir], undefined, INSTALL_OPTS);
  }, 180000);
  afterAll(() => proj.cleanup());

  it('install.sh skips image setup when stdin is not a terminal, and adds image:setup', () => {
    expect(installOut).toMatch(/Non-interactive run — skipping image generation setup/);
    expect(readJson(path.join(proj.dir, 'package.json')).scripts['image:setup']).toBe('node tools/setup-image-gen.js');
    expect(fs.existsSync(path.join(proj.dir, 'tools', 'templates', 'image-generation-skill.md'))).toBe(true);
    expect(fs.existsSync(path.join(proj.dir, '.mcp.json'))).toBe(false);
  });

  it('setup-image-gen.js with piped answers writes config, .mcp.json, permission and skill', () => {
    const answers = [CUSTOM, 'http://127.0.0.1:9999', 'my-image-model', '', '', '4', ''].join('\n') + '\n';
    runScript('node tools/setup-image-gen.js', [proj.dir], proj.dir, { input: answers });
    const cfg = readJson(path.join(proj.dir, 'plan-visualizer.config.json')).imageGeneration;
    expect(cfg.local).toEqual({
      provider: 'openai-compatible',
      url: 'http://127.0.0.1:9999',
      fastModel: 'my-image-model',
      bestModel: 'my-image-model',
    });
    expect(cfg.fallback.provider).toBe('none');
    const mcp = readJson(path.join(proj.dir, '.mcp.json'));
    const entry = mcp.mcpServers['plan-visualizer-image'];
    expect(entry.command).toBe('node');
    expect(entry.args[0]).toBe('-e');
    expect(entry.env).toBeUndefined();
    const allow = readJson(path.join(proj.dir, '.claude', 'settings.json')).permissions.allow;
    expect(allow).toContain('mcp__plan-visualizer-image__generate_image');
    const skill = fs.readFileSync(path.join(proj.dir, SKILL_REL), 'utf8');
    expect(skill).toContain('the OpenAI-compatible endpoint at http://127.0.0.1:9999');
    expect(skill).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it('the installed MCP server lists generate_image from the saved config', () => {
    const out = runScript('node tools/image-mcp-server.js', [], proj.dir, {
      input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n',
    });
    const reply = JSON.parse(out.trim().split('\n')[0]);
    expect(reply.result.tools[0].name).toBe('generate_image');
    expect(reply.result.tools[0].description).toContain('my-image-model');
  });

  it('update.sh refreshes the skill for a configured project', () => {
    fs.rmSync(path.join(proj.dir, SKILL_REL));
    runScript('scripts/update.sh', [proj.dir], undefined, { timeout: 120000, input: 'n\nn\nn\n' });
    expect(fs.existsSync(path.join(proj.dir, SKILL_REL))).toBe(true);
  });

  it('install.sh re-run on a configured project refreshes instead of prompting', () => {
    const out = runScript('scripts/install.sh', [proj.dir], undefined, INSTALL_OPTS);
    expect(out).toMatch(/Image generation already configured — refreshing/);
  });
});
