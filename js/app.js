// @ts-check
/**
 * CO₂ Emissions Tracker: loads the data, renders the page and runs the live counters.
 * Calculations live in model.js (pure, tested); settings in config.js.
 *
 * The picture behind the header is in scene.js.
 *
 * Sections: Data · Rendering helpers · Page (render) · Carbon budget · Story · Boot and gas switching.
 */
import * as C from "data-story-kit";
import CFG from "./config.js";
import actions from "./actions.js";
import sources from "./sources.js";
import { budgetModel, outlookProjection, yearsUntilUsed } from "./model.js";
import { co2Headline, methaneHeadline, paceStatus, trendBadge, guessComment, cutResult } from "./messages.js";
import { emissionsScene } from "./scene.js";
import { storyPicture } from "./story.js";

const { YEAR, fmt, setText, escapeHtml, t } = C;
/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @typedef {keyof typeof CFG.gases} GasKey */
/** @typedef {import("./config.js").Gas} Gas */

const codes = [CFG.world, ...CFG.countries.map((c) => c.code)];

// ---- Data ------------------------------------------------------------------------
/**
 * OWID chart URL for some countries. These single-column charts are safe to filter in the URL
 * (see data-story-kit's lessons learned about multi-column charts); rows are still filtered by code.
 * @param {string} slug @param {string[]} codeList @param {number} from
 */
function chartUrl(slug, codeList, from) {
  const q = new URLSearchParams({ v: "1", csvType: "filtered", useColumnShortNames: "true", tab: "chart", time: `${from}..latest` });
  return `${CFG.apiBase}${slug}.csv?${q}&country=~${codeList.join("~")}`;   // "~" must not be percent-encoded
}

/**
 * @typedef {{ total: Record<string, C.Series>, perCap: Record<string, C.Series>, names: Record<string, string>, fetchedAt: Date }} GasData
 */
/** @type {Partial<Record<GasKey, () => Promise<GasData>>>} */
const loaders = {};
/** Gases whose data has loaded successfully (their views can switch without a spinner). */
const loaded = new Set();

/** @param {GasKey} key */
function loadGas(key) {
  return (loaders[key] ||= C.once(async () => {
    const gas = CFG.gases[key];
    const [totalRows, pcRows] = await Promise.all([
      C.fetchCsv(chartUrl(gas.total.chart, codes, CFG.historyFrom)),
      C.fetchCsv(chartUrl(gas.perCapita.chart, codes, CFG.historyFrom))
    ]);
    const cols = { code: "code", year: "year", wanted: codes };
    const total = C.seriesByCode(totalRows, { ...cols, value: gas.total.column });
    if (!total[CFG.world]) throw new Error("World total missing from response");
    const missing = CFG.countries.filter((c) => !total[c.code]).map((c) => c.code);
    if (missing.length) console.warn("No emissions data for:", missing.join(", "));
    return {
      total,
      perCap: C.seriesByCode(pcRows, { ...cols, value: gas.perCapita.column }),
      names: C.namesByCode(totalRows, { code: "code", name: "entity", wanted: codes }),
      fetchedAt: new Date()
    };
  }))();
}

// Total CO2 including land use, for the carbon budget bars. Optional: if it fails, the section stays hidden.
const loadBudget = C.once(async () => {
  const B = CFG.budget;
  const rows = await C.fetchCsv(chartUrl(B.chart, [CFG.world], B.since - 3));
  const series = C.seriesByCode(rows, { code: "code", year: "year", value: B.column, wanted: [CFG.world] })[CFG.world];
  if (!series) throw new Error("No total CO2 series");
  return series;
});

// ---- Rendering helpers ---------------------------------------------------------------
/**
 * This year's emissions of a place. CO₂: the change scientists project, then level. Methane: its latest trend.
 * @param {GasKey} key @param {C.Series} series @param {{ code: string, partOf?: string }} [country]  none: the world
 */
function estimate(key, series, country) {
  if (key === "ch4") return C.project(series, CFG.trendYears, CFG.maxGrowth);
  const { year, world, rest, countries } = CFG.outlook;
  const change = !country ? world : countries[country.code] ?? (country.partOf === "EU" ? countries.OWID_EU27 : rest);
  return outlookProjection(series, change, year);
}

/** @param {number} annual tonnes per year */
const perSecond = (annual) => annual / C.SEC_PER_YEAR;

