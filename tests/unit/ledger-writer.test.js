'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { formatRow, appendRows, HEADER, safeSessionId } = require('../../tools/lib/ledger-writer');
const { parseCostLog } = require('../../tools/lib/parse-cost-log');

const row = (over = {}) => ({
  sessionId: 'sess_abc',
  model: 'claude-sonnet-4-6',
  provider: 'anthropic',
  harness: 'claude-code',
  date: '2026-12-07',
  branch: 'feature/US-0275-x',
  tokens: { input: 100, cacheWrite5m: 20, cacheWrite1h: 3, cacheRead: 500, output: 40 },
  costUsd: 0.12345678,
  source: 'computed',
  ...over,
});

describe('formatRow', () => {
  it('emits the exact 11-column row', () => {
    expect(formatRow(row())).toBe(
      '| 2026-12-07 | sess_abc | feature/US-0275-x | 123 | 40 | 500 | 0.1235 | claude-sonnet-4-6 | anthropic | claude-code | computed |',
    );
  });
  it('pads cost to 4 decimals', () => {
    expect(formatRow(row({ costUsd: 1 }))).toContain('| 1.0000 |');
  });
});

describe('formatRow sanitising', () => {
  const cells = (l) => l.split('|').length - 2;
  it('replaces pipes in cells', () => {
    const l = formatRow(row({ model: 'a|b' }));
    expect(l).toContain('| a/b |');
    expect(cells(l)).toBe(11);
  });
  it('neutralises CR/LF row forgery', () => {
    const l = formatRow(row({ sessionId: 'x\n| 2026-01-01 | x | b | 1 | 1 | 1 | 9 |\r\n' }));
    expect(l.includes('\n') || l.includes('\r')).toBe(false);
    expect(cells(l)).toBe(11);
  });
});

describe('formatRow round-trip (every emitted row parses back with the same session id)', () => {
  const nasty = [
    '',
    '   ',
    'a b',
    'a\tb',
    'a\u2028b',
    'a\u2029b',
    'a\u00a0b',
    '\u0000x\u001f',
    'a|b',
    '\n| 2026-01-01 | forged | b | 1 | 1 | 1 | 9 |',
    null,
    undefined,
    'plain-ok:id_1',
  ];
  it.each(nasty.map((v) => [JSON.stringify(v), v]))('session id %s', (_n, id) => {
    const line = formatRow(row({ sessionId: id }));
    const parsed = parseCostLog(line);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].sessionId).toBe(safeSessionId(id));
    expect(parsed[0].sessionId).not.toBe('');
    expect(parsed[0].malformed).toBe(false);
  });
  it('leaves a safe id untouched', () => {
    expect(safeSessionId('pi:abc-1.2_3')).toBe('pi:abc-1.2_3');
  });
  it.each([['not-a-date'], [''], [undefined], ['2026-13-45'], ['12/07/2026'], ['2026-12-07T10:00:00Z']])(
    'date %p falls back to today UTC and still parses',
    (date) => {
      const parsed = parseCostLog(formatRow(row({ date })));
      expect(parsed).toHaveLength(1);
      expect(parsed[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(parsed[0].date).toBe(new Date().toISOString().slice(0, 10));
    },
  );
  it.each([[''], [null], ['  ']])('empty branch %p parses (as "unknown")', (branch) => {
    const parsed = parseCostLog(formatRow(row({ branch })));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].branch).toBe('unknown');
  });
  it('non-integer / non-finite token and cost cells still parse', () => {
    const parsed = parseCostLog(
      formatRow(
        row({
          tokens: { input: 1.6, cacheWrite5m: NaN, cacheWrite1h: -3, cacheRead: 2.4, output: Infinity },
          costUsd: NaN,
        }),
      ),
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ inputTokens: 2, outputTokens: 0, cacheReadTokens: 2, costUsd: 0 });
  });
});

describe('HEADER', () => {
  it('ends with the 11-column table header and separator', () => {
    expect(HEADER).toContain('Pricing basis');
    expect(HEADER).toContain('Keeping Costs Accurate');
    expect(HEADER).toContain('costs.modelRates');
    expect(HEADER.endsWith('|---|---|---|---|---|---|---|---|---|---|---|\n')).toBe(true);
    expect(HEADER).toContain(
      '| Date | Session ID | Branch | Input Tokens | Output Tokens | Cache Read Tokens | Cost USD | Model | Provider | Harness | Cost Source |',
    );
  });
});

describe('appendRows', () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('writes the header once into an empty file and never again', () => {
    const p = path.join(dir, 'log.md');
    appendRows(p, [row()], { format: false });
    appendRows(p, [row({ sessionId: 'sess_2' })], { format: false });
    const text = fs.readFileSync(p, 'utf8');
    expect(text.split('# AI Cost Log').length - 1).toBe(1);
    expect(text).toContain('| sess_abc |');
    expect(text).toContain('| sess_2 |');
  });

  it('writes the header into a pre-existing zero-byte file', () => {
    const p = path.join(dir, 'empty.md');
    fs.writeFileSync(p, '');
    appendRows(p, [row()], { format: false });
    expect(fs.readFileSync(p, 'utf8').startsWith('# AI Cost Log')).toBe(true);
  });

  it('does not add a header to a non-empty file', () => {
    const p = path.join(dir, 'x.md');
    fs.writeFileSync(p, 'existing\n');
    appendRows(p, [row()], { format: false });
    expect(fs.readFileSync(p, 'utf8').startsWith('existing\n| 2026-12-07')).toBe(true);
  });

  it('writes the header into a whitespace-only file', () => {
    const p = path.join(dir, 'ws.md');
    fs.writeFileSync(p, '  \n\n');
    appendRows(p, [row()], { format: false });
    expect(fs.readFileSync(p, 'utf8')).toContain('# AI Cost Log');
  });

  it('is a no-op for an empty row list', () => {
    const p = path.join(dir, 'none.md');
    appendRows(p, [], { format: false });
    expect(fs.existsSync(p)).toBe(false);
  });

  it('rows survive real prettier and parse back', () => {
    const p = path.join(dir, 'pretty.md');
    appendRows(p, [row(), row({ sessionId: 'sess_2', model: 'gpt-5.1', provider: 'openai', harness: 'codex' })]);
    const rows = parseCostLog(fs.readFileSync(p, 'utf8'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      sessionId: 'sess_abc',
      inputTokens: 123,
      outputTokens: 40,
      cacheReadTokens: 500,
      costUsd: 0.1235,
      model: 'claude-sonnet-4-6',
      costSource: 'computed',
      malformed: false,
    });
    expect(rows[1].harness).toBe('codex');
  }, 60000);
});
