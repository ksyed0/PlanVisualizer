'use strict';

/**
 * repo-filter.js - decide whether a session's cwd belongs to this repository
 * (ENH-0007 / US-0279). A session belongs when its cwd is the repo root, any
 * linked worktree of it (including `.claude/worktrees/*`), or anything beneath
 * them. Comparison is on resolved real paths with a separator boundary, so
 * `/x/repo-old` is not part of `/x/repo`.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function real(p) {
  const abs = path.resolve(p);
  try {
    return fs.realpathSync.native(abs);
  } catch {
    return abs;
  }
}

/** Repo root plus linked worktrees from `git worktree list --porcelain`. */
function listWorktrees(repoRoot) {
  const root = real(repoRoot);
  try {
    const out = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const found = out
      .split('\n')
      .filter((l) => l.startsWith('worktree '))
      .map((l) => real(l.slice('worktree '.length).trim()));
    return Array.from(new Set([root, ...found]));
  } catch {
    return [root];
  }
}

function isWithin(child, parent) {
  if (child === parent) return true;
  const prefix = parent.endsWith(path.sep) ? parent : parent + path.sep;
  return child.startsWith(prefix);
}

/** Git toplevel of `dir`, or `dir` itself when git fails. */
function repoRootFor(dir) {
  try {
    const out = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return real(out.trim());
  } catch {
    return real(dir);
  }
}

/** @returns {boolean} */
function belongsToRepo(sessionCwd, repoRoot, worktrees = []) {
  if (!sessionCwd || typeof sessionCwd !== 'string') return false;
  const cwd = real(sessionCwd);
  return [repoRoot, ...worktrees].filter(Boolean).some((root) => isWithin(cwd, real(root)));
}

module.exports = { listWorktrees, belongsToRepo, repoRootFor };
