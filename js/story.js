// @ts-check
/**
 * CO₂ Emissions Tracker: the story's picture. One little factory (a "dot" in the code) stands for one billion tonnes of CO₂, in every step: the ones we could
 * release after the Paris Agreement burn away year by year, then show who released the last published year's, then what a yearly
 * cut would save. The words are in index.html, the calculations in model.js; data-story-kit's startStory says which step
 * is being read. The canvas sleeps as soon as the dots have settled.
 */
import { fmt, isRtl, setText, t } from "data-story-kit";
import { stillToCome } from "./model.js";

/** @typedef {[number, number, number]} RGB */
/** @typedef {{ x: number, y: number, r: number, a: number, c: RGB }} Dot */
/** @typedef {{ label: string, dots: number }} Group */

/**
 * @typedef {object} StoryData  amounts in tonnes
 * @property {ReturnType<typeof import("./model.js").budgetModel>} m
 * @property {number} since   first year counted
 * @property {number} now     today, in fractional years
 * @property {Group[]} who    the last published year's dots, by country
 * @property {number} whoYear  that year
 */

const FREE = /** @type {RGB} */ ([255, 179, 71]);      // can still be released
const FLASH = /** @type {RGB} */ ([255, 244, 214]);    // being released right now
const ASH = /** @type {RGB} */ ([92, 84, 82]);         // already released
const COMING = /** @type {RGB} */ ([255, 95, 70]);     // will be released
const SAVED = /** @type {RGB} */ ([79, 209, 139]);     // never released
const YEARS = /** @type {RGB[]} */ ([[255, 224, 130], [255, 138, 61]]);   // one year, the next, and so on
const WHO = /** @type {RGB[]} */ ([[255, 107, 61], [92, 190, 255], [255, 214, 90], [190, 150, 255], [150, 165, 160]]);

const BURN_SECONDS = 7;   // time to replay the years since the Paris Agreement
/**
 * A little factory around 0, 0: two chimneys of the same height, each with smoke. (A single tall chimney over a jagged
 * roof looks like a raised finger when small.) Made on first use: the tests have no canvas.
 */
const factory = () => new Path2D("M-.9 .85 V.2 H-.72 L-.66 -.4 H-.3 L-.24 .2 H.1 L.16 -.4 H.52 L.58 .2 H.9 V.85 Z "
  + "M-.5 -.54 C-.78 -.7 -.52 -.95 -.16 -.95 C-.06 -.78 -.26 -.56 -.5 -.54 Z M.32 -.54 C.04 -.7 .3 -.95 .66 -.95 C.76 -.78 .56 -.56 .32 -.54 Z");

const LABEL = 21;         // height kept for a group's label

/**
 * Place groups of dots in rows, from the top, as large as fits the box.
 * @param {Group[]} groups
 * @param {number} w @param {number} h
 * @param {number} [largest]  most room given to one dot
 * @returns {{ size: number, dots: { x: number, y: number, group: number }[], labels: { text: string, y: number }[] }}
 */
export function layoutDots(groups, w, h, largest = 40) {
  const labelled = groups.filter((g) => g.label).length;
  const columns = (/** @type {number} */ size) => Math.max(1, Math.floor(w / size));
  const height = (/** @type {number} */ size) => labelled * LABEL + groups.reduce((s, g) => s + Math.ceil(g.dots / columns(size)) * size, 0);
  let size = largest;
  while (size > 2 && height(size) > h) size -= 0.25;
  const cols = columns(size), dots = [], labels = [];
  let y = 0;
  for (const [group, g] of groups.entries()) {
    if (g.label) { labels.push({ text: g.label, y: y + LABEL * 0.6 }); y += LABEL; }
    for (let i = 0; i < g.dots; i++) dots.push({ x: ((i % cols) + 0.5) * size, y: y + (Math.floor(i / cols) + 0.5) * size, group });
    y += Math.ceil(g.dots / cols) * size;
  }
  return { size, dots, labels };
}

/**
 * Draw the story's picture and return what the page can change in it.
 * @param {HTMLElement} picture  the .story-picture: a [data-pic-num], a [data-pic-note], a canvas and a .pic-key
 * @param {StoryData} data
 */
