// The story's picture: every dot is placed, inside the box. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutDots } from "../js/story.js";

test("layoutDots: places every dot of every group inside the box, one group under the other", () => {
  for (const [w, h] of [[320, 230], [600, 560]]) {
    const L = layoutDots([{ label: "1.5°C", dots: 611 }, { label: "2°C", dots: 885 }], w, h);
    assert.equal(L.dots.length, 1496);
    assert.equal(L.labels.length, 2);
    for (const d of L.dots) assert.ok(d.x > 0 && d.x < w && d.y > 0 && d.y < h, `${d.x}, ${d.y} is outside ${w} x ${h}`);
    assert.ok(L.dots[610].y < L.labels[1].y && L.labels[1].y < L.dots[611].y);
  }
});