/** 12.42 Gt / 573 Mt / 48.2 Mt: keeps small methane figures readable. @param {number} t tonnes */
function mass(t) {
  if (Math.abs(t) >= 1e9) return fmt[2].format(t / 1e9) + " Gt";
  return (Math.abs(t) >= 1e8 ? fmt[0] : fmt[1]).format(t / 1e6) + " Mt";
}

/** For emissions, down is good. @param {number} x @param {number} d decimals shown */
const goodBadClass = (x, d) => C.changeClass(x, d, "down");

/** @param {C.Projection} e @param {string} name */
function sparkFor(e, name) {
  const vals = e.years.map((y) => e.series[y]);
  const first = e.years[0], last = e.years[e.years.length - 1];
  const change = (vals[vals.length - 1] / vals[0] - 1) * 100;
  return C.sparkline(e.years, vals, {
    caption: `${first}-${String(last).slice(2)}`, change, changeText: C.signedPct(change, 0), good: "down",
    label: t("a.spark", { name, first, last, change: C.signedPct(change, 0) })
  });
}

/** @param {C.Projection} e */
function historyTable(e) {
  const rows = e.years.slice().reverse().map((y) => {
    const prev = e.series[y - 1];
    const ch = prev ? (e.series[y] / prev - 1) * 100 : null;
    return `<tr><th>${y}</th><td>${mass(e.series[y])}</td><td class="${ch == null ? "" : goodBadClass(ch, 1)}">${
      ch == null ? "" : C.signedPct(ch, 1)}</td></tr>`;
  }).join("");
  return `<div class="history" hidden><table><caption>${t("a.history")}</caption>${rows}</table></div>`;
}


// ---- The answer at the top --------------------------------------------------------------
/** Pace verdict from the carbon budget model, once it has loaded (the CO₂ answer depends on it). */
/** @type {import("data-story-kit").Verdict["key"]} */
let paceKey = "";

const showAnswer = C.showAnswer;

/**
 * The answer for the current view. CO₂: from the Paris pace check (or, until the budget data arrives, from the
 * world's yearly trend). Methane: from the world's yearly trend.
 * @param {GasKey} key @param {number} worldGrowth
 */
function answerFor(key, worldGrowth) {
  if (key === "ch4") return methaneHeadline(worldGrowth);
  return co2Headline(paceKey || (C.shownSign(worldGrowth * 100, 1) > 0 ? "backwards" : "offTrack"), CFG.budget.paris.base);
}

// ---- Page ------------------------------------------------------------------------------
const T0 = Date.now();   // page-open time, shared by both gases

/** @type {ReturnType<typeof budgetModel> | null} */
let budget = null;   // once the budget data arrives

/** The goal's limit, "1.5°C", kept in order inside Arabic text */
const limitName = () => (C.isRtl() ? `\u2066${CFG.budget.thresholds[0].label}\u2069` : CFG.budget.thresholds[0].label);

/**
 * The picture in the answer. CO₂: every year's emissions and the path needed for 1.5°C. Methane: its own line.
 * @param {GasKey} key @param {C.Series} series  the world's emissions of this gas
 */
function answerChart(key, series) {
  const from = CFG.chartFrom, P = CFG.budget.paris;
  if (key === "co2") {
    if (!budget) return "";
    return C.promiseChart({ from, to: P.target, now: budget.lastYear, goal: t("a.chartGoal", { limit: limitName() }),
      real: budget.history.filter(([y]) => y >= from),
      promise: [[P.base, budget.pace.base], [P.target, budget.pace.base * (1 - P.cut)]] });
  }
  const years = Object.keys(series).map(Number).filter((y) => y >= from);
  return C.promiseChart({ from, to: years[years.length - 1], real: years.map((y) => [y, series[y]]) });
}

