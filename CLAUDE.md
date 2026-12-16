Read `AGENTS.md` — it is the single source of truth for project rules, architecture, and deep references. All instructions there apply in full.

## 0xTrends (/trends)

Insights into underrated global trends, built on public data, with the sources and code behind it: data stories, lookup apps, live dashboards and maps, published at `keymetrics.world/trends/<slug>` (the hub is `/trends`, titled "trends." with "Single-chart insights" like the site's other sections, and linked from the site nav after Writing; newest first) and shared on X by @0xKofi. Trends are not numbered and not a fixed set (since 2026-12-06; it was "20 Days, 20 Data Stories" at `/20`). Everything under `app/(trends)/`, `kit/` and `projects/` belongs to it. The portfolio rules in `AGENTS.md` still apply to the rest of the repo; the portfolio's chester.how look does not apply here. For "build a trend from this notebook/data", use the `build-trend` skill (`.claude/skills/build-trend/SKILL.md`): it is the whole recipe.

### Where things live

- `projects/<slug>/`: one folder per trend, named by its slug (layout below). `projects/example-<slug>/` (`"example": true` in project.json) are the kit's own examples, rendered at `/trends/<slug>` but left off the hub: `example-london-rent` (chart story) and `example-rent-finder` (lookup). `"unlisted": true` keeps a trend off the hub and its card but still renders its page (`accra-after-dark`, kept as reference for the satellite workflow).
- `kit/`: the design system and page templates. Rules: `kit/CONVENTIONS.md`. Contract: `kit/project/types.ts` (project.json) and `kit/project/story.ts` (what `story.tsx` exports). Tokens: `kit/kit.css`; the site frame in plain CSS: `kit/site.css`.
- `/kit` and `/kit/<area>` (`app/(trends)/kit/`): living docs with every component on real data. Look there before writing any component.
- `kit/cli/`: `pnpm new | check | assets | ship`. `kit/ci/`: bundle budget, Playwright (axe, visual, links) and Lighthouse configs.
- `.claude/skills/`: `aim`, `crew`, `judge` (Ambition gates, typed by Kofi), `trend-new`, `trend-check`, `trend-assets`, `trend-ship`, `build-trend`. `.claude/agents/`: the four specialists.

### Project folder

```
projects/<slug>/
  project.json   title (short, 2–4 words, no number), hook (the finding), topic,
                 template, status, published (the date shown; ship sets it),
                 sources[], methods, claims[], card, tools[] (kit/project/types.ts)
  story.tsx      the one viz or tool, plus methodology() for the dialog: TSX composing kit components (no MDX)
  lookup.ts      template "lookup" only: the LookupData module named in project.json lookup.data
  card.tsx       the social cards' visual, drawn from data/public (kit/project/story.ts CardModule)
  PLAN.md        Story, Finding I hope is true, Data, Format (Kofi writes it; /aim rewrites it)
  cost.json      started, minutes, tokens, usd, ambition[], overrides[], runs[]
  AIM.md CREW.md JUDGE.md FACTCHECK.md THREAD.md   written by the pipeline
  fetch.py       recreates data/raw/ from the public source
  build.py       writes everything the page needs to data/public/, with a size check
  analysis/      notebooks, SQL, scripts (Python with uv, DuckDB, Polars)
  data/public/   small derived files story.tsx imports (committed)
  data/raw/      gitignored, never committed
  assets/        og.png hero.png portrait.png (pnpm assets); interaction.mp4 is gitignored
  record.mjs     optional: the screen-recording script pnpm assets runs
```

`kit/project/gen-registry.mjs` picks up any folder with `project.json` + `story.tsx` on `pnpm dev` / `pnpm build`; never edit `kit/project/registry.ts`. Drafts render in dev and on previews and 404 in production.

### The loop

1. `pnpm new <slug> --template <chart-story|scrolly|lookup|live|map-story>`: scaffolds the folder, a `PLAN.md` stub and `cost.json` (empty `ambition`), and a draft hub entry.
2. Kofi writes `PLAN.md`. No plan, no build: ask for one.
3. `/aim <slug>` rewrites the plan and writes `AIM.md`, then waits for Kofi's approval.
4. Analysis: `uv run projects/<dir>/fetch.py`, then the analysis in `analysis/`, then `uv run projects/<dir>/build.py` writes `data/public/`. Every number on the page comes from there; no hand-typed figures.
5. `story.tsx` with kit components, `project.json` (sources, methods, claims, card). Check it at `http://localhost:3000/trends/<slug>` (`pnpm dev`), at 375 px and 1440 px.
6. `pnpm assets <slug>`: cards, hero, portrait, recording, `THREAD.md` draft.
7. `/crew <slug>`: 3 to 4 independent specialists; Kofi picks which changes to apply. Revise.
8. `pnpm check <slug>` (fact-check, writes `FACTCHECK.md`), then `/judge <slug>` (writes `JUDGE.md`).
9. Kofi runs `pnpm ship <slug>`. Agents only run `pnpm ship <slug> --dry-run`.

Before reporting any /trends change: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test` (CLI tests).

### Design rules and chart grammar (brief; the full rules are `kit/CONVENTIONS.md`)

- Light theme only, everywhere: no dark mode, no `prefers-color-scheme`. One exception (Kofi, 2026-12-13): `accra-after-dark` is a fixed dark page (night lights read on black), through a kit-level per-project theme switch, never project CSS.
- One look, keymetrics.world's (no skins, since 2026-12-05): the site's header and footer, Inter for text, Fraunces light for headings and big numbers, the writing pages' 760 px column and back-link/date row, and the reports' blue (`--k-accent`) as the one data accent. A project never restyles the page.
- Components read tokens only (`--k-*` in `kit/kit.css`); never hard-code a colour or font.
- Every page is a one-thing page (`kit/project/story-shell.tsx`, after walzr.com): back row ("← Trends · 6 December 2026": the hub, then `published`; no numbering) → topic → the short title (`title`: 2–4 words, no number, e.g. "Tether Sovereignty") → the finding (`hook`: 1–3 plain, first-person sentences with the key number, no jargon, no how-to) → the one viz or tool → a row with the Methodology button and the source credit (`card.source`) → the Methodology dialog (method and caveats from story.tsx `methodology()`, sources, how I built this). No prose sections, bylines, reading time or prev/next.
- Every chart sits in `<ChartFrame>` (`kit/components/story.tsx`) with a subtitle (measure, unit, period) and an `alt` that states the finding. The page's one chart has no `title` or `source` (the hook and the credit row carry them); any other chart keeps a title and its source line.
- Direct labels, no legends. One highlight (`--k-accent`) against grey; the comparison is ink-2, never a second accent. Annotate the one point that matters. Few gridlines.
- Colour on a change means good or bad, never direction, and only when you pass `better`.
- Server-rendered SVG/HTML, zero client JS unless the reader interacts with it. Tabular figures. Labels at least 12 px at 375 px. Mobile first, no horizontal scroll. Motion 150 to 250 ms, none under `prefers-reduced-motion`.
- Public data only; every dataset carries source URL, period, retrieval date and licence in `project.json` `sources`.

### Screenshots

Headless Chrome against the dev server (`pnpm dev`):

```bash
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --hide-scrollbars \
  --virtual-time-budget=20000 --window-size=1440,3000 --screenshot=<abs path>.png http://localhost:3000/trends/<slug>
```

Chrome's window can't go below about 500 px, so for 375 px screenshot a local HTML file holding `<iframe src="http://localhost:3000/trends/<slug>" width="375" height="3000" style="border:0">` with `--window-size=375,3000`. Light theme only (except `accra-after-dark`, fixed dark). Look at every screenshot before calling a page done.

### The fact-check gate

`pnpm check <slug>` has two parts. (A) A deterministic scan, no model: it renders the project's page (for a lookup, the landing page and every prerendered result page) from a server (`--base <url>`; else this checkout's running `pnpm dev`; else a `next dev` it starts and stops), reads the visible text plus alt, aria-label and title, the card text in `project.json` and `THREAD.md`, and matches every number against `claims` (currency and magnitude normalised, rounded to the precision shown). The allow-list of non-claim numbers is narrow and lives in `kit/cli/check.mjs` (`findNumbers`, `PAGE_SKIP`, chart and lookup data rows): years and dates, tweet indices and the series name, list indices, numbers glued to letters (Q3), the sources list, links to other trends, and data rows inside a chart (a chart's title, subtitle, notes, annotations and alt are scanned). Numbers a page generates per row from its data (a lookup's result pages, leaderboard tables) are data too: mark their wrapper `data-k-data` (the kit's lookup result components already do) and anything inside it that the story asserts as prose `data-k-text`. Ranks are claims. Any other number is unclaimed. Data regions are checked by sampling instead: the check picks 5 rows (`--samples <n>`; every `<tr>` and `data-k-row` element in a region), seeded by the folder's tree so a run is reproducible, and turns each into an auto-claim (`"sample": true`) that the reviewer re-derives like any claim, cached by fingerprint. A project gives the reviewer its recipe in `project.json` `lookup.sampleDerivation` (placeholders `{page}`, `{row}`, `{figures}`; `lookup.sampleSourceIndex` names the source). (B) A reviewer agent that has not seen `analysis/` re-derives from the raw source each claim with no earlier PASS for the same fingerprint (id, text, value, unit, derivation, source url and period) in `FACTCHECK.cache.json`; unchanged claims reuse that PASS, so a copy fix costs nothing unless it touches a claim. `--full` re-verifies every claim. A derivation that needs more than the raw source (a statistical model's settings, the national quantities its fit estimated, expected outputs for a seeded sample of units) gets them from the project's `appendix` in `project.json`: committed files under `data/public/` that `build.py` writes from the code, never by hand. The reviewer receives them in `appendix/`, and a claim whose derivation names one is re-verified when that file changes. It writes `FACTCHECK.md`; `verdict: PASS` only when every claim passes and the scan finds no unclaimed number (the reviewer's own remarks are advisory). So every number on the page (headline, description, chart, Methodology dialog, card, thread) must be a claim with a derivation a stranger could follow, or come straight from a cited source. Its front matter records `verified` and `reused` counts and `tree:`, the judged tree of the folder it checked (`node kit/cli/tree.mjs <slug> --worktree`), so any edit after a PASS needs a new check (cheap: the scan is free and only changed claims are paid for). The reviewer model is pinned to `claude-opus-5-5` (`--model` overrides it).

The ship gate refuses unless `AIM.md`, `CREW.md`, `JUDGE.md` exist, `JUDGE.md` and `FACTCHECK.md` both say `verdict: PASS` with a `tree` equal to `node kit/cli/tree.mjs <slug>` (the folder's tree at HEAD without `JUDGE.md`, `FACTCHECK.md`, `FACTCHECK.cache.json` and `cost.json`, the files the gates write; so the tree excludes `FACTCHECK.md` too, and a fact-check whose tree matches can be reused by /judge), `FACTCHECK.md` records `verified` and `reused` (it came from the rendered-page check), no scaffold placeholder (`DRAFT:`) is left in the folder, and `git status --porcelain projects/<dir>` is empty.

### Hard rules

- Never commit raw data: `data/raw/` is gitignored and `fetch.py` recreates it. Commit only small derived files.
- Public data only. Nothing from Kofi's employer, ever.
- No mock data, no lorem ipsum, no invented numbers in anything Kofi reviews.
- No new dependencies without a stated reason, approved by Kofi. The pinned set is in `package.json` and `kit/CONVENTIONS.md`.
- Never deploy to production, promote a deployment, or change DNS without Kofi. Preview deployments only.
- Never push without asking. Commit on a branch.
- Never use `pnpm ship --override`. The override is Kofi's call only, and the CLI refuses it in agent shells (`CLAUDECODE` set). If the gate fails, fix the failure or report it.

## Ambition (applies to every task in this repo)

This repo exists to publish work that is far more ambitious than a normal side project. Every agent working here follows these rules, whether or not a command asked for them.

1. **Altitude: work on the outcome, not the task.** Before starting, state in one sentence what should happen in the world after this ships (people act on the arbitrage, the press picks it up, someone reuses the dataset). Choose the approach that best serves that outcome, even if it differs from the literal request, and say so.
2. **Depth: do what the best practitioner would do.** Use the full primary dataset, not a sample or an aggregate. Use the field's standard methods and name them (e.g. repeat-sales index, survival curves, difference-in-differences). If a top professional would find a step naive, replace it.
3. **Range: borrow from other fields by doing their work.** When a specialist's view helps, do what that specialist actually does (their methods, sources, checks), never imitate their voice. "Write like a journalist" is banned; "find the human case behind this number and who would dispute it" is the job.
4. **Never grade your own work.** Numbers are checked by an agent that has not seen the analysis. Design is checked from screenshots by a reviewer that has not seen your reasoning. Performance is checked by CI.
5. **Treat hard targets as reasonable.** Attempt the ambitious version first (full dataset, live, interactive, fast). Only propose relaxing a target after trying it, and report what you tried and where it failed.
6. **Deeper, not bigger.** When time or budget is tight, cut scope before cutting rigour.

### The stage gates

Every project moves through: `PLAN.md` -> `/aim` -> build v1 -> `/crew` -> revise -> `/judge` -> `pnpm ship`.

- `/aim` writes `AIM.md` and rewrites `PLAN.md` (altitude + depth).
- `/crew` writes `CREW.md` (range).
- `/judge` writes `JUDGE.md` (outside judge). Its first run is full; later runs are re-runs that check the last report's must-fixes and grade only what changed since (`/judge <slug> --full` for a full one). Numbers and CI always check everything.
- `pnpm ship` refuses to deploy to production unless all three files exist, `JUDGE.md` and `FACTCHECK.md` say `verdict: PASS`, and both their judged tree hashes match the current project folder. `pnpm ship --override "<reason>"` is Kofi's call only; agents never use it.

Each command appends what it changed to the `ambition` array in the project's `cost.json`.

Specialist subagents live in `.claude/agents/`: `investigative-journalist`, `data-viz-designer`, `forensic-accountant`, `editor`. Domain experts for a specific project are generated by `/crew` from its template, not saved as permanent agents.
