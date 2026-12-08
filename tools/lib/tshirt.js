'use strict';

/**
 * Single source of truth for t-shirt size -> story points (US-0288, ENH-0008).
 * Override per size with `costs.tshirtPoints` in plan-visualizer.config.json.
 */

const DEFAULT_TSHIRT_POINTS = Object.freeze({ XS: 0.5, S: 1, M: 3, L: 5, XL: 8 });

/**
 * @param {string|null|undefined} estimate  t-shirt size, any case
 * @param {{ costs?: { tshirtPoints?: Record<string, number> } }} [config]
 * @returns {number} points; unknown or missing size is 0
 */
function tshirtPoints(estimate, config) {
  if (typeof estimate !== 'string') return 0;
  const size = estimate.trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_TSHIRT_POINTS, size)) return 0;
  const override = config && config.costs && config.costs.tshirtPoints;
  const v = override && typeof override === 'object' ? override[size] : undefined;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  return DEFAULT_TSHIRT_POINTS[size];
}

module.exports = { tshirtPoints, DEFAULT_TSHIRT_POINTS };