/** @param {GasData} data @param {GasKey} gasKey */
function render(data, gasKey) {
  const gas = CFG.gases[gasKey];
  const world = estimate(gasKey, data.total[CFG.world]);
  const wRate = perSecond(world.annual);

  const entries = CFG.countries.filter((c) => data.total[c.code]).map((c) => {
    const e = estimate(gasKey, data.total[c.code], c);
    const pcs = data.perCap[c.code];
    return { ...c, ...e, name: C.regionName(C.flagRegion(c.flag), c.name || data.names[c.code] || c.code), perCap: pcs?.[e.lastYear] ?? null, rest: false, hasSeries: true };
  });
  const row = C.restOfWorld(world, entries);
  const all = [...entries, { code: "ROW", flag: "🌐", name: t("a.rest"), rest: true, partOf: undefined, hasSeries: false,
    ...row, growth: null, perCap: null }];

  C.fill("latest", world.lastYear);
  C.fill("first", world.years[0]);
  C.fill("trend-from", world.trendFrom);
  showAnswer(answerFor(/** @type {GasKey} */ (document.body.dataset.gas ?? CFG.defaultGas), world.growth), answerChart(gasKey, data.total[CFG.world]));
  $("world-rate").textContent = fmt[0].format(wRate);
  $("world-cars").textContent = fmt[0].format(wRate / CFG.carTonnes);
  $("world-annual").textContent = fmt[2].format(world.annual / 1e9);
  $("world-official").textContent = fmt[2].format(world.lastValue / 1e9);
  $("world-growth").textContent = C.signedPct(world.growth * 100, 1);

  const grid = $("grid");
  grid.innerHTML = "";
  const cards = all.map((e) => {
    const share = (e.annual / world.annual) * 100;
    const el = document.createElement("article");
    el.className = "card" + (e.rest ? " rest" : "");
    const badge = trendBadge(e.growth, e.lastYear);
    el.innerHTML = `
      <header>
        <span class="flag" aria-hidden="true">${e.flag}</span>
        <h3>${escapeHtml(e.name)}</h3>
        ${e.partOf ? `<span class="tag">${escapeHtml(t("a.partOf", { name: C.regionName(e.partOf, e.partOf) }))}</span>` : ""}
        ${C.badge(badge.tone, badge.label)}
      </header>
      <div class="ytd"><span class="num">0</span> <small>${t("a.tonnesIn", { year: YEAR })}</small></div>
      <div class="bar" title="${escapeHtml(t("a.shareTitle", { pct: C.pct(share, 1) }))}"><i style="width:${Math.min(Math.max(share, 0), 100)}%"></i></div>
      <p class="share">${escapeHtml(t("a.share", { pct: C.pct(share, 0), gas: C.tOr(`gas.${gasKey}.inText`, gas.inText) }))}</p>
      <details class="more-info">
        <summary>${t("a.more")}</summary>
        ${e.hasSeries ? sparkFor(/** @type {C.Projection} */ (e), e.name) : ""}
        <dl>
          <div><dt>${t("a.perSecond")}</dt><dd>${(perSecond(e.annual) < 10 ? fmt[1] : fmt[0]).format(perSecond(e.annual))} t</dd></div>
          <div><dt>${t("a.perPerson")}</dt><dd>${e.perCap != null ? fmt[1].format(e.perCap) + " t" : t("a.na")}</dd></div>
          <div><dt>${t("a.official", { year: e.lastYear })}</dt><dd>${mass(e.lastValue)}</dd></div>
          <div><dt>${t("a.expected", { year: YEAR })}</dt><dd>${mass(e.annual)}</dd></div>
          <div><dt>${t("a.change")}</dt><dd class="${e.growth == null ? "" : goodBadClass(e.growth * 100, 1)}">${C.trendText(e.growth)}</dd></div>
          <div><dt>${t("a.since")}</dt><dd class="since">0 t</dd></div>
        </dl>
        ${e.hasSeries ? `<button type="button" class="more" aria-expanded="false">${t("core.yearly")} <span aria-hidden="true">▾</span></button>${historyTable(/** @type {C.Projection} */ (e))}` : ""}
      </details>`;
    C.wireHistory(el);
    grid.appendChild(el);
    return { e, el, num: el.querySelector(".num"), since: el.querySelector(".since"), rate: perSecond(e.annual) };
  });

  const sortSel = /** @type {HTMLSelectElement} */ ($("sort"));
  /** @type {Record<string, (c: typeof cards[number]) => number | string>} */
  const keys = {
    total: (c) => c.e.annual,
    percap: (c) => c.e.perCap ?? NaN,
    growth: (c) => c.e.growth ?? NaN,
    name: (c) => c.e.name
  };
  const sortCards = () => C.sortInto(grid, cards, keys[sortSel.value]);
  sortSel.onchange = sortCards;
  sortCards();

  // Show the first few countries; the rest behind one button, so the page stays short.
  C.wireShowAll(grid, $("show-all"), cards.length);

  C.startTicker((now) => {
    const frac = C.yearFraction(now), elapsed = (now - T0) / 1000;
    setText($("world-num"), C.digits(fmt[0].format(world.annual * frac)), true);
    setText($("world-since"), fmt[0].format(wRate * elapsed));
    setText($("world-pct"), fmt[2].format(frac * 100));
    $("world-bar").style.width = frac * 100 + "%";
    for (const c of cards) {
      setText(c.num, fmt[0].format(c.e.annual * frac));
      setText(c.since, fmt[0].format(c.rate * elapsed) + " t");
    }
    budgetTick?.(C.tYears(now));
  });
}

