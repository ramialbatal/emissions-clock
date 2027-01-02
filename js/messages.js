// @ts-check
/**
 * CO₂ Emissions Tracker: the plain-language messages shown to visitors. Pure functions, unit tested.
 * Every message has a tone ("ok", "warn" or "bad": green, amber or red), a short title and, where useful, one
 * sentence. Keep them short, concrete and free of jargon; numbers and method details belong behind "More".
 */
import { farYear, shown, shownSign, fmt, pct, message, t, addStrings, isRtl } from "data-story-kit";
import en from "./i18n/en.js";

addStrings("en", en);   // the English words; app.js adds the visitor's language on top

/** @typedef {import("data-story-kit").Tone} Tone */
/** @typedef {import("data-story-kit").Message} Message */
/** @typedef {import("data-story-kit").Verdict["key"]} PaceKey  "onTrack", "close", "offTrack" or "backwards" */

/**
 * The one-line answer at the top of the CO₂ view, from the Paris pace verdict.
 * @param {PaceKey} pace  verdict key from the model
 * @param {number} year  the base year we compare with
 * @returns {Message}
 */
export function co2Headline(pace, year) {
  const k = pace === "onTrack" || pace === "close" || pace === "offTrack" ? pace : "backwards";
  const tone = k === "onTrack" ? "ok" : k === "backwards" ? "bad" : "warn";
  return message(tone, t(`msg.co2.${k}.t`), t(`msg.co2.${k}.x`, { year }));
}

/**
 * The one-line answer at the top of the methane view, from the world's yearly trend.
 * @param {number} growth  yearly change (0.01 = +1%)
 * @returns {Message}
 */
export function methaneHeadline(growth) {
  const s = shownSign(growth * 100, 1);
  const [tone, k] = s < 0 ? ["ok", "down"] : s === 0 ? ["warn", "flat"] : ["bad", "up"];
  return message(/** @type {Tone} */ (tone), t(`msg.ch4.${k}.t`), t(`msg.ch4.${k}.x`));
}

/**
 * "Are emissions falling fast enough?", from the Paris pace check.
 * @param {PaceKey} pace      verdict key from the model
 * @param {number} actualCh   change since the base year, % as displayed (2.8 = 2.8% higher)
 * @param {number} neededCh   where it should be by now, % as displayed (-31 = 31% lower)
 * @param {number} baseYear
 * @param {string} limit      the warming limit, e.g. "1.5°C"
 * @returns {Message}
 */
export function paceStatus(pace, actualCh, neededCh, baseYear, limit) {
  const should = t("msg.pace.should", { pct: pct(Math.abs(neededCh), 0), year: baseYear, limit });
  const actual = actualCh > 0 ? t("msg.pace.higher", { pct: pct(actualCh, 1) })
    : actualCh < 0 ? t("msg.pace.lower", { pct: pct(-actualCh, 1) }) : t("msg.pace.same");
  const text = `${should} ${actual}`;
  const k = pace === "onTrack" || pace === "close" || pace === "offTrack" ? pace : "backwards";
  const tone = k === "onTrack" ? "ok" : k === "backwards" ? "bad" : "warn";
  return message(tone, t(`msg.pace.${k}`), text);
}

/**
 * A country's direction, for the badge on its card: rising emissions are bad, falling are good.
 * @param {number | null} growth  yearly change (0.01 = +1%), or null when unknown
 * @param {number} [year]  the last published year, which that change is about
 * @returns {{ tone: Tone | "", label: string }}
 */
export function trendBadge(growth, year = 0) {
  if (growth == null) return { tone: "", label: "" };
  const s = shownSign(growth * 100, 1);
  return s > 0 ? { tone: "bad", label: t("msg.badge.up", { year }) } : s < 0 ? { tone: "ok", label: t("msg.badge.down", { year }) } : { tone: "warn", label: t("msg.badge.flat", { year }) };
}

/**
 * What we say about the visitor's guess of how many years the 1.5°C budget lasts.
 * @param {number} guess  whole years
 * @param {number} years  the answer, from the model
 */
export function guessComment(guess, years) {
  const gap = guess - shown(years, 1);
  return t(Math.abs(gap) <= 1 ? "msg.guess.close" : gap > 0 ? "msg.guess.sooner" : "msg.guess.later");
}

/**
 * Where warming ends up with a yearly cut: the lowest limit the world could stay below, and the one it would pass.
 * @param {{ label: string, years: number, uncut: number }[]} limits  lowest first; years until each budget is used up
 *   with the yearly cut (Infinity: never) and with no cuts
 * @param {number} now  today, in fractional years
 * @returns {Message}
 */
export function cutResult(limits, now) {
  const kept = limits.findIndex((l) => !Number.isFinite(l.years));
  const passed = limits[(kept < 0 ? limits.length : kept) - 1];
  // Keeps "1.5°C" in order inside Arabic text
  const name = (/** @type {{ label: string }} */ l) => (isRtl() ? `\u2066${l.label}\u2069` : l.label);
  // Nobody can give the exact year of something decades away, so it is rounded. A limit passed only after 2100 is passed
  // by a hair, with yearly emissions close to zero: far too close to call, so we say "about" that limit, not that we pass it.
  const soft = (/** @type {number} */ years) => farYear(Math.floor(now + years), now);
  const far = passed && soft(passed.years), when = passed && { limit: name(passed), year: far.year };
  if (kept < 0) {
    if (far.late) return message("warn", t("msg.cut.about", when), t("msg.cut.lasts"));
    const uncut = soft(passed.uncut).year;   // compare the years as displayed, so the card adds up
    return message("bad", t("msg.cut.passes", when), when.year > uncut ? t("msg.cut.later", { year: uncut }) : t("msg.cut.start"));
  }
  const title = t("msg.cut.below", { limit: name(limits[kept]) });
  return kept === 0 ? message("ok", title, t("msg.cut.promise")) : message("warn", title, t(far.late ? "msg.cut.butAbout" : "msg.cut.but", when));
}
