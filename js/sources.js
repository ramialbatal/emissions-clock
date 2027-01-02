// @ts-check
/**
 * "Where do these numbers come from?" (data-story-kit wireSources): every claim on the page, with links to the original
 * sources. The words are the from.<key>.t / from.<key>.x keys in js/i18n/*.js (every language). Check the links and the
 * figures in those words when a source brings out a new edition.
 */
import CFG from "./config.js";

const budget = { name: `${CFG.budget.source} (PDF)`, url: CFG.budget.figuresUrl };
const calculation = { name: "Our calculation (GitHub)", url: "https://github.com/ramialbatal/co2-emissions-tracker/blob/main/js/model.js" };

/** @type {import("data-story-kit").SourceNote[]} */
export default [
  { key: "live", links: [budget, { name: "CO₂, Our World in Data", url: "https://ourworldindata.org/co2-emissions" },
    { name: "Methane, Our World in Data", url: "https://ourworldindata.org/methane-emissions" }, calculation] },
  { key: "goal", links: [
    { name: "United Nations, Paris Agreement", url: "https://treaties.un.org/doc/Treaties/2016/02/20160215%2006-03%20PM/Ch_XXVII-7-d.pdf" },
    { name: "Forster et al. 2026 (warming today)", url: "https://doi.org/10.5194/essd-18-3889-2026" }] },
  { key: "budget", links: [budget] },
  { key: "track", links: [
    { name: "IPCC 2023, Summary for Policymakers, table SPM.1", url: "https://www.ipcc.ch/report/ar6/syr/downloads/report/IPCC_AR6_SYR_SPM.pdf" }] },
  { key: "cut", links: [calculation, budget,
    { name: "IPCC 2018, A.2 (how long warming lasts)", url: "https://www.ipcc.ch/site/assets/uploads/sites/2/2022/06/SPM_version_report_LR.pdf" },
    { name: "IPCC 2021, D.1.6 (how it could be undone)", url: "https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_SPM.pdf" }] },
  { key: "who", links: [budget, { name: "Our World in Data", url: "https://ourworldindata.org/grapher/co-emissions-per-capita" }] },
  { key: "gases", links: [
    { name: "IPCC 2021, chapter 7", url: "https://doi.org/10.1017/9781009157896.009" },
    { name: "IPCC 2013, chapter 6 (how long CO₂ stays)", url: "https://www.ipcc.ch/site/assets/uploads/2018/02/WG1AR5_Chapter06_FINAL.pdf" }] },
  { key: "car", links: [
    { name: "US Environmental Protection Agency", url: "https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle" }] },
  { key: "acts", links: [
    { name: "IPCC 2022, Summary for Policymakers", url: "https://www.ipcc.ch/report/ar6/wg3/downloads/report/IPCC_AR6_WGIII_SPM.pdf" },
    { name: "UN Environment, Food Waste Index 2024", url: "https://digitallibrary.un.org/record/4042857/files/1401794_EN.pdf" },
    { name: "International Energy Agency, Global Methane Tracker 2026", url: "https://iea.blob.core.windows.net/assets/8a2639fd-7883-4fe7-bbe7-4f97bc39e2ff/GlobalMethaneTracker2026.pdf" }] }
];