// ---- Carbon budget section -------------------------------------------------------------
/** @type {((t: number) => void) | null} */
let budgetTick = null;

/** @param {C.Series} series */
function renderBudget(series) {
  const B = CFG.budget;
  const m = budgetModel(series, B, CFG.outlook);
  $("budget-bars").innerHTML = m.bars.map((b) => `
    <div class="goal-row">
      <div class="goal-top"><b>${escapeHtml(b.label)}</b><span class="goal-num">0</span> <span class="goal-unit">${t("a.tLeft")}</span>
        <span class="goal-side"></span></div>
      <div class="goal-bar"><i></i></div>
      <p class="goal-note"></p>
    </div>`).join("");
  const rows = [...$("budget-bars").querySelectorAll(".goal-row")].map((el) => ({
    el, num: el.querySelector(".goal-num"), side: el.querySelector(".goal-side"), note: el.querySelector(".goal-note"),
    bar: /** @type {HTMLElement} */ (el.querySelector(".goal-bar > i"))
  }));

  const P = B.paris, pace = m.pace;
  C.fill("bud-since", B.since);
  C.fill("bud-from", B.from);
  C.fill("bud-source", B.source);
  document.querySelectorAll("[data-bud-source]").forEach((el) => { if (el instanceof HTMLAnchorElement) el.href = B.sourceUrl; });
  C.fill("paris-base", P.base);
  C.fill("paris-target", P.target);
  $("pace-target").textContent = C.pct(P.cut * 100, 0);
  $("pace-needed").textContent = C.pct(Math.abs(pace.neededCh), 0);
  $("pace-actual").textContent = C.signedPct(pace.actualCh, 1);
  C.showVerdict($("pace-verdict"), pace.verdict);
  renderStatusCards(m);
  paceKey = pace.verdict.key;
  budget = m;
  if (document.body.dataset.gas === "co2") showAnswer(co2Headline(paceKey, P.base), answerChart("co2", series));
  const span = Math.max(pace.base * 1.15, m.rate);
  $("pace-bar-actual").style.width = (m.rate / span) * 100 + "%";
  $("pace-bar-needed").style.insetInlineStart = (pace.needed / span) * 100 + "%";   // mirrors in right-to-left pages
  $("budget").hidden = false;

  /** @param {number} ty  time in fractional years */
  return (ty) => m.bars.forEach((b, i) => {
    const s = b.at(ty), r = rows[i];
    setText(r.num, fmt[0].format(s.left));                 // tonnes: the number that visibly ticks
    setText(r.side, t("a.used", { pct: C.pct(s.pct, 3) }));
    r.bar.style.width = s.pct + "%";
    setText(r.note, s.left <= 0 ? t("a.usedUp") : t("a.runsOut", { years: fmt[1].format(s.years), year: s.outYear }));
    r.el.classList.toggle("danger", s.danger);
  });
}

/**
 * The card under "Are we on track for the 1.5°C goal?": are emissions falling fast enough? The story tells how long each
 * warming limit's budget lasts, so that is not repeated here; the bars sit under "More about this goal".
 * @param {ReturnType<typeof budgetModel>} m
 */
function renderStatusCards(m) {
  const pace = m.pace, limit = m.bars[0].label;
  $("status-cards").innerHTML = C.statusCard({ label: t("a.goalLabel", { limit }),
    msg: paceStatus(pace.verdict.key, pace.actualCh, pace.neededCh, CFG.budget.paris.base, limit) });
}