export function storyPicture(picture, { m, since, now, who, whoYear }) {
  const canvas = /** @type {HTMLCanvasElement} */ (picture.querySelector("canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const key = /** @type {HTMLElement} */ (picture.querySelector(".pic-key"));
  const num = picture.querySelector("[data-pic-num]"), note = picture.querySelector("[data-pic-note]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const billions = (/** @type {number} */ tonnes) => Math.round(tonnes / 1e9);

  const total = billions(m.bars[0].total), used = billions(m.bars[0].at(now).used);
  const usedAt = (/** @type {number} */ year) => Math.min(total, billions(m.cum(since, year)));
  // Every limit's extra room, so the last step can show them one under the other.
  const limits = m.bars.map((b, i) => ({ label: b.label, dots: billions(b.total) - (i ? billions(m.bars[i - 1].total) : 0) }));
  const all = limits.reduce((s, g) => s + g.dots, 0);

  /** @type {Dot[]} */
  const dots = Array.from({ length: all }, () => ({ x: 0, y: 0, r: 0, a: 0, c: [...FREE] }));
  /** @type {Dot[]} */ let goals = [];
  /** @type {{ text: string, y: number }[]} */ let labels = [];
  let step = "promise", answered = false, cut = 0;
  let year = since;                            // where the replay is
  let w = 0, h = 0, dpr = 1, frame = 0, last = 0;

  /** Where every dot should be, and in which colour, for the current step. */
  function aim() {
    /** @type {(i: number, group: number) => RGB} */ let colour = () => FREE;
    /** @type {Group[]} */ let groups = [{ label: "", dots: total }];
    if (step === "spent") {
      const gone = usedAt(year), glow = year < now ? 6 : 0;
      colour = (i) => (i < gone - glow ? ASH : i < gone ? FLASH : FREE);
    } else if (step === "guess") {
      colour = (i) => (i < used ? ASH : answered ? YEARS[Math.floor(((i - used) * 1e9) / m.rate) % 2] : FREE);
    } else if (step === "who") {
      groups = who;
      colour = (_, g) => WHO[g % WHO.length];
    } else if (step === "choose") {
      groups = limits;
      const end = used + stillToCome(m.rate, cut) / 1e9;
      colour = (i) => (i < used ? ASH : i < end ? COMING : SAVED);
    }
    const row = step === "who" ? w / Math.max(...groups.map((g) => g.dots)) - 0.1 : 40;   // a country stays on one line
    const L = layoutDots(groups, w, step === "choose" ? h - key.offsetHeight - 8 : h, Math.min(40, row));
    labels = L.labels;
    goals = dots.map((d, i) => {
      const p = L.dots[i];
      if (!p) return { ...d, r: 0, a: 0 };       // not part of this step: fades out where it is
      return { x: isRtl() ? w - p.x : p.x, y: p.y, r: L.size * 0.38, a: 1, c: colour(i, p.group) };
    });
    caption();
    if (!frame) frame = requestAnimationFrame(tick);
  }

  /** The number and the few words above the dots. */
  function caption() {
    if (step === "choose") return;   // hidden: the page shows the chosen cut right above its slider
    const left = total - (step === "promise" ? 0 : step === "spent" ? usedAt(year) : used);
    if (step === "who") {
      setText(num, fmt[0].format(who.reduce((s, g) => s + g.dots, 0)));
      setText(note, t("story.pic.year", { year: whoYear }));
    } else {
      setText(num, fmt[0].format(left));
      setText(note, step === "spent" ? t("story.pic.leftIn", { year: Math.floor(Math.min(year, now)) }) : t("story.pic.left"));
    }
  }

  /** @param {number} ts */
  function tick(ts) {
    const dt = last ? Math.min((ts - last) / 1000, 0.05) : 0;
    last = ts;
    frame = 0;
    if (!w || !h) { last = 0; return; }
    const replaying = step === "spent" && year < now;
    if (replaying) {
      year = reduce.matches ? now : Math.min(now, year + (dt * (now - since)) / BURN_SECONDS);
      aim();   // also asks for the next frame
    }
    const pull = reduce.matches ? 1 : 1 - Math.exp(-dt * 7);
    let moving = false;
    for (const [i, d] of dots.entries()) {
      const g = goals[i];
      moving ||= Math.abs(g.x - d.x) + Math.abs(g.y - d.y) + Math.abs(g.r - d.r) > 0.3 || Math.abs(g.a - d.a) > 0.01
        || Math.abs(g.c[0] - d.c[0]) + Math.abs(g.c[1] - d.c[1]) + Math.abs(g.c[2] - d.c[2]) > 4;
      d.x += (g.x - d.x) * pull; d.y += (g.y - d.y) * pull; d.r += (g.r - d.r) * pull; d.a += (g.a - d.a) * pull;
      for (const k of [0, 1, 2]) d.c[k] += (g.c[k] - d.c[k]) * pull;
    }
    paint();
    if (moving && !frame) frame = requestAnimationFrame(tick);
    if (!frame) last = 0;   // asleep: the next move starts its own clock
  }

  const shape = factory();

  function paint() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const d of dots) {
      if (d.a < 0.02 || d.r < 0.2) continue;
      ctx.globalAlpha = d.a;
      ctx.fillStyle = `rgb(${d.c.map(Math.round).join()})`;
      const size = d.r * 1.28 * dpr;
      ctx.setTransform(size, 0, 0, size, d.x * dpr, d.y * dpr);
      ctx.fill(shape);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e8efec";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = isRtl() ? "right" : "left";
    for (const l of labels) ctx.fillText(l.text, isRtl() ? w : 0, l.y);
  }

  new ResizeObserver(() => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (!w || !h) return;   // the story is closed
    aim();
    for (const [i, d] of dots.entries()) Object.assign(d, goals[i], { c: [...goals[i].c] });   // no flying dots after a resize
    paint();   // at once: resizing a canvas clears it
  }).observe(canvas);

  return {
    /** @param {string} name */
    show(name) {
      if (name === "spent") year = since;   // replay the years each time
      step = name;
      picture.dataset.show = name;
      aim();
    },
    /** Colour the dots that are left by year: the answer to the guess. */
    reveal() { answered = true; aim(); },
    /** @param {number} yearly  0.05 = 5% less every year */
    setCut(yearly) { cut = yearly; aim(); }
  };
}
