---
name: build-trend
description: End-to-end recipe for building a "0xTrends" page from a notebook, dataset or analysis, through every gate, so it matches the series. Use when asked to build a trend, turn a notebook or data into a /trends story, lookup, dashboard or map, or take a /trends project from plan to ready-to-ship.
argument-hint: <slug> [notebook, data or plan path]
---

# Build a trend

Done means: a page at `/trends/<slug>` built only from kit components, every number a passing claim, `AIM.md`, `CREW.md`, `FACTCHECK.md` (PASS) and `JUDGE.md` (PASS, current tree) committed, and `pnpm ship <slug> --dry-run` passing. Kofi ships.

## 0. Read first (in this order)

1. `CLAUDE.md`: the /trends section and the Ambition section. They bind you.
2. `kit/CONVENTIONS.md`: design rules and chart grammar.
3. `kit/project/types.ts` (project.json) and `kit/project/story.ts` (what `story.tsx` exports).
4. The two worked examples: `projects/example-london-rent/` (chart story: `chartStory()` returns the one chart, `methodology()` the dialog's method and caveats, numbers computed from rows, claims with derivations) and `projects/example-rent-finder/` (lookup: `lookup.ts` + a `story.tsx` with only `methodology()`).
5. The notebook or data you were given, and the project's `PLAN.md` / `AIM.md` if they exist.

State the outcome in one sentence (Ambition rule 1) before you start.

## 1. Plan and aim

- No project folder: run the `trend-new` skill (`pnpm new <slug> --template <id>`).
- `PLAN.md` must exist and be Kofi's. If it's missing, draft it from the notebook under its headings (Story, Finding I hope is true, Data, Format) and ask Kofi to confirm. Do not invent the story.
- `/aim` is typed by Kofi. If `AIM.md` is missing, ask him to run `/aim <slug>`, or, if he told you to run the whole loop, read `.claude/skills/aim/SKILL.md` and follow it, including stopping for his approval.

## 2. Data

- Port the notebook into `fetch.py` (public source to `data/raw/`, gitignored) and `build.py` (`data/raw/` to small files in `data/public/`), run with `uv run`. Keep notebooks and SQL in `analysis/`. Use the full primary dataset, not the notebook's sample.
- `data/public/` holds only what the page renders, as JSON (`resolveJsonModule` is on: `import rows from "./data/public/rows.json"`). Keep a chart story's data in the tens of KB, never committed raw rows. Files the browser fetches at runtime (lookup partitions, `DataTable` files, live snapshots) go under `public/` like the examples in `public/kit-data/`; anything over a few MB is a question for Kofi (R2).
- Fill `project.json` `sources[]`: name, url, period, retrieved (ISO date), licence. Public data only; nothing from Kofi's employer.

## 3. Choose the template and components

| The finding is... | Template | Lead component |
| --- | --- | --- |
| One comparison or ranking, told in one chart | `chart-story` | `RankedBars` (`kit/components/ranked-bars.tsx`) |
| "Where do I stand?" per postcode, borough, country, name | `lookup` | `lookup.ts` `LookupData` (`kit/templates/lookup/project.tsx`) |
| A sequence: the picture changes as the argument builds | `scrolly` | `Scrolly` + `ScrollyStep` + `ScrollyGraphic` (`kit/templates/scrolly/scrolly.tsx`) |
| A number that changes by the hour or day | `live` | `LiveDashboard` (`kit/live/live-dashboard.tsx`), `Ticker`, `HistoryLine` |
| Geography is the finding | `map-story` | `MapStory` + `MapStep` (`kit/maps/map-story.tsx`), `Choropleth` fallback |

Chart form follows the finding (graphics-desk defaults):

- Ranking, or one item against the rest: `RankedBars` (`highlight` one, `compare` the benchmark, `reference` for the median).
- Trend over time: `LineChart` (`kit/charts/line.tsx`, highlight one series, rest grey). Many series: `SmallMultiples`, never spaghetti.
- Before/after or a gap between two values: `DumbbellChart`.
- Periods or categories as columns: `ColumnChart`.
- What moved a total: `Waterfall` (`better` sets good/bad colour).
- Relationship between two measures: `ScatterChart`.
- Rank changing over time: `BarChartRace` (`kit/numbers/bar-chart-race.tsx`, a client island: only when the motion is the story).
- Areas: `Choropleth` (`kit/maps/choropleth.tsx`).
- One headline number: `BigStat`, with `DeltaBadge` / `CountUp` / `LiveCounter` from `kit/numbers/`.
- Many rows to browse: `DataTable` (`kit/table/data-table.tsx`) with `Sparkline`.
- Reader finds their row in a chart: `Lookup` (`kit/components/lookup.tsx`) with `chartId`.
- Page parts come from the one-thing shell (`kit/project/story-shell.tsx`): back row ("← 0xTrends" and the date), topic, title, the finding (hook), the Methodology button and source credit, and the Methodology dialog (`MethodsDialog`, `kit/story/methods-dialog.tsx`: method, caveats, sources, how I built this). Don't add bylines, prev/next, caveat boxes or a sources drawer to a page. Sharing: `CopyLink`, `ShareResult`, `DownloadPng` in `kit/share/`.

For each component, copy a working example from its docs page source, `app/(trends)/kit/<area>/page.tsx` (charts, numbers, story (includes the share buttons), table, live, maps, templates), and see it at `/kit/<area>`. Every chart goes in `ChartFrame` (`kit/components/story.tsx`) with a `subtitle` (measure, unit, period) and an `alt` that states the finding. The page's one chart has no `title` (the headline states the finding), no `source` (the credit row under it does) and no `day` (the back row has it); any other chart (a lookup's context or result chart) keeps a `title` and `source`.