/** Load the budget section (again, after a failure); does nothing once it is showing. */
function startBudget() {
  if (budgetTick) return;
  loadBudget().then((series) => { budgetTick = renderBudget(series); })
    .catch((err) => console.error("Carbon budget data unavailable:", err));
}

// ---- The story ----------------------------------------------------------------------------
/** The story needs the carbon budget and the countries' CO₂; without either it stays hidden. Runs once. */
const startStory = C.once(async () => {
  const [series, data] = await Promise.all([loadBudget(), loadGas("co2")]);
  const m = budgetModel(series, CFG.budget, CFG.outlook);
  const now = C.tYears(), first = m.bars[0].at(now);
  const dots = (/** @type {number} */ tonnes) => Math.round(tonnes / 1e9);

  // The dots of the last published year: the four largest and everyone else
  const annual = (/** @type {{ code: string, partOf?: string } | undefined} */ c) => dots(estimate("co2", data.total[c ? c.code : CFG.world], c).lastValue);
  const largest = CFG.countries.filter((c) => data.total[c.code] && !c.partOf)
    .map((c) => ({ label: C.regionName(C.flagRegion(c.flag), c.name || data.names[c.code] || c.code), dots: annual(c) }))
    .sort((a, b) => b.dots - a.dots).slice(0, 4);
  const rest = annual(undefined) - largest.reduce((s, g) => s + g.dots, 0);
  const who = [...largest, { label: t("story.everyone"), dots: rest }].map((g) => ({ ...g, label: `${g.label}: ${g.dots}` }));

  const perPerson = (/** @type {string} */ code) => { const s = data.perCap[code]; return s[Math.max(...Object.keys(s).map(Number))]; };
  const world = data.total[CFG.world];
  const whoYear = Math.max(...Object.keys(world).map(Number));
  C.fill("who-year", whoYear);
  C.fill("who-total", fmt[0].format(dots(series[whoYear])));   // with land-use change: the number people see elsewhere
  C.fill("dots-total", fmt[0].format(dots(m.bars[0].total)));
  C.fill("dots-used", fmt[0].format(dots(first.used)));
  C.fill("dots-pct", C.pct(first.pct, 0));
  C.fill("us-india", fmt[0].format(perPerson("USA") / perPerson("IND")));
  const top = CFG.budget.thresholds[CFG.budget.thresholds.length - 1];
  C.fill("bud-top", fmt[0].format(top.gt));
  C.fill("bud-from", CFG.budget.from);
  C.fill("fall-2020", C.pct((1 - world[2020] / world[2019]) * 100, 0));
  C.fill("car-tonnes", fmt[1].format(CFG.carTonnes));

  const box = $("story");
  const picture = storyPicture(/** @type {HTMLElement} */ (box.querySelector(".story-picture")), { m, since: CFG.budget.since, now, who, whoYear });

  // The guess
  const guess = /** @type {HTMLInputElement} */ ($("guess"));
  const showGuess = () => { $("guess-out").textContent = t("story.years", { n: guess.value }); };
  guess.addEventListener("input", showGuess);
  showGuess();
  const check = () => {
    $("guess-years").textContent = t("story.about", { n: fmt[1].format(first.years) });
    $("guess-comment").textContent = `${t("story.said", { n: guess.value })} ${guessComment(guess.valueAsNumber, first.years)}`;
    $("guess-ask").hidden = true;
    $("guess-answer").hidden = false;
    picture.reveal();
  };
  if (first.left <= 0) /** @type {HTMLElement} */ (box.querySelector('[data-step="guess"]')).hidden = true;   // nothing left to guess

  // The yearly cut
  const cut = /** @type {HTMLInputElement} */ ($("cut"));
  const resultFor = (/** @type {number} */ percent) => cutResult(m.bars.map((b) => {
    const { left } = b.at(now);
    return { label: b.label, years: yearsUntilUsed(left, m.rate, percent / 100), uncut: yearsUntilUsed(left, m.rate, 0) };
  }), now);
  C.steadyCard($("cut-result"), Array.from({ length: Number(cut.max) + 1 }, (_, percent) => resultFor(percent)));
  const showCut = () => {
    $("cut-out").textContent = C.pct(cut.valueAsNumber, 0);
    cut.setAttribute("aria-valuetext", C.pct(cut.valueAsNumber, 0));
    const result = resultFor(cut.valueAsNumber);
    $("cut-result").dataset.tone = result.tone;
    $("cut-title").textContent = `${result.icon} ${result.title}`;
    $("cut-text").textContent = result.text ?? "";
    picture.setCut(cut.valueAsNumber / 100);
  };
  cut.addEventListener("input", showCut);
  showCut();

  return C.startStory(box, picture.show, { onCheck: check, onEnd: deck.numbers });
});

