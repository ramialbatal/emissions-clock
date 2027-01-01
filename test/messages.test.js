// Unit tests for the plain-language messages. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { co2Headline, methaneHeadline, budgetStatus, paceStatus, trendBadge, guessComment, cutResult } from "../js/messages.js";

test("co2Headline: one clear answer per pace verdict", () => {
  assert.equal(co2Headline("backwards").tone, "bad");
  assert.equal(co2Headline("backwards").title, "We're heading the wrong way");
  assert.equal(co2Headline("offTrack").tone, "warn");
  assert.equal(co2Headline("close").title, "Almost on track");
  assert.equal(co2Headline("onTrack").tone, "ok");
});

test("methaneHeadline follows the trend as displayed", () => {
  assert.equal(methaneHeadline(0.012).tone, "bad");
  assert.equal(methaneHeadline(-0.012).tone, "ok");
  assert.equal(methaneHeadline(0.0004).title, "Methane isn't falling yet");   // +0.04% shows as 0.0%
});

test("budgetStatus: colour and words from the years left", () => {
  assert.deepEqual([budgetStatus(3.5).tone, budgetStatus(3.5).title, budgetStatus(3.5).text],
    ["bad", "Almost used up", "About 3.5 years left at today's pace"]);
  assert.equal(budgetStatus(11.8).title, "Running out");
  assert.equal(budgetStatus(23.7).title, "Some room left");
  assert.equal(budgetStatus(0).title, "Used up");
  assert.equal(budgetStatus(4.96).title, "Running out");                     // shows as 5.0 years, so not "almost"
});

test("paceStatus says what should have happened and what did", () => {
  const m = paceStatus("backwards", 2.8, -31, 2019);
  assert.equal(m.tone, "bad");
  assert.equal(m.title, "No, still rising");
  assert.equal(m.text, "They should be 31% lower than in 2019 by now. They're 2.8% higher.");
  assert.equal(paceStatus("offTrack", -4, -31, 2019).text, "They should be 31% lower than in 2019 by now. They're 4.0% lower.");
  assert.equal(paceStatus("onTrack", -35, -31, 2019).title, "Yes, fast enough");
});

test("trendBadge: rising is bad, falling is good, as displayed", () => {
  assert.deepEqual(trendBadge(0.02), { tone: "bad", label: "▲ Rising" });
  assert.deepEqual(trendBadge(-0.02), { tone: "ok", label: "▼ Falling" });
  assert.deepEqual(trendBadge(0.0004), { tone: "warn", label: "● Steady" });
  assert.deepEqual(trendBadge(null), { tone: "", label: "" });
});

test("guessComment: close within a year, compared with the answer as displayed", () => {
  assert.equal(guessComment(3, 3.44), "Very close!");
  assert.equal(guessComment(15, 3.44), "Sadly, it is sooner.");
  assert.equal(guessComment(2, 3.44), "It is a little longer than that.");
  assert.equal(guessComment(4, 2.96), "Very close!");   // shown as 3.0
});

test("cutResult: one result, from passing every limit to keeping the lowest", () => {
  const at = (/** @type {number[]} */ ...years) => cutResult(years.map((y, i) => ({ label: ["1.5°C", "1.7°C", "2°C"][i], years: y, uncut: [3.4, 11.9, 24][i] })), 2026.9);
  const never = Infinity;
  assert.deepEqual([at(3.4, 11.9, 24).tone, at(3.4, 11.9, 24).title], ["bad", "We pass 2°C around 2050"]);
  assert.equal(at(3.4, 11.9, 24).text, "Every cut pushes this date back.");
  assert.equal(at(3.6, 14.5, 42).text, "That is 18 years later than with no cuts. Cut more to avoid it.");
  const mid = at(3.4, 20.5, never);
  assert.deepEqual([mid.tone, mid.title, mid.text], ["warn", "We could stay below 2°C", "But we would pass 1.7°C around 2047."]);
  assert.deepEqual([at(never, never, never).tone, at(never, never, never).title], ["ok", "We could stay below 1.5°C"]);
});
