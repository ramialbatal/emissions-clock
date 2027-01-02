# CO₂ Emissions Tracker

![Preview](img/og-image.png)

**Live site: https://ramialbatal.github.io/co2-emissions-tracker/**

A live page estimating **CO₂** and **methane** emissions for the world and major emitters.
A switch at the top changes gas. `#methane` in the URL opens the methane view directly.

**Languages:** English, French, Spanish and Arabic. The globe at the top switches language; `?lang=fr`, `?lang=es` or
`?lang=ar` opens one directly. Translations live in `js/i18n/`; corrections from native speakers are very welcome.

**What can I do?** A button under the answer opens three evidence-based actions, each with its source (`js/actions.js`).

**Where do these numbers come from?** At the end of the story and above "How we calculate this": every claim with links to
its original sources (`js/sources.js`). A link ending in `#sources` opens it directly.

**Privacy:** visits are counted anonymously with [GoatCounter](https://www.goatcounter.com/) (no cookies, no
personal data). The link-preview picture (`img/og-image.png`) is refreshed every Monday by a GitHub Action
(`npm run og-image`), so shared links show that week's answer and number.

**On your own website:** the "Put this on your website" button at the bottom gives a one-line code for a small
live widget (the answer and the counter), in the language and view you have open. The widget is the same page with
`?embed=1`.

Serve the folder with any static server (`npm run serve`, then open http://localhost:8000) or any static host (it's
live on GitHub Pages). There's no build step. Opening `index.html` straight from disk won't work: browsers block ES
modules on `file://` pages.

## Data

On load, the page fetches the latest published annual figures in the browser, straight from
[Our World in Data's grapher API](https://ourworldindata.org/co2-emissions), which allows cross-origin requests.
Each gas is fetched the first time it's shown, with a spinner while it loads:

| Gas | Source | Covers | Unit |
|---|---|---|---|
| CO₂ | Global Carbon Project, *Global Carbon Budget* | fossil fuels + cement, excl. land use | t CO₂ |
| Methane | Jones et al., *National contributions to climate change* | all human sources incl. agriculture & land use | t CO₂e (100-yr) |

Gases, countries, the trend window, the growth cap and the carbon budget are configured in `js/config.js`.

## Method

CO₂: the latest published year, plus the change the Global Carbon Budget projects for the year after (`outlook` in
`js/config.js`), then level. Methane: each country's latest year-on-year change (`trendYears`), capped at 20% a year
(`maxGrowth`). That total is spread evenly
across the year, so the counters show year-to-date emissions ticking in real time. This is a model, not a live measurement.

## The story

The page opens as slides: a cover with the answer and the live number, the story, then "All the numbers" (goal, countries
and method). data-story-kit's `startDeck` and `startStory` run them.

The small picture on the cover compares two lines: the world's CO₂ emissions since 2010 (land use included, up to
the last published year), and a straight path from 2019 to the 48% cut by 2030 that keeps 1.5°C within reach (`budget.paris` in
`js/config.js`).

"How did we get here?" explains the CO₂ view in five short steps (`js/story.js`, one slide each). One
little factory stands for one billion tonnes, from all sources, in every step: the budget for 1.5°C left at the Paris Agreement, the years since then burning
through it, a guess at how long the rest lasts, who released the last published year's CO₂, and a slider to try a yearly cut. Every
number is worked out from the same live data as the rest of the page. With a yearly cut, everything still to come adds up to
this year's emissions ÷ -ln(1 - cut); the world can stay below a warming limit if that fits in what is left of its budget.

The comparison with cars uses 4.6 tonnes of CO₂ a year for a typical car
([US EPA](https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle)), set as `carTonnes` in `js/config.js`.

## Carbon budget bars

Below the world counter, three bars show how much of the 1.5°C, 1.7°C and 2°C carbon budgets left at the time of the
Paris Agreement (2016) has been used, ticking live, and when each runs out at today's rate. Remaining budgets come from
the Global Carbon Budget 2026 key messages (150, 510 and 1035 GtCO₂, 50% likelihood, counted from the start of 2027);
emissions used are total CO₂ including land-use change, fetched from Our World in Data. A "Paris pace check" compares
this year's emissions with a straight-line path to the IPCC's 48% cut from 2019 to 2030. Settings are under `budget` in `js/config.js`.

**Yearly update:** each November the Global Carbon Project publishes a new edition. Update `budget.thresholds`,
`budget.from`, `budget.source`, `budget.sourceUrl` and the comment above them in `js/config.js` with the new remaining
budgets, and the edition and figures in the paragraph above (the page names the edition it uses).

## Run it and check it

```sh
npm run serve        # then open http://localhost:8000
npm install          # dev tools only: TypeScript checker, Playwright, data-story-kit (types and tests)
npm run check        # house style + types + unit tests
npx playwright install chromium   # once, for the smoke test
npm run smoke        # real browser, real data, desktop and phone
```

Settings live in `js/config.js`, calculations in `js/model.js` (unit tested), page code in `js/app.js`, the picture behind the header in `js/scene.js`, the story's picture in `js/story.js`. Shared helpers
and styles come from [data-story-kit](https://github.com/ramialbatal/data-story-kit), pinned to an exact commit in `index.html` and `package.json`.
How the clocks are built, lessons learned and rules for new code: [developer notes](https://github.com/ramialbatal/data-story-kit/tree/main/docs).

## Contributing

Ideas, fixes and new data sources are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Part of
[AI for things that matter](https://ramialbatal.github.io/), alongside the
[Emissions](https://github.com/ramialbatal/co2-emissions-tracker), [Renewables](https://github.com/ramialbatal/renewable-energy-tracker)
and [Unemployment](https://github.com/ramialbatal/unemployment-tracker).

## Licence

Code: [MIT](LICENSE). Data is fetched live from its publishers and stays under their licences:

| Source | Used for | Licence |
|---|---|---|
| Global Carbon Project, Global Carbon Budget | national and world CO₂, carbon budgets | CC BY 4.0 |
| Jones et al., National contributions to climate change | methane in CO₂-equivalents | CC BY 4.0 |
