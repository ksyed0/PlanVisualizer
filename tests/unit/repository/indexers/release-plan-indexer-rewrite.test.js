'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Repository } = require('../../../../tools/lib/repository');
const { indexReleasePlan } = require('../../../../tools/lib/repository/indexers/release-plan-indexer');

const FIXTURE_FENCED_ONLY = `
\`\`\`
EPIC-0001: Fenced Epic
Status: Done
\`\`\`
\`\`\`
US-0001 (EPIC-0001): Fenced Story
Status: Done
Acceptance Criteria:
- [x] AC-0001: one
\`\`\`
`;

const FIXTURE_MIXED = `
\`\`\`
EPIC-0001: Fenced Epic
Status: Done
\`\`\`

EPIC-0002: Prose Epic
Status: In Progress

\`\`\`
US-0001 (EPIC-0001): Fenced Story
Status: Done
Acceptance Criteria:
- [x] AC-0001: one
\`\`\`

US-0002 (EPIC-0002): Prose Story
Status: To Do
Acceptance Criteria:
- [ ] AC-0002: two
`;

const FIXTURE_WITH_TASK = `
\`\`\`
EPIC-0001: E
Status: Done
\`\`\`
\`\`\`
US-0001 (EPIC-0001): S
Status: Done
\`\`\`
\`\`\`
TASK-0001 (US-0001): T
Type: Implementation
Status: Done
\`\`\`
`;

function setup(fixture) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rpi-rewrite-'));
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'RELEASE_PLAN.md'), fixture);
  Repository._reset();
  const repo = Repository.getInstance({ root });
  return { root, repo };
}

describe('release-plan-indexer rewrite — parseReleasePlan as canonical extractor', () => {
  let root, repo;

  afterEach(() => {
    Repository._reset();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  test('indexes fenced entities (regression guard)', () => {
    ({ root, repo } = setup(FIXTURE_FENCED_ONLY));
    indexReleasePlan({ index: repo.index, markdown: repo.markdown, rel: 'docs/RELEASE_PLAN.md' });
    expect(
      repo.index
        .prepare('SELECT id FROM epics ORDER BY id')
        .all()
        .map((r) => r.id),
    ).toEqual(['EPIC-0001']);
    expect(
      repo.index
        .prepare('SELECT id FROM stories ORDER BY id')
        .all()
        .map((r) => r.id),
    ).toEqual(['US-0001']);
    expect(
      repo.index
        .prepare('SELECT id FROM acs ORDER BY id')
        .all()
        .map((r) => r.id),
    ).toEqual(['AC-0001']);
  });

  test('indexes prose-node entities (closes L-0075)', () => {
    ({ root, repo } = setup(FIXTURE_MIXED));
    indexReleasePlan({ index: repo.index, markdown: repo.markdown, rel: 'docs/RELEASE_PLAN.md' });
    const epicIds = repo.index
      .prepare('SELECT id FROM epics ORDER BY id')
      .all()
      .map((r) => r.id);
    const storyIds = repo.index
      .prepare('SELECT id FROM stories ORDER BY id')
      .all()
      .map((r) => r.id);
    expect(epicIds).toEqual(['EPIC-0001', 'EPIC-0002']);
    expect(storyIds).toEqual(['US-0001', 'US-0002']);
  });

  test('populates planning_tasks (closes incidental empty-table bug)', () => {
    ({ root, repo } = setup(FIXTURE_WITH_TASK));
    indexReleasePlan({ index: repo.index, markdown: repo.markdown, rel: 'docs/RELEASE_PLAN.md' });
    const taskIds = repo.index
      .prepare('SELECT id FROM planning_tasks ORDER BY id')
      .all()
      .map((r) => r.id);
    expect(taskIds).toEqual(['TASK-0001']);
  });
});

describe('release-plan-indexer DoneDate lint (US-0289 / TASK-0098)', () => {
  const { classify } = require('../../../../tools/lib/repository/validation');
  let root, repo;
  const plan = (storyBody) =>
    `
\`\`\`
EPIC-0001: E
Status: In Progress
\`\`\`
\`\`\`
US-0001 (EPIC-0001): S
Priority: High (P1)
Estimate: M
${storyBody}
\`\`\`
`;
  const run = (body) => {
    ({ root, repo } = setup(plan(body)));
    return indexReleasePlan({ index: repo.index, markdown: repo.markdown, rel: 'docs/RELEASE_PLAN.md' }).warnings;
  };
  const codes = (w) => w.map((x) => x.code).filter((c) => c.startsWith('story-'));

  afterEach(() => {
    Repository._reset();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  test('Done story without DoneDate warns once', () => {
    const w = run('Status: Done');
    expect(codes(w)).toEqual(['story-done-missing-donedate']);
    expect(w.find((x) => x.code === 'story-done-missing-donedate').entityId).toBe('US-0001');
  });

  test('impossible calendar date warns invalid only', () => {
    expect(codes(run('Status: Done\nDoneDate: 2026-13-45'))).toEqual(['story-donedate-invalid']);
  });

  test('non-ISO text and a non-leap Feb 29 are invalid', () => {
    expect(codes(run('Status: Done\nDoneDate: 12/07/2026'))).toEqual(['story-donedate-invalid']);
    Repository._reset();
    fs.rmSync(root, { recursive: true, force: true });
    expect(codes(run('Status: Done\nDoneDate: 2026-02-29'))).toEqual(['story-donedate-invalid']);
  });

  test('valid date and non-Done stories produce no DoneDate warning', () => {
    expect(codes(run('Status: Done\nDoneDate: 2026-12-07'))).toEqual([]);
    Repository._reset();
    fs.rmSync(root, { recursive: true, force: true });
    expect(codes(run('Status: In Progress'))).toEqual([]);
  });

  test('both codes classify as warning', () => {
    expect(classify({ code: 'story-done-missing-donedate' })).toBe('warning');
    expect(classify({ code: 'story-donedate-invalid' })).toBe('warning');
  });
});