If the finding needs a component the kit lacks, stop and tell Kofi; don't hand-roll one inside a project. If a project fights the kit, fix the kit (in `kit/`, following `kit/CONVENTIONS.md`), not the project.

## 4. Write story.tsx and project.json

The page is a one-thing page (`kit/CONVENTIONS.md`, "The one-thing page"): back row ("← 0xTrends · 6 December 2026") → topic → short title → the finding (hook) → the one viz or tool → Methodology button and source credit → the Methodology dialog. No prose sections.

- `chart-story`: export `chartStory({ project })` returning `{ chart }`, the one `ChartFrame` without `title` (copy `projects/example-london-rent/story.tsx`). `chart` must start above the fold at 375x812.
- `lookup`: `lookup.ts` default-exports `LookupData`; `story.tsx` may default-export what sits under the tool on the landing page (a top-5 list, a leaderboard: no prose); copy `projects/example-rent-finder/`.
- `scrolly`, `live`, `map-story`: `story.tsx` default-exports the one thing, rendered inside `StoryShell` (which already prints the title, so pass `headingLevel={2}` to `LiveDashboard`). Steps are a sentence or two each.
- Every template: export `methodology({ project })` returning `{ method, caveats? }` (`MethodologyParts`, `kit/story/methods-dialog.tsx`): the method in short `<p>`s or a `<ul>`, then the caveats. Jargon, model names and how the numbers were made go here, explained, never on the page. Without it the dialog falls back to project.json `methods`.
- Compute every number in `story.tsx` (including `methodology()`) from `data/public/` rows; never type a figure into copy.
- `project.json`: `title` is the trend's short name, 2–4 words, no number, and no overclaim (not "UK" on England and Wales data); `hook` is the finding under it with its key number (a claim), 1–3 sentences of plain, first-person speech (what I looked at, what I found), no jargon and no how-to text, and it is also the hub line, meta description and the thread's opener; `methods` in plain words (the dialog's fallback and the thread's "How"); `card.source` is the one-line source credit under the viz; `claims[]` for every number on the page, dialog, card and thread; `card` (alt, plus the fields the default visual and the thread use) and `card.tsx`, the social images' visual drawn from `data/public` (kit/project/story.ts `CardModule`); `tools[]`.
- Voice: clear, conversational, specific, no hype. Caveats go in the dialog.

## 5. Pre-judge self-check

Run it before the first `pnpm check` and before every `/judge`. Each item cost the street-ticker trend a judge round.