// ---- Boot and gas switching ---------------------------------------------------------------
/** @param {GasKey} key */
function applyGasLabels(key) {
  const gas = CFG.gases[key];
  document.body.dataset.gas = key;
  deck.update();
  scene.redraw();
  document.title = t(`meta.title.${key}`);
  C.fill("gas-label", C.tOr(`gas.${key}.label`, gas.label));
  C.fill("gas-text", C.tOr(`gas.${key}.inText`, gas.inText));   // the gas's name inside a sentence (lower case in French)
  C.fill("gas-long", C.tOr(`gas.${key}.long`, gas.long));
  C.fill("gas-note", C.tOr(`gas.${key}.note`, gas.note || ""));
  C.fill("gas-source", gas.source);
  document.querySelectorAll("[data-gas-source-url]").forEach((el) => { /** @type {HTMLAnchorElement} */ (el).href = gas.sourceUrl; });
  document.querySelectorAll(".gas-switch button").forEach((b) =>
    b.setAttribute("aria-pressed", String(/** @type {HTMLElement} */ (b).dataset.gas === key)));
}

/** @type {GasKey | null} */
let current = null;
/** @param {string} key */
async function show(key) {
  const k = /** @type {GasKey} */ (Object.hasOwn(CFG.gases, key) ? key : CFG.defaultGas);
  current = k;
  applyGasLabels(k);
  if (!loaded.has(k)) { C.stopTicker(); C.setState("loading"); }   // never show one gas's numbers under another's labels
  try {
    const data = await loadGas(k);
    loaded.add(k);
    if (current !== k) return;   // switched again while loading
    render(data, k);
    $("fetched-at").textContent = data.fetchedAt.toLocaleString(C.locale());
    C.setState("ready");
    if (k === "co2" && !C.isEmbed()) startStory().catch((err) => console.error("Story unavailable:", err));
  } catch (err) {
    if (current !== k) return;
    console.error(err);
    C.stopTicker();
    C.setState("error", err instanceof Error ? err.message : String(err));
  }
}

/** The gas whose `hash` matches the URL, or the default. */
const fromHash = () => /** @type {GasKey} */ (
  Object.entries(CFG.gases).find(([k, g]) => g.hash && g.hash === location.hash)?.[0] ?? CFG.defaultGas);

document.querySelectorAll(".gas-switch button").forEach((b) => b.addEventListener("click", () => {
  const key = /** @type {HTMLElement} */ (b).dataset.gas ?? CFG.defaultGas;
  const gas = CFG.gases[/** @type {GasKey} */ (key)];
  history.replaceState(history.state, "", location.pathname + location.search + (key === CFG.defaultGas ? "" : gas?.hash ?? ""));
  show(key);
}));
window.addEventListener("hashchange", () => show(fromHash()));

// Language first (the inline script in index.html chose it), so everything below is drawn in it.
await C.startLanguage((code) => import(`./i18n/${code}.js`), document.querySelector("header.top .wrap"));
C.startStats();
C.wireEmbed(document.querySelector("footer.foot"));
C.wireActions(actions);
const scene = C.startScene(document.querySelector("canvas.scene"), emissionsScene(() => document.body.dataset.gas),
  { groundAt: document.querySelector("header.top") });
C.wireHelp();
C.wireHelp("sure");
C.wireSources(sources);
const deck = C.startDeck(() => document.body.dataset.gas === "co2" ? async () => (await startStory()).open() : null,
  $("countries-title"));
C.fill("year", YEAR);
C.fill("outlook-year", CFG.outlook.year);
C.fill("outlook-world", C.signedPct(CFG.outlook.world * 100, 1));
C.fill("outlook-total", C.signedPct(CFG.outlook.total * 100, 1));
document.querySelectorAll("[data-bud-figures]").forEach((el) => { /** @type {HTMLAnchorElement} */ (el).href = CFG.budget.figuresUrl; });
startBudget();
show(fromHash());
