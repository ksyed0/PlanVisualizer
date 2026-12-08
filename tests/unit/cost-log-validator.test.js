'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { lintCostLog, lintCostLogContent } = require('../../tools/lib/repository/validators/cost-log');

describe('lintCostLogContent', () => {
  it('returns no warnings for clean content', () => {
    const clean = fs.readFileSync(path.join(__dirname, '../fixtures/AI_COST_LOG.md'), 'utf8');
    expect(lintCostLogContent(clean)).toEqual([]);
  });

  it('flags conflict-marker lines', () => {
    const warnings = lintCostLogContent(
      '| a | b |\n<<<<<<< Updated upstream\n| c | d |\n=======\n| e | f |\n>>>>>>> Stashed changes\n',
    );
    const codes = warnings.map((w) => w.code);
    expect(codes).toEqual(['cost-log-corruption', 'cost-log-corruption', 'cost-log-corruption']);
  });

  it('flags lines with the corrupted "> > > > > > > " prefix', () => {
    const warnings = lintCostLogContent('> > > > > > > | 2026-05-05 | sess | branch | 1 | 1 | 1 | 0.1 |\n');
    expect(warnings).toHaveLength(1);
    expect(warnings[0].code).toBe('cost-log-corruption');
    expect(warnings[0].line).toBe(1);
  });

  it('does not flag a normal markdown table row', () => {
    expect(lintCostLogContent('| 2026-05-05 | sess | branch | 1 | 1 | 1 | 0.1 |\n')).toEqual([]);
  });
});

describe('lintCostLog (file-based)', () => {
  it('returns [] when the target file does not exist', () => {
    expect(lintCostLog({ root: os.tmpdir(), file: 'does-not-exist.md' })).toEqual([]);
  });

  it('reads and lints the real repo file with zero violations post-cleanup', () => {
    expect(lintCostLog({ root: path.join(__dirname, '../..') })).toEqual([]);
  });

  it('flags a corrupted fixture written to a temp file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cost-log-lint-'));
    fs.writeFileSync(path.join(dir, 'docs-cost.md'), '<<<<<<< Updated upstream\n| a | b |\n=======\n');
    const warnings = lintCostLog({ root: dir, file: 'docs-cost.md' });
    expect(warnings.length).toBeGreaterThan(0);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('cost-log width and summary (US-0275)', () => {
  const { summarizeCostLog } = require('../../tools/lib/repository/validators/cost-log');
  const legacy = '| 2026-03-09 | sess_0001-est | feature/a | 1 | 1 | 1 | 0.1 |';
  const full = (model, src, sid = 'sess_x') =>
    `| 2026-12-07 | ${sid} | feature/a | 1 | 1 | 1 | 0.1 | ${model} | anthropic | claude-code | ${src} |`;

  it('warns on 8-10 cell rows, not on 7 or 11', () => {
    const nine = '| 2026-12-07 | s | b | 1 | 1 | 1 | 0.1 | m | p |';
    const eight = '| 2026-12-07 | s | b | 1 | 1 | 1 | 0.1 | m |';
    const ten = '| 2026-12-07 | s | b | 1 | 1 | 1 | 0.1 | m | p | h |';
    const w = lintCostLogContent([legacy, full('claude-sonnet-4-6', 'computed'), eight, nine, ten].join('\n'));
    expect(w.map((x) => [x.code, x.line])).toEqual([
      ['cost-log-malformed-width', 3],
      ['cost-log-malformed-width', 4],
      ['cost-log-malformed-width', 5],
    ]);
    expect(w[0].content).toBe(eight);
  });

  it('warns on rows wider than 11 cells', () => {
    const twelve = full('claude-sonnet-4-6', 'computed') + ' extra |';
    expect(lintCostLogContent(twelve).map((x) => x.code)).toEqual(['cost-log-malformed-width']);
  });

  it('summarizeCostLog counts deduped sessions, not snapshots', () => {
    const f = full('claude-sonnet-4-6', 'fallback');
    expect(summarizeCostLog([f, f, f].join('\n')).fallback).toBe(1);
  });

  it('config modelRates override makes a model known', () => {
    const content = full('my-model', 'computed') + '\n' + full('other-model', 'computed');
    const config = {
      costs: {
        modelRates: { 'my-model': { input: 1, output: 2, cacheRead: 0.1, cacheWrite5m: 1.2, cacheWrite1h: 2 } },
      },
    };
    expect(summarizeCostLog(content, config).unknownModel).toBe(1);
    expect(summarizeCostLog(content).unknownModel).toBe(2);
  });

  it('summarizeCostLogFile reads plan-visualizer.config.json overrides', () => {
    const { summarizeCostLogFile } = require('../../tools/lib/repository/validators/cost-log');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clv2-'));
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs/AI_COST_LOG.md'), full('my-model', 'computed') + '\n');
    fs.writeFileSync(
      path.join(dir, 'plan-visualizer.config.json'),
      JSON.stringify({
        costs: {
          modelRates: { 'my-model': { input: 1, output: 2, cacheRead: 0.1, cacheWrite5m: 1.2, cacheWrite1h: 2 } },
        },
      }),
    );
    expect(summarizeCostLogFile({ root: dir }).unknownModel).toBe(0);
    fs.writeFileSync(path.join(dir, 'plan-visualizer.config.json'), '{bad');
    expect(summarizeCostLogFile({ root: dir }).unknownModel).toBe(1);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('mixed legacy + new table yields no width warning', () => {
    expect(lintCostLogContent([legacy, full('claude-sonnet-4-6', 'computed')].join('\n'))).toEqual([]);
  });

  it('still flags corruption fixtures', () => {
    expect(lintCostLogContent('<<<<<<< x\n')[0].code).toBe('cost-log-corruption');
  });

  it('summarizeCostLog counts fallback, unmeasured and unknown-model rows', () => {
    const content = [
      legacy,
      full('claude-sonnet-4-6', 'computed', 'a'),
      full('claude-sonnet-4-6', 'fallback', 'b'),
      full('mystery-model', 'unmeasured', 'c'),
      full('mystery-model', 'computed', 'd'),
    ].join('\n');
    expect(summarizeCostLog(content)).toEqual({ fallback: 1, unmeasured: 1, unknownModel: 2 });
  });

  it('summarizeCostLog is zero for legacy-only content', () => {
    expect(summarizeCostLog(legacy)).toEqual({ fallback: 0, unmeasured: 0, unknownModel: 0 });
  });

  it('classifies malformed-width as a warning', () => {
    const { classify } = require('../../tools/lib/repository/validation');
    expect(classify({ code: 'cost-log-malformed-width' })).toBe('warning');
  });

  it('summarizeCostLogFile reads from disk and tolerates a missing file', () => {
    const { summarizeCostLogFile } = require('../../tools/lib/repository/validators/cost-log');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clv-'));
    expect(summarizeCostLogFile({ root: dir })).toEqual({ fallback: 0, unmeasured: 0, unknownModel: 0 });
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs/AI_COST_LOG.md'), full('x-model', 'fallback') + '\n');
    expect(summarizeCostLogFile({ root: dir })).toEqual({ fallback: 1, unmeasured: 0, unknownModel: 1 });
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
