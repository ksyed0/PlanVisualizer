'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { listWorktrees, belongsToRepo } = require('../../tools/lib/usage-adapters/repo-filter');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'ignore' });

describe('repo filter', () => {
  let tmp, repo, wt, sibling, other, worktrees;

  beforeAll(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'repo-filter-')));
    repo = path.join(tmp, 'repo');
    wt = path.join(tmp, 'repo-wt');
    sibling = path.join(tmp, 'repo-old');
    other = path.join(tmp, 'elsewhere');
    for (const d of [repo, sibling, other]) fs.mkdirSync(d);
    git(repo, 'init', '-q');
    git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '--allow-empty', '-q', '-m', 'init');
    git(repo, 'worktree', 'add', '-q', '-b', 'feature/wt', wt);
    fs.mkdirSync(path.join(repo, 'sub'));
    worktrees = listWorktrees(repo);
  });

  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('lists the repo root and linked worktrees', () => {
    expect(worktrees).toEqual(expect.arrayContaining([repo, wt]));
  });

  it('falls back to the repo root when git fails', () => {
    expect(listWorktrees(other)).toEqual([other]);
  });

  it('includes repo root, subdirectories and linked worktrees', () => {
    expect(belongsToRepo(repo, repo, worktrees)).toBe(true);
    expect(belongsToRepo(path.join(repo, 'sub'), repo, worktrees)).toBe(true);
    expect(belongsToRepo(wt, repo, worktrees)).toBe(true);
  });

  it('excludes other repos and sibling dirs sharing a name prefix', () => {
    expect(belongsToRepo(other, repo, worktrees)).toBe(false);
    expect(belongsToRepo(sibling, repo, worktrees)).toBe(false);
  });

  it('excludes missing cwd and tolerates nonexistent paths', () => {
    expect(belongsToRepo(undefined, repo, worktrees)).toBe(false);
    expect(belongsToRepo(path.join(repo, 'gone', 'x'), repo, worktrees)).toBe(true);
    expect(belongsToRepo(path.join(tmp, 'gone'), repo)).toBe(false);
  });
});
