// @ts-check
/**
 * CO₂ Emissions Tracker: pure model functions (no DOM, no network). Unit tested in test/model.test.js.
 * Parsing uses data-story-kit's seriesByCode / namesByCode; this file holds only what is specific to emissions.
 */
import { project, verdict, shown, YEAR } from "data-story-kit";
// "Rest of world" uses data-story-kit's restOfWorld.

/** @typedef {Record<number, number>} Series  Tonnes by year. */
/** @typedef {import("./config.js").Budget} Budget */

/**
 * CO₂ after the last published year: that year plus the change scientists project, then level. Once `year` itself has
 * been published, its projection is no longer used.
 * @param {Series} series
 * @param {number} change  projected change for `year` on the year before (-0.004 = 0.4% lower)
 * @param {number} year    the year the projection is for
 * @param {number} [now]   the current year
 * @returns {import("data-story-kit").Projection}
 */
export function outlookProjection(series, change, year, now = YEAR) {
  const p = project(series, 1, Infinity, now);
  const level = p.lastYear >= year ? p.lastValue : p.lastValue * (1 + change);
  const at = (/** @type {number} */ y) => series[y] ?? level;
  return { ...p, gUsed: 0, at, annual: at(now) };
}

/**
 * Everything still to be released, for ever, if the world cuts its emissions by the same share every year from now.
 * @param {number} rate  tonnes per year now
 * @param {number} cut   yearly cut (0.05 = 5% less every year)
 */
export const stillToCome = (rate, cut) => (cut > 0 ? rate / -Math.log(1 - cut) : Infinity);

/**
 * Years until `left` tonnes are used up with that yearly cut; Infinity if they never are.
 * @param {number} left @param {number} rate @param {number} cut
 */
export function yearsUntilUsed(left, rate, cut) {
  if (left <= 0) return 0;
  if (cut <= 0) return left / rate;
  const share = left / stillToCome(rate, cut);
  return share >= 1 ? Infinity : Math.log(1 - share) / Math.log(1 - cut);
}

/**
 * Carbon budget model.
 *  - used(t)      = total CO2 (fossil + land use) emitted since 1 January of `since` (the Paris Agreement year),
 *                   from official years and the projection for years without data.
 *  - The published remaining budget counts from 1 January of `from`, so
 *    remaining(t) = budget + emissions still to come before `from` (or minus emissions since `from`).
 *  - Bar total     = used up to `from` + budget. "Runs out" = remaining / this year's rate.
 *  - Pace check: a straight line from the base year to a `cut` reduction in the target year; compares this
 *    year's change since the base year (as displayed, 1 decimal) with where that line is now (as displayed, 0 decimals).
 * @param {Series} totalCo2   World total CO2 including land use, tonnes per year.
 * @param {Budget} B
 * @param {{ total: number, year: number }} outlook  the change scientists project for `year` (see outlookProjection)
 * @param {number} [year]
 */
export function budgetModel(totalCo2, B, outlook, year = YEAR) {
  const p = outlookProjection(totalCo2, outlook.total, outlook.year, year);
  /**
   * Tonnes emitted from 1 January of `origin` to fractional year x.
   * @param {number} origin @param {number} x
   */
  const runningTotal = (origin, x) => {
    let s = 0;
    for (let y = origin; y < Math.floor(x); y++) s += p.at(y);
    return s + p.at(Math.floor(x)) * (x - Math.floor(x));
  };
  /**
   * Tonnes emitted between fractional years a and t (negative if t is before a).
   * @param {number} a @param {number} t @returns {number}
   */
  const cum = (a, t) => {
    const origin = Math.floor(Math.min(a, t));
    return runningTotal(origin, t) - runningTotal(origin, a);
  };
  const rate = p.at(year);                                   // tonnes per year now
  const bars = B.thresholds.map((th) => {
    const total = th.gt * 1e9 + cum(B.since, B.from);
    return {
      label: th.label, total,
      /** @param {number} t fractional year */
      at(t) {
        const used = cum(B.since, t);
        const left = Math.max(total - used, 0);
        const years = left / rate;
        return {
          used, left, years, pct: Math.min(used / total, 1) * 100, outYear: Math.floor(t + years),
          danger: shown(years, 1) < 10     // compared as displayed ("about 10.0 years" is not red)
        };
      }
    };
  });

  const P = B.paris, base = p.at(P.base);
  const neededCh = shown(-P.cut * 100 * (year - P.base) / (P.target - P.base), 0);
  const actualCh = shown((rate / base - 1) * 100, 1);
  return {
    cum, rate, bars, lastYear: p.lastYear,
    /** Official years before this one, as [year, tonnes] @type {[number, number][]} */
    history: p.years.filter((y) => y < year).map((y) => [y, totalCo2[y]]),
    pace: { base, needed: base * (1 + neededCh / 100), actualCh, neededCh, verdict: verdict(actualCh, neededCh) }
  };
}