- [ ] The description (project.json `hook`) is at most 3 sentences.
- [ ] The description is plain speech: no jargon, no technical terms, no how-to text. Any term a reader would have to look up moves to the dialog.
- [ ] The method lives in the Methodology dialog (`methodology()` in story.tsx): no method or caveat prose on the page, and the one chart has no title that repeats the finding.
- [ ] Ties: wherever ranks or values tie, say "joint" (hook, Methodology dialog, card alt, thread, captions). A rank column keeps plain ordinals and marks ties separately. The card alt matches the data.
- [ ] Ranges that only meet after rounding: compare unrounded values; show one more decimal where rounding would make two ranges touch; never print "−0.0".
- [ ] Scope: each claim's wording covers exactly the population measured ("streets measured since 1995", not "every street"). A sensitivity number is attributed to everything it changes, not to one cause.
- [ ] Charts: the base year (index base) agrees across the chart, ticker, labels, subtitle and alt; a series that starts late is rebased to its own start; end labels sit in end-value order.
- [ ] No words that overclaim a statistical test: "no clear gap", not "in line" or "moved with"; "can't be told apart", not "almost certainly the same".
- [ ] Links are visibly cued: the kit underlines links in the description, the dialog and lookup results; never undo it with a reset.
- [ ] At 375 px: labels at least 12 px, no horizontal scroll, tables fit (headers may wrap).

## 6. Gates, in order

1. `pnpm typecheck`, `pnpm lint`, `pnpm build`; look at `/trends/<slug>` at 375 px and 1440 px (the "Screenshots" recipe in `CLAUDE.md`) and fix what you see.
2. `pnpm assets <slug>` (`trend-assets` skill), then look at the PNGs.
3. `/crew <slug>`: Kofi types it, or follow `.claude/skills/crew/SKILL.md` if he asked you to run the loop. Apply only the changes he approves. Revise.
4. The self-check (section 5), then `pnpm check <slug>` (`trend-check` skill) until `FACTCHECK.md` says `verdict: PASS`.
5. `/judge <slug>` (`.claude/skills/judge/SKILL.md`): you coordinate, independent agents judge. Fix the failures, then judge again; never edit `JUDGE.md`.
6. `pnpm ship <slug> --dry-run` (`trend-ship` skill). Never without `--dry-run`, never `--override`, never push. Tell Kofi it's ready.

Log build time and tokens: `cost.json` `minutes`, `tokens`, `usd` feed the "How I built this" footer.

## Known traps

- Modelled claims: from the first build, `build.py` writes every model setting (priors, noise model, band scale, seeds, split rules) and the quantities its fit estimated to a committed file under `data/public/`, listed in `project.json` `appendix` (street-ticker: `street_model.json`). Without it the reviewer returns CANNOT VERIFY.
- Numbers a page generates per row (leaderboards, lookup results) go inside a `data-k-data` wrapper from the start, prose inside it that the story asserts in `data-k-text`, and the project sets `lookup.sampleDerivation` (top-level `sampleDerivation` on other templates). Otherwise the scan reports thousands of unclaimed numbers. The kit's lookup result components already carry `data-k-data`.
- Page weight: on the throttled Lighthouse profile, LCP tips past 1,200 ms once the landing HTML document passes about 43.5 KB gzipped (HTML plus its inline RSC payload): one more round trip (street-ticker: 43.5 KB, 1,063 ms; 44.0 KB, 1,212 ms). Watch the document size as you write; trim repeated captions before adding copy.
- Fact-check cost: street-ticker's first full runs cost $10–25 and its re-checks $4–7 (about 10–25 min); tether's re-checks under $3. Only changed claims and the samples are paid for. Never edit the folder while a check runs: the tree goes stale and the run is wasted, so stop it first.
- `/judge`: the first run is full; re-runs grade the last must-fixes and what changed. Budget 30–60 min a round.
- Previews: deploy from a clean snapshot, never the working checkout: `git worktree add --detach <tmp> HEAD`, copy `.vercel/` in, `vercel deploy --yes --scope burnt-oak`. Fetch a protected preview with `MSYS_NO_PATHCONV=1 vercel curl <path> --deployment <url>` (no `--scope` on curl). `/kit/lookup-keys/<slug>` lists a lookup's prerendered result keys (street-ticker's look like `e5-district`).
- Screenshots: give each capture a unique file name and check its timestamp; a quoting bug once silently reused stale files.
- Remote lookup data: a new version prefix on R2 (`v1/`, `v2/`…) for every change, never an overwrite (street-ticker's `upload.py` refuses changed bytes under an existing prefix). The data URL env var is set for Preview only until Kofi sets Production and the custom domain.
