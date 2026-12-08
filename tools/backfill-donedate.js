#!/usr/bin/env node
'use strict';
/**
 * backfill-donedate.js (US-0289 / TASK-0099)
 *
 * Proposes `DoneDate:` values for Done stories that lack one, using the merge
 * date of the story's branch PR (via the GitHub CLI). Dry-run by default;
 * `--write` applies the updates to docs/RELEASE_PLAN.md. An existing
 * `DoneDate:` value is never changed.
 *
 * `--estimate` additionally proposes a date for stories that have no resolvable
 * merged PR, from git history (see lib/estimate-donedate.js). Estimates are
 * labelled in the output and are less precise than a merge date.
 *
 * Stories whose ID appears more than once in the plan are skipped
 * (`duplicate-id`): the ID alone cannot say which block to stamp.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseReleasePlan } = require('./lib/parse-release-plan');
const { estimateDoneDate } = require('./lib/estimate-donedate');

const NO_BRANCH = new Set(['', 'tbd', 'none', 'n/a', '-', 'develop', 'main']);

function branchOf(story) {
  const raw = (story.branch || '').trim().split(/\s+/)[0] || '';
  return NO_BRANCH.has(raw.toLowerCase()) ? '' : raw;
}

/**
 * Pure planner. `ghLookup(branch)` returns an ISO merged-at timestamp/date, null
 * when no merged PR exists, or throws when the lookup itself failed (reported as
 * `gh-error`, distinct from `no-merged-pr`).
 * @returns {{updates: {storyId:string, doneDate:string}[], unresolved: {storyId:string, reason:string}[]}}
 */
function planBackfill({ stories, ghLookup }) {
  const updates = [];
  const unresolved = [];
  const cache = new Map();
  const seen = new Map();
  for (const story of stories) seen.set(story.id, (seen.get(story.id) || 0) + 1);
  for (const story of stories) {
    if (story.status !== 'Done' || story.doneDate) continue;
    if (seen.get(story.id) > 1) {
      unresolved.push({ storyId: story.id, reason: 'duplicate-id' });
      continue;
    }
    const branch = branchOf(story);
    if (!branch) {
      unresolved.push({ storyId: story.id, reason: 'no-branch' });
      continue;
    }
    if (!cache.has(branch)) {
      try {
        cache.set(branch, { merged: ghLookup(branch) });
      } catch {
        cache.set(branch, { error: true });
      }
    }
    const hit = cache.get(branch);
    if (hit.error) {
      unresolved.push({ storyId: story.id, reason: 'gh-error' });
      continue;
    }
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(hit.merged || '');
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
 * untouched; an empty `DoneDate:` line is filled in. Only `Status: Done` blocks
 * are changed. Line endings (LF or CRLF) are preserved. Idempotent.
 */
function applyUpdates(markdown, updates) {
  const byId = new Map(updates.map((u) => [u.storyId, u.doneDate]));
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  const lines = markdown.split(/\r?\n/);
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
    if (!block.some((l) => /^Status:\s*Done\s*$/.test(l))) {
      out.push(...block); // never stamp a story that is not Done (e.g. a same-ID Planned copy)
      i = end;
      continue;
    }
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
  return out.join(eol);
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
  } catch (e) {
    throw new Error(`gh lookup failed for ${branch}`, { cause: e }); // planner reports gh-error
  }
}

const gitOut = (args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

/** Git signals: first plan commit reading Done, and commit-message mentions, per story ID. */
function gatherGitSignals(storyIds) {
  const want = new Set(storyIds);
  const firstDone = {};
  const history = gitOut(['log', '--reverse', '--format=%H\t%aI', '--', 'docs/RELEASE_PLAN.md'])
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'));
  for (const [hash, iso] of history) {
    if ([...want].every((id) => firstDone[id])) break;
    let txt;
    try {
      txt = gitOut(['show', `${hash}:docs/RELEASE_PLAN.md`]);
    } catch {
      continue;
    }
    for (const st of parseReleasePlan(txt).stories) {
      if (want.has(st.id) && st.status === 'Done' && !firstDone[st.id]) firstDone[st.id] = iso.slice(0, 10);
    }
  }
  const mentions = {};
  for (const id of storyIds) {
    mentions[id] = gitOut(['log', '--all', '--format=%aI', '--extended-regexp', `--grep=${id}([^0-9]|$)`])
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((d) => d.slice(0, 10));
  }
  return { firstDone, mentions };
}

const ESTIMATABLE = new Set(['no-branch', 'no-merged-pr', 'gh-error']);

/** Estimates for unresolved stories. `signalsFor(ids)` defaults to real git. */
function planEstimates(unresolved, signalsFor = gatherGitSignals) {
  const ids = unresolved.filter((u) => ESTIMATABLE.has(u.reason)).map((u) => u.storyId);
  if (!ids.length) return { estimates: [], stillUnresolved: unresolved };
  const { firstDone, mentions } = signalsFor(ids);
  const estimates = [];
  const done = new Set();
  for (const id of ids) {
    const est = estimateDoneDate({ firstDonePlanDate: firstDone[id] || null, mentionDates: mentions[id] || [] });
    if (est) {
      estimates.push({ storyId: id, doneDate: est.doneDate, method: est.method });
      done.add(id);
    }
  }
  return { estimates, stillUnresolved: unresolved.filter((u) => !done.has(u.storyId)) };
}

function main(argv = process.argv.slice(2)) {
  const write = argv.includes('--write');
  const estimate = argv.includes('--estimate');
  const file = path.join(process.cwd(), 'docs', 'RELEASE_PLAN.md');
  const raw = fs.readFileSync(file, 'utf8');
  const { stories } = parseReleasePlan(raw);
  const plan = planBackfill({ stories, ghLookup: ghLookupReal });
  const updates = plan.updates.slice();
  let unresolved = plan.unresolved;
  let estimates = [];
  if (estimate) {
    ({ estimates, stillUnresolved: unresolved } = planEstimates(unresolved));
    updates.push(...estimates.map(({ storyId, doneDate }) => ({ storyId, doneDate })));
  }
  const ghErrors = unresolved.filter((u) => u.reason === 'gh-error').length;
  console.log(
    `[backfill:donedate] proposed: ${plan.updates.length}, estimated: ${estimates.length}, unresolved: ${unresolved.length}`,
  );
  for (const u of plan.updates) console.log(`  ${u.storyId}  DoneDate: ${u.doneDate}`);
  for (const e of estimates) console.log(`  ${e.storyId}  DoneDate: ${e.doneDate}  (estimated: ${e.method})`);
  for (const u of unresolved) console.log(`  unresolved ${u.storyId}  (${u.reason})`);
  if (ghErrors) console.log(`[backfill:donedate] ${ghErrors} lookup(s) failed: is \`gh\` installed and authenticated?`);
  if (write) {
    fs.writeFileSync(file, applyUpdates(raw, updates));
    console.log(`[backfill:donedate] wrote ${updates.length} DoneDate line(s) to docs/RELEASE_PLAN.md`);
  } else {
    console.log('[backfill:donedate] dry run; pass --write to apply');
  }
}

if (require.main === module) main();
module.exports = { planBackfill, planEstimates, applyUpdates, main };
