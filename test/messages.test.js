// Unit tests for the plain-language messages. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { co2Headline, methaneHeadline, paceStatus, trendBadge, guessComment, cutResult } from "../js/messages.js";

test("co2Headline: one clear answer per pace verdict", () => {
  assert.equal(co2Headline("backwards", 2019).tone, "bad");
  assert.equal(co2Headline("backwards", 2019).title, "Not falling yet");
  assert.match(co2Headline("backwards", 2019).text ?? "", /than in 2019/);
  assert.equal(co2Headline("offTrack", 2019).tone, "warn");
  assert.equal(co2Headline("close", 2019).title, "Almost on track");
  assert.equal(co2Headline("onTrack", 2019).tone, "ok");
});

test("methaneHeadline follows the trend as displayed", () => {
  assert.equal(methaneHeadline(0.012).tone, "bad");
  assert.equal(methaneHeadline(-0.012).tone, "ok");
  assert.equal(methaneHeadline(0.0004).title, "Methane isn't falling");   // +0.04% shows as 0.0%
});

test("paceStatus says what should have happened and what did", () => {
  const m = paceStatus("backwards", 2.8, -31, 2019, "1.5°C");
  assert.equal(m.tone, "bad");
  assert.equal(m.title, "No, emissions are not falling yet");
  assert.equal(m.text, "To keep 1.5°C within reach, they should be 31% lower than in 2019 by now. We estimate they are 2.8% higher.");
  assert.equal(paceStatus("offTrack", -4, -31, 2019, "1.5°C").text, "To keep 1.5°C within reach, they should be 31% lower than in 2019 by now. We estimate they are 4.0% lower.");
  assert.equal(paceStatus("onTrack", -35, -31, 2019, "1.5°C").title, "Yes, fast enough");
});

test("trendBadge: rising is bad, falling is good, as displayed", () => {
  assert.deepEqual(trendBadge(0.02, 2025), { tone: "bad", label: "▲ Rising in 2025" });
  assert.deepEqual(trendBadge(-0.02, 2025), { tone: "ok", label: "▼ Falling in 2025" });
  assert.deepEqual(trendBadge(0.0004, 2025), { tone: "warn", label: "● Steady in 2025" });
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
  assert.equal(at(3.6, 14.5, 42).text, "With no cuts, it would be around 2050. Cut more to avoid it.");
  assert.equal(at(3.6, 14.5, 42).title, "We pass 2°C around 2070");     // 2068: too far away to be exact
  const close = at(3.7, 15, 76.5);     // 2103: too close to call
  assert.deepEqual([close.tone, close.title, close.text], ["warn", "We end up at about 2°C", "By 2100 we would release very little, but every year until then adds up."]);
  assert.equal(at(3.5, 80, never).text, "We would end up at about 1.7°C.");
  const mid = at(3.4, 20.5, never);
  assert.deepEqual([mid.tone, mid.title, mid.text], ["warn", "We could stay below 2°C", "But we would pass 1.7°C around 2047."]);
  assert.deepEqual([at(never, never, never).tone, at(never, never, never).title], ["ok", "We could stay below 1.5°C"]);
});
