#!/usr/bin/env node
'use strict';
/**
 * backfill-donedate.js (US-0289 / TASK-0099)
 *
 * Proposes `DoneDate:` values for Done stories that lack one, using the merge
 * date of the story's branch PR (via the GitHub CLI). Dry-run by default;
 * `--write` applies the updates to docs/RELEASE_PLAN.md. An existing
 * `DoneDate:` value is never changed.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseReleasePlan } = require('./lib/parse-release-plan');

const NO_BRANCH = new Set(['', 'tbd', 'none', 'n/a', '-', 'develop', 'main']);

function branchOf(story) {
  const raw = (story.branch || '').trim().split(/\s+/)[0] || '';
  return NO_BRANCH.has(raw.toLowerCase()) ? '' : raw;
}

/**
 * Pure planner. `ghLookup(branch)` returns an ISO merged-at timestamp/date or null.
 * @returns {{updates: {storyId:string, doneDate:string}[], unresolved: {storyId:string, reason:string}[]}}
 */
function planBackfill({ stories, ghLookup }) {
  const updates = [];
  const unresolved = [];
  const cache = new Map();
  for (const story of stories) {
    if (story.status !== 'Done' || story.doneDate) continue;
    const branch = branchOf(story);
    if (!branch) {
      unresolved.push({ storyId: story.id, reason: 'no-branch' });
      continue;
    }
    if (!cache.has(branch)) cache.set(branch, ghLookup(branch));
    const merged = cache.get(branch);
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(merged || '');
    if (!m) {
      unresolved.push({ storyId: story.id, reason: 'no-merged-pr' });
      continue;
    }
    updates.push({ storyId: story.id, doneDate: m[1] });
  }
  return { updates, unresolved };
}

/**
 * Insert `DoneDate: <date>` into each story's block, in serializer order
 * (before `Dependencies:`, else before `Acceptance Criteria:`, else after the
 * last field line). Stories that already carry a non-empty DoneDate are left
 * untouched; an empty `DoneDate:` line is filled in. Idempotent.
 */
function applyUpdates(markdown, updates) {
  const byId = new Map(updates.map((u) => [u.storyId, u.doneDate]));
  const lines = markdown.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const header = /^(US-\d+) \(EPIC-\d+\):/.exec(lines[i]);
    if (!header || !byId.has(header[1])) {
      out.push(lines[i++]);
      continue;
    }
    let end = i + 1;
    while (end < lines.length && lines[end].trim() !== '' && !/^```/.test(lines[end])) end++;
    const block = lines.slice(i, end);
    const existing = block.findIndex((l) => /^DoneDate:/.test(l));
    if (existing >= 0) {
      if (/^DoneDate:\s*$/.test(block[existing])) block[existing] = `DoneDate: ${byId.get(header[1])}`;
    } else {
      const line = `DoneDate: ${byId.get(header[1])}`;
      let at = block.findIndex((l) => /^Dependencies:/.test(l));
      if (at < 0) at = block.findIndex((l) => /^Acceptance Criteria:/.test(l));
      if (at < 0) at = block.length;
      block.splice(at, 0, line);
    }
    out.push(...block);
    i = end;
  }
  return out.join('\n');
}

function ghLookupReal(branch) {
  try {
    const out = execFileSync(
      'gh',
      ['pr', 'list', '--head', branch, '--state', 'merged', '--json', 'mergedAt', '--limit', '1'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const rows = JSON.parse(out);
    return rows[0] && rows[0].mergedAt ? rows[0].mergedAt : null;
  } catch {
    return null;
  }
}

function main(argv = process.argv.slice(2)) {
  const write = argv.includes('--write');
  const file = path.join(process.cwd(), 'docs', 'RELEASE_PLAN.md');
  const raw = fs.readFileSync(file, 'utf8');
  const { stories } = parseReleasePlan(raw);
  const { updates, unresolved } = planBackfill({ stories, ghLookup: ghLookupReal });
  console.log(`[backfill:donedate] proposed: ${updates.length}, unresolved: ${unresolved.length}`);
  for (const u of updates) console.log(`  ${u.storyId}  DoneDate: ${u.doneDate}`);
  for (const u of unresolved) console.log(`  unresolved ${u.storyId}  (${u.reason})`);
  if (write) {
    fs.writeFileSync(file, applyUpdates(raw, updates));
    console.log(`[backfill:donedate] wrote ${updates.length} DoneDate line(s) to docs/RELEASE_PLAN.md`);
  } else {
    console.log('[backfill:donedate] dry run; pass --write to apply');
  }
}

if (require.main === module) main();
module.exports = { planBackfill, applyUpdates, main };
