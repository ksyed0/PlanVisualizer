'use strict';
const TIER = Object.freeze({ ERROR: 'error', WARNING: 'warning', REPORT: 'report' });

const RULES = {
  'duplicate-id': TIER.ERROR,
  'invalid-status': TIER.ERROR,
  'malformed-block': TIER.ERROR,
  'cost-log-corruption': TIER.ERROR,
  'cost-log-malformed-width': TIER.WARNING,
  'rates-stale': TIER.WARNING,
  'rates-override-superseded': TIER.WARNING,
  'rates-history-invalid': TIER.WARNING,
  'orphan-ac': TIER.WARNING,
  'dangling-dependency': TIER.WARNING,
  'check-rejected': TIER.WARNING,
  'duplicate-ac': TIER.WARNING,
  'id-registry-drift': TIER.WARNING,
  'story-done-missing-donedate': TIER.WARNING,
  'story-donedate-invalid': TIER.WARNING,
  'ac-gap': TIER.REPORT,
  'done-without-pr': TIER.REPORT,
  'stale-in-progress': TIER.REPORT,
};

function classify(violation) {
  return RULES[violation.code] || TIER.REPORT;
}

class ValidationError extends Error {
  constructor(violations) {
    super(`Validation failed: ${violations.map((v) => v.code).join(', ')}`);
    this.violations = violations;
  }
}

module.exports = { TIER, RULES, classify, ValidationError };
