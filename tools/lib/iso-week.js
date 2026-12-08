'use strict';

/**
 * UTC-only ISO-8601 week helpers (US-0291, ENH-0008). Everything is computed
 * from the literal YYYY-MM-DD digits, never local Date getters, so the result
 * does not depend on the process timezone.
 */

function parseDateParts(s) {
  const m = typeof s === 'string' ? s.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

/** True only for a real YYYY-MM-DD calendar date. */
function isValidDateString(s) {
  return parseDateParts(s) !== null;
}

/** 'YYYY-Www' ISO week of a literal YYYY-MM-DD date, or null if invalid. */
function isoWeekFromDateString(s) {
  const dt = parseDateParts(s);
  if (!dt) return null;
  const dayNum = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum); // Thursday of this ISO week
  const isoYear = dt.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((dt.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

/** Linear-interpolation ("type 7") quantile of an ascending-sorted array. */
function quantile(sortedValues, q) {
  const n = sortedValues.length;
  if (n === 0) return NaN;
  if (n === 1) return sortedValues[0];
  const pos = (n - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sortedValues[lo] + (sortedValues[hi] - sortedValues[lo]) * (pos - lo);
}

module.exports = { isoWeekFromDateString, isValidDateString, quantile };
