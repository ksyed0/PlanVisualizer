'use strict';
/**
 * estimate-donedate.js (US-0289)
 *
 * Pure estimator for a Done story's completion date when no merged PR is
 * available. Inputs are gathered from git by tools/backfill-donedate.js:
 *   - firstDonePlanDate: date of the first docs/RELEASE_PLAN.md commit in which
 *     the story reads `Status: Done` (an upper bound for the work)
 *   - mentionDates: dates of commits whose message names the story ID
 *
 * Rule: the latest commit mention that is not after the plan-done date (later
 * mentions are follow-up fixes, not completion); else the plan-done date; else
 * the latest mention when the plan history has no Done record.
 */
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {{firstDonePlanDate?: string|null, mentionDates?: string[]}} signals
 * @returns {{doneDate: string, method: 'last-commit-mention'|'plan-marked-done'}|null}
 */
function estimateDoneDate({ firstDonePlanDate = null, mentionDates = [] } = {}) {
  const planDone = DATE.test(firstDonePlanDate || '') ? firstDonePlanDate : null;
  const mentions = mentionDates.filter((d) => DATE.test(d || '')).sort();
  const eligible = planDone ? mentions.filter((d) => d <= planDone) : mentions;
  if (eligible.length) return { doneDate: eligible[eligible.length - 1], method: 'last-commit-mention' };
  if (planDone) return { doneDate: planDone, method: 'plan-marked-done' };
  return null;
}

module.exports = { estimateDoneDate };
