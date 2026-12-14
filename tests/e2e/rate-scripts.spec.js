// tests/e2e/rate-scripts.spec.js
//
// Suite: US-0297 — install.sh / update.sh propagate the rate-refresh tooling
// (rates:check, rates:refresh, plan:lint + docs/RATE_REFRESH.md) to installers.
//
// AC-1143: install adds the three scripts only when absent and copies the doc.
// AC-1144: update adds missing scripts, refreshes the doc, and is idempotent.
// AC-1145: the installed scripts actually run (rates:check, rates:refresh --diff).
//
// Same non-interactive stdin trick as install.spec.js / update.spec.js.

'use strict';
const fs = require('fs');
const path = require('path');
const { createTempProject, runScript } = require('./helpers');

const ROOT = path.resolve(__dirname, '../..');
const INSTALL_OPTS = { timeout: 120000, input: 'n\nn\nn\nn\nn\n' };
const SH_OPTS = { timeout: 120000, input: 'n\nn\nn\n' };
const RATE_SCRIPTS = {
  'rates:check': 'node tools/rates-check.js',
  'rates:refresh': 'node tools/refresh-rates.js',
  'plan:lint': 'node tools/plan-lint.js',
};

const readPkg = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
const writePkg = (dir, pkg) => fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
const DOC_REL = path.join('docs', 'RATE_REFRESH.md');

describe('Suite: rate-refresh tooling propagation (US-0297)', () => {
  describe('install.sh on a fresh project', () => {
    let proj;
    beforeAll(() => {
      proj = createTempProject();
      runScript('scripts/install.sh', [proj.dir], undefined, INSTALL_OPTS);
      // The tools transitively require chart.js, so the installed project needs
      // `npm install` first (install.sh's "Next steps" says it is REQUIRED).
      runScript('npm install', [], proj.dir, { timeout: 150000 });
    }, 240000);
    afterAll(() => proj.cleanup());

    it('AC-1143: adds rates:check, rates:refresh and plan:lint pointing at the copied tools', () => {
      const { scripts } = readPkg(proj.dir);
      for (const [name, cmd] of Object.entries(RATE_SCRIPTS)) {
        expect(scripts[name]).toBe(cmd);
        const tool = cmd.split(' ')[1];
        expect(fs.existsSync(path.join(proj.dir, tool))).toBe(true);
      }
    });

    it('AC-1143: copies docs/RATE_REFRESH.md identical to the source', () => {
      const dest = path.join(proj.dir, DOC_REL);
      expect(fs.existsSync(dest)).toBe(true);
      expect(fs.readFileSync(dest, 'utf8')).toBe(fs.readFileSync(path.join(ROOT, DOC_REL), 'utf8'));
    });

    it('AC-1145: npm run rates:check exits 0 in the installed project', () => {
      expect(() => runScript('npm run rates:check', [], proj.dir, { timeout: 60000 })).not.toThrow();
    });

    it('AC-1145: npm run rates:refresh -- --diff <proposal> --target config exits 0', () => {
      const proposal = path.join(proj.dir, 'proposal.json');
      fs.copyFileSync(path.join(ROOT, 'tests', 'fixtures', 'rates', 'proposal-valid.json'), proposal);
      const out = runScript(`npm run rates:refresh -- --diff "${proposal}" --target config`, [], proj.dir, {
        timeout: 60000,
      });
      expect(out).toMatch(/gpt|claude|gemini/);
      expect(fs.existsSync(path.join(proj.dir, 'plan-visualizer.config.json'))).toBe(true);
    });
  });

  describe('install.sh preserves user-defined scripts', () => {
    let proj;
    beforeAll(() => {
      proj = createTempProject();
      writePkg(proj.dir, {
        name: 'user-proj',
        version: '1.0.0',
        scripts: { 'rates:check': 'echo my-own-check', 'plan:lint': 'echo my-lint' },
      });
      runScript('scripts/install.sh', [proj.dir], undefined, INSTALL_OPTS);
    }, 120000);
    afterAll(() => proj.cleanup());

    it('AC-1143: existing rates:check / plan:lint are unchanged; missing rates:refresh is added', () => {
      const { scripts } = readPkg(proj.dir);
      expect(scripts['rates:check']).toBe('echo my-own-check');
      expect(scripts['plan:lint']).toBe('echo my-lint');
      expect(scripts['rates:refresh']).toBe(RATE_SCRIPTS['rates:refresh']);
    });
  });

  describe('update.sh on an install lacking the rate scripts', () => {
    let proj;
    let firstOut;
    let pkgAfterFirst;
    let docAfterFirst;
    const docPath = () => path.join(proj.dir, DOC_REL);

    beforeAll(() => {
      proj = createTempProject();
      runScript('scripts/install.sh', [proj.dir], undefined, INSTALL_OPTS);
      // Simulate an older install: no rate scripts, stale/missing doc
      const pkg = readPkg(proj.dir);
      for (const name of Object.keys(RATE_SCRIPTS)) delete pkg.scripts[name];
      writePkg(proj.dir, pkg);
      fs.writeFileSync(docPath(), 'stale\n');

      firstOut = runScript('scripts/update.sh', [proj.dir], undefined, SH_OPTS);
      pkgAfterFirst = fs.readFileSync(path.join(proj.dir, 'package.json'));
      docAfterFirst = fs.readFileSync(docPath());
    }, 180000);
    afterAll(() => proj.cleanup());

    it('AC-1144: adds the three missing scripts and counts them in the message', () => {
      const { scripts } = readPkg(proj.dir);
      for (const [name, cmd] of Object.entries(RATE_SCRIPTS)) expect(scripts[name]).toBe(cmd);
      expect(firstOut).toMatch(/Added 3 new npm scripts/);
    });

    it('AC-1144: refreshes docs/RATE_REFRESH.md from the source repo', () => {
      expect(docAfterFirst.toString('utf8')).toBe(fs.readFileSync(path.join(ROOT, DOC_REL), 'utf8'));
    });

    it('AC-1144: a second update changes nothing (package.json and doc bytes identical)', () => {
      const secondOut = runScript('scripts/update.sh', [proj.dir], undefined, SH_OPTS);
      expect(fs.readFileSync(path.join(proj.dir, 'package.json')).equals(pkgAfterFirst)).toBe(true);
      expect(fs.readFileSync(docPath()).equals(docAfterFirst)).toBe(true);
      expect(secondOut).not.toMatch(/Added \d+ new npm scripts/);
    });
  });
});
