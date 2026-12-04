---
name: build-day
description: End-to-end recipe for building a "20 Days, 20 Data Stories" page from a notebook, dataset or analysis, through every gate, so it matches the series. Use when asked to "build Day N", turn a notebook or data into a /20 story, lookup, dashboard or map, or take a /20 project from plan to ready-to-ship.
argument-hint: <day> [notebook, data or plan path]
---

# Build Day N

Done means: a page at `/20/<slug>` built only from kit components, every number a passing claim, `AIM.md`, `CREW.md`, `FACTCHECK.md` (PASS) and `JUDGE.md` (PASS, current tree) committed, and `pnpm ship <day> --dry-run` passing. Kofi ships.

## 0. Read first (in this order)

1. `CLAUDE.md`: the /20 section and the Ambition section. They bind you.
2. `kit/CONVENTIONS.md`: design rules and chart grammar.
3. `kit/project/types.ts` (project.json) and `kit/project/story.ts` (what `story.tsx` exports).
4. The two worked examples: `projects/day-00-london-rent/` (chart story: `chartStory()` slots, numbers computed from rows, claims with derivations) and `projects/day-00-rent-finder/` (lookup: `lookup.ts` + short `story.tsx`).
5. The notebook or data you were given, and the project's `PLAN.md` / `AIM.md` if they exist.

State the outcome in one sentence (Ambition rule 1) before you start.

## 1. Plan and aim

- No project folder: run the `day-new` skill (`pnpm new <day> <slug> --template <id> --skin <id>`).
- `PLAN.md` must exist and be Kofi's. If it's missing, draft it from the notebook under its headings (Story, Finding I hope is true, Data, Format, Skin) and ask Kofi to confirm. Do not invent the story.
- `/aim` is typed by Kofi. If `AIM.md` is missing, ask him to run `/aim <day>`, or, if he told you to run the whole loop, read `.claude/skills/aim/SKILL.md` and follow it, including stopping for his approval.

## 2. Data

- Port the notebook into `fetch.py` (public source to `data/raw/`, gitignored) and `build.py` (`data/raw/` to small files in `data/public/`), run with `uv run`. Keep notebooks and SQL in `analysis/`. Use the full primary dataset, not the notebook's sample.
- `data/public/` holds only what the page renders, as JSON (`resolveJsonModule` is on: `import rows from "./data/public/rows.json"`). Keep a chart story's data in the tens of KB, never committed raw rows. Files the browser fetches at runtime (lookup partitions, `DataTable` files, live snapshots) go under `public/` like the examples in `public/kit-data/`; anything over a few MB is a question for Kofi (R2).
- Fill `project.json` `sources[]`: name, url, period, retrieved (ISO date), licence. Public data only; nothing from Kofi's employer.

## 3. Choose the template and components

| The finding is... | Template | Lead component |
| --- | --- | --- |
| One comparison or ranking, told in a chart and a few paragraphs | `chart-story` | `RankedBars` (`kit/components/ranked-bars.tsx`) |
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
- Story parts: `Caveat` (`kit/story/caveat.tsx`); byline, sources drawer, "How I built this" and prev/next come from the shell automatically. Sharing: `CopyLink`, `ShareResult`, `DownloadPng` in `kit/share/`.

For each component, copy a working example from its docs page source, `app/(twenty)/kit/<area>/page.tsx` (charts, numbers, story (includes the share buttons), table, live, maps, skins, templates), and see it at `/kit/<area>`. Every chart goes in `ChartFrame` (`kit/components/story.tsx`) with `day`, a `title` that states the finding, `subtitle` (measure, unit, period), `source` and an `alt` that states the finding.

If the finding needs a component the kit lacks, stop and tell Kofi; don't hand-roll one inside a project. If a project fights the kit, fix the kit (in `kit/`, following `kit/CONVENTIONS.md`), not the project.

## 4. Write story.tsx and project.json

- `chart-story`: export `chartStory({ project })` returning `{ chart, lookup?, finding, body, caveat? }` and a default export (copy `projects/day-00-london-rent/story.tsx`). `chart` must start above the fold at 375x812; `body` is 3 to 6 short `<p>`.
- `lookup`: `lookup.ts` default-exports `LookupData`; `story.tsx` default-exports the short story under the context chart (copy `projects/day-00-rent-finder/`).
- `scrolly`, `live`, `map-story`: `story.tsx` default-exports the body, rendered inside `StoryShell` (which already prints the headline, so pass `headingLevel={2}` to `LiveDashboard`).
- Compute every number in `story.tsx` from `data/public/` rows; never type a figure into copy.
- `project.json`: `title` states the finding with its number; `hook` one line; `methods` in plain words; `claims[]` for every number on the page, card and thread (headline, chart titles, body, card); `card` for the social images; `tools[]`.
- Voice: clear, conversational, specific, no hype. Caveats at the point of the claim.

## 5. Gates, in order

1. `pnpm typecheck`, `pnpm lint`, `pnpm build`; look at `/20/<slug>` at 375 px and 1440 px (the "Screenshots" recipe in `CLAUDE.md`) and fix what you see.
2. `pnpm assets <day>` (`day-assets` skill), then look at the PNGs.
3. `/crew <day>`: Kofi types it, or follow `.claude/skills/crew/SKILL.md` if he asked you to run the loop. Apply only the changes he approves. Revise.
4. `pnpm check <day>` (`day-check` skill) until `FACTCHECK.md` says `verdict: PASS`.
5. `/judge <day>` (`.claude/skills/judge/SKILL.md`): you coordinate, independent agents judge. Fix the failures, then judge again; never edit `JUDGE.md`.
6. `pnpm ship <day> --dry-run` (`day-ship` skill). Never without `--dry-run`, never `--override`, never push. Tell Kofi it's ready.

Log build time and tokens: `cost.json` `minutes`, `tokens`, `usd` feed the "How I built this" footer.
