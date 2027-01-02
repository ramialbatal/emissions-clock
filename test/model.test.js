// Unit tests for the CO₂ Emissions Tracker model. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetModel, outlookProjection, stillToCome, yearsUntilUsed } from "../js/model.js";
import CFG from "../js/config.js";

const close = (a, b, eps = 1) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);
const G = 1e9;

// Hand-checkable series: 1, 2, 3, ... Gt from 2014, so every year differs.
const rising = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [2014 + i, (i + 1) * G]));  // 2025 = 12 Gt
const LEVEL = { total: 0, year: 2026 };   // no change projected
const B = { ...CFG.budget, since: 2016, from: 2027, thresholds: [{ label: "1.5°C", gt: 150 }, { label: "2°C", gt: 1035 }],
  paris: { base: 2019, target: 2030, cut: 0.48 } };

test("budgetModel: cumulative emissions sum the right years, including the projected one and mid-year starts", () => {
  const m = budgetModel(rising, B, { total: 0.1, year: 2026 }, 2026);
  assert.ok(m.history.length > 0 && m.history.every(([y, v]) => y < 2026 && v === rising[y]));   // official years only
  const y2026 = 12 * 1.1 * G;   // the projected change for 2026: +10%
  assert.ok(Math.abs(m.rate - y2026) < 1, "rate is this year's projection");
  close(m.cum(2016, 2018), (3 + 4) * G);                          // 2016 and 2017 only
  close(m.cum(2024, 2026.5), (11 + 12) * G + 0.5 * y2026);       // two full years plus half of the projected one
  close(m.cum(2016.5, 2017.5), 0.5 * 3 * G + 0.5 * 4 * G);       // mid-year start and end
  close(m.cum(2027, 2026.5), -0.5 * y2026);                       // negative when t is before the start
});

test("budgetModel: bars count the budget from 1 January of `from`", () => {
  const flat = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [2014 + i, 40 * G]));
  const b15 = budgetModel(flat, B, LEVEL, 2026).bars[0];
  close(b15.total, 150 * G + 11 * 40 * G);                        // used 2016..2026 plus the published budget
  const mid = b15.at(2026.5);
  close(mid.left, 150 * G + 0.5 * 40 * G);                        // half of 2026 still to come before 1 January 2027
  close(mid.years, (150 + 20) / 40, 1e-9);
  assert.equal(mid.outYear, Math.floor(2026.5 + mid.years));
  assert.equal(mid.danger, true);
  assert.equal(b15.at(2040).left, 0);                             // never negative
});

test("budgetModel: danger compares years as displayed", () => {
  const flat = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [2014 + i, 40 * G]));
  // pick a budget leaving exactly 9.96 years at 2026.5: shown as "10.0", so not red
  const left = 9.96 * 40;
  const bar = budgetModel(flat, { ...B, thresholds: [{ label: "x", gt: left - 20 }] }, LEVEL, 2026).bars[0];
  assert.equal(bar.at(2026.5).danger, false);
});

test("budgetModel: Paris pace check uses the shared verdict words, compared as displayed", () => {
  const flat = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [2014 + i, 40 * G]));
  const m = budgetModel(flat, B, LEVEL, 2026);
  assert.equal(m.pace.neededCh, -31);                             // -48 * 7 / 11 = -30.5, shown as -31
  assert.equal(m.pace.actualCh, 0);
  assert.equal(m.pace.verdict.text, "Off track");                 // flat: not cutting, but not rising either
  const up = { ...flat, 2025: 42 * G };
  assert.equal(budgetModel(up, B, LEVEL, 2026).pace.verdict.text, "Going backwards");
  const falling = Object.fromEntries(Object.entries(flat).map(([y, v]) => [y, Number(y) >= 2020 ? v * (1 - 0.06 * (Number(y) - 2019)) : v]));
  assert.equal(budgetModel(falling, B, LEVEL, 2025).pace.verdict.text, "On track");
});

test("outlookProjection: the projected change once, then level, and not at all once that year is published", () => {
  const s = { 2024: 10 * G, 2025: 20 * G };
  const p = outlookProjection(s, -0.1, 2026, 2027);
  close(p.annual, 18 * G);
  close(p.at(2026), 18 * G);
  assert.equal(p.at(2024), 10 * G);
  assert.deepEqual([p.lastYear, p.growth], [2025, 1]);            // the last published change is still shown
  assert.equal(outlookProjection({ ...s, 2026: 21 * G }, -0.1, 2026, 2027).annual, 21 * G);
});

test("yearsUntilUsed: a steady rate, a yearly cut, and a cut that is enough", () => {
  assert.equal(yearsUntilUsed(120, 40, 0), 3);
  assert.equal(yearsUntilUsed(0, 40, 0.1), 0);
  assert.equal(stillToCome(40, 0), Infinity);
  close(stillToCome(40, 0.5), 40 / Math.LN2, 1e-9);              // halving every year: 57.7 in all
  close(yearsUntilUsed(20 / Math.LN2, 40, 0.5), 1, 1e-9);        // the first year of halving releases half of what follows
  assert.equal(yearsUntilUsed(58, 40, 0.5), Infinity);           // 58 is more than will ever be released
  assert.ok(yearsUntilUsed(57, 40, 0.5) < 10);
});
