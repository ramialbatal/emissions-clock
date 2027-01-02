// @ts-check
/**
 * "What can I do?": three actions behind a button under the answer (data-story-kit wireActions). One for everyday life,
 * one close to home, one to ask of leaders. Each has a source; its words are the act.<key>.t / act.<key>.x keys in
 * js/i18n/*.js (every language). Keep claims to what the source says.
 */
/** @type {import("data-story-kit").Action[]} */
export default [
  { icon: "🚲", key: "travel", source: "IPCC, Sixth Assessment Report (2022)", url: "https://www.ipcc.ch/report/ar6/wg3/" },
  { icon: "🥕", key: "food", source: "UNEP, Food Waste Index Report 2024", url: "https://digitallibrary.un.org/record/4042857/files/1401794_EN.pdf" },
  { icon: "🗳️", key: "leaders", source: "IEA, Global Methane Tracker 2026", url: "https://iea.blob.core.windows.net/assets/8a2639fd-7883-4fe7-bbe7-4f97bc39e2ff/GlobalMethaneTracker2026.pdf" },
];
