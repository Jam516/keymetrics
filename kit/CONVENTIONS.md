# /trends kit conventions

Rules for anyone (human or agent) adding to `kit/`. Read `AGENTS.md` first.

## Decisions already made (do not reopen)

- Next.js 16 App Router only. Read `node_modules/next/dist/docs/` before
  writing Next-specific code. No Astro.
- Light theme only. No dark mode, no `prefers-color-scheme`, no `next-themes`.
  One exception (Kofi, 2026-12-13): `accra-after-dark` is a fixed dark page,
  because night-light imagery reads on black. It goes through a kit-level
  per-project theme (dark token values in `kit/kit.css`, chosen by
  project.json), never through project CSS, and must still pass axe contrast.
  The switch is `"theme": "dark"` in project.json: ShellBackRow renders a
  `[data-k-theme-page="dark"]` marker and `kit/kit.css` swaps every `--k-*`
  token (site frame included, via `--k-site-*`) with `:has()`; a docs
  specimen scopes it with `data-k-theme="dark"`. Ratios are recorded in
  kit.css. Night-light maps (`kit/maps/night-lights`, MapStory `stage`) use
  the `night` ramp in `kit/palettes.ts`, defined once for the WebGL LUT and
  the server's static frame.
- Look: keymetrics.world's own (Kofi, 2026-12-05; the earlier "Instrument"
  brand and its skins were removed). Every /trends page sits in the site's frame
  (SiteNav and Footer, rendered with plain kit CSS in `kit/site.css`, never
  the portfolio's Tailwind), Inter for text, Fraunces light for display
  headings and big numbers, the writing pages' 760 px reading column and
  "← Trends · date" row, and the writing reports' blue as the one data
  accent. Tokens live in `kit/kit.css`. Never touch `app/(site)`; SiteNav and
  Footer take a `classes` prop whose default is their portfolio rendering.
- URLs: `keymetrics.world/trends/<slug>`, the hub at `/trends` (newest
  first). Trends are not numbered and not a fixed set (Kofi, 2026-12-06:
  "0xTrends: insights into underrated global trends, built on public data,
  with the sources and code behind it"). A trend's folder is
  `projects/<slug>/`; kit examples are `projects/example-<slug>/` with
  `"example": true`, off the hub. Living docs at `/kit` and `/kit/<area>`.
- Public data only. Nothing from Kofi's employer. No mock data, no lorem
  ipsum, no invented numbers. Every demo cites its source, period and licence.
- Dependencies are pinned and fixed for step 4: d3-scale, d3-shape, d3-array,
  d3-geo, topojson-client, maplibre-gl and pmtiles. Do not add others. If you
  believe you need one, stop and say why in your report.

## One look

- Every trend has the same look; a project never restyles the page, and
  `project.json` has no `skin` field (the loader refuses one). Tokens:
  `--k-paper`, `--k-panel`, `--k-ink*`, `--k-muted`, `--k-rule`, `--k-grey`,
  `--k-accent` (#4f8df5, marks only: 3.25:1 on white), `--k-accent-ink`
  (#1c5cab, accent text), `--k-accent-soft`, `--k-compare` (ink-2),
  `--k-font-text` (Inter), `--k-font-display` (Fraunces, weight 300),
  `--k-text-*`, `--k-1..8`, `--k-measure`, `--k-column`, `--k-wide`,
  `--k-cat-*`, `--k-seq-*`, `--k-div-*`, `--k-good`, `--k-bad`.
- Muted text on /trends is neutral-500/#6b7280, not the site's neutral-400: the
  lighter grey fails AA contrast and /trends pages run axe in CI.
- Change colour means good or bad, never direction: `--k-good` (green) and
  `--k-bad` (brick crimson).
  A change is coloured only when the caller states which direction is
  better (`better: "up" | "down"` on DeltaBadge, Ticker items and
  Waterfall, `Column.better` on DataTable delta columns); otherwise ▲/▼ and
  the text stay ink. The old `--k-up` / `--k-down` aliases are gone.
- Chart categorical slots: four, fixed order, `--k-cat-1` is the accent
  (`categorical` in kit/palettes.ts, validated with the dataviz skill's
  `validate_palette.js`; the results are recorded there). Re-run it after
  any palette change. A fifth series folds into "Other" or small multiples.
- Components read tokens only. Never hard-code a colour or a font in a
  component. Highlight = `--k-accent`, context = `--k-grey`, text inks for
  all labels and values (never the series colour for text, except
  `--k-accent-ink` on the highlighted item).

## The one-thing page (every trend)

Every /trends project page focuses on a single visualization or tool (Kofi,
2026-12-06, after walzr.com's project pages). The shell is
`kit/project/story-shell.tsx` (StoryShell, or ShellBackRow, ShellHeader and
ShellEnd for templates with their own layout, like lookup's `head`/`end`
slots). Top to bottom:

1. The back row: "← Trends · 6 December 2026", back to the hub, then the
   trend's date (project.json `published`), and "Draft" at the right while
   it is one. No numbering anywhere: no "Day N", no "Trend #N".
2. The topic, then the title: project.json `title`, short and snappy, 2–4
   words, no number: the trend's name ("Tether Sovereignty", "House Prices
   by Street"). It must not overclaim either: a title naming the UK on
   England and Wales data is wrong.
3. The finding: project.json `hook`, 1–3 sentences of plain, first-person
   speech (what I looked at, what I found) that carry the key number, a
   claim. No jargon, no how-to text ("type your borough to…"): the tool's
   own question and hint do that job.
4. The one viz or tool: chart-story's `chartStory().chart`, the lookup tool
   with its result and context chart, the scrolly graphic, the map, the
   live dashboard. It starts above the fold on a 375×812 phone.
5. A row with the "Methodology" button and the one-line source credit
   (`card.source`).
6. The Methodology dialog (MethodsDialog, `kit/story/methods-dialog.tsx`):
   the method in short paragraphs or bullets, the caveats, the sources
   (linked, with period, retrieval date and licence) and "How I built
   this" (tools and cost). story.tsx gives the method and caveats with
   `methodology(props)` (MethodologyParts), built from `data/public` so any
   number in it is a claim; without it the dialog shows project.json
   `methods`. Jargon and method detail live here, explained.

Not on a /trends page: long prose sections (the old finding/body/caveat slots
are gone), bylines, reading time, prev/next links, a "Methods and sources"
drawer at the end, or a series number anywhere. A scrolly step or map
step is a sentence or two, not a section.

The dialog's behaviour (do not reimplement it): it is server-rendered
`open` as an ordinary `#methodology` section at the end of the page, so
readers without JavaScript, the fact-check scan and screenshot reviewers all
see it, and the Methodology button is a plain link to it. The small client
island (`kit/story/methods-trigger.tsx`) closes it on load and opens it as a
native modal `<dialog>`: Esc and the Close button close it, so does a click
on the backdrop, and focus returns to the button. A page may hold only one
dialog id (`id` on MethodsDialog and MethodsButton when a docs page shows two).

## Chart grammar (every chart)

- Wrap in `<ChartFrame>` (kit/components/story.tsx) with a subtitle
  (measure, unit, period) and an `alt` that states the finding. The page's
  one chart sits under the hook, so it has no `title` (it would repeat the
  finding) and no `source` (the shell's credit row is right under it). Any
  other chart on a page (a
  lookup's context chart, a result's chart, a docs specimen) keeps a
  `title` that states what it shows and its source line with the
  keymetrics.world · @0xKofi credit.
- Direct labels, no legends. One highlight against grey: one accent thing
  per chart. What it is compared with (e.g. "the cheapest") is
  `--k-ink-2` with ink labels, never a second accent (RankedBars `compare`). Annotate the one
  point that matters (bracket, callout or marker). Few gridlines, no chart junk.
- Server-rendered SVG or HTML: zero client JS unless the chart is an island
  people interact with. Islands are `"use client"` files, kept small, and they
  render meaningful server HTML first (works with JS off).
- Tabular figures (`font-variant-numeric: tabular-nums`) for every number.
  Values use `--k-font-mono` (now Inter, the text face). Labels must be at least 12px at 375px.
- Mobile first: design at 375px, then 1440px. No horizontal scroll.
  SVGs use a viewBox and scale. Text inside SVG must stay ≥12px at 375px, so
  render text in HTML overlays or pick viewBox widths that keep it legible.
- Motion: 150–250 ms ease-out, and nothing moves under
  `prefers-reduced-motion`.
- A project page runs the pre-judge self-check (a description of at most 3
  plain sentences, the method in the dialog, ties, rounding, scope, index
  bases, overclaiming words, link cues, 375 px) in
  `.claude/skills/build-trend/SKILL.md` section 5 before its first `pnpm check`.

## Social cards

- One frame for every card (`kit/share/card-frame.tsx`): "0xTrends · 6
  December 2026" (the series and the trend's date) and the globe +
  keymetrics.world at the top, the trend's short title in Fraunces light at
  the bottom, nothing else in words. Sizes: 1200×630 (og:image), 1600×900
  (X hero), 1080×1350 (4:5 portrait), and the hub's card at `/trends/card`
  with the newest trends' visuals as tiles (up to eight). Text is sized to
  read where the card is seen (X shows it ~500 px wide).
- The visual between is the project's: `projects/<dir>/card.tsx`, a
  Satori-drawn element (contract: `CardModule` in `kit/project/story.ts`),
  made from the project's own `data/public` files. Art, not a chart: no
  axes, few or no labels, the one highlight in `ink.accent` and the rest
  `ink.grey`; any number it shows is already a claim. `card.alt` says what
  the image shows. `pnpm new` scaffolds a card.tsx that returns the kit's
  default (`card.bars` as columns, else `card.big`), so nothing ships blank.
- Fonts for Satori are static cuts of the pages' faces in `kit/fonts/og/`
  (`make-static.py`). Lookup result cards keep the number card
  (`kit/share/og.tsx`).

## Files and ownership

- Components live in `kit/<area>/` (for example `kit/charts/line.tsx`). Each
  area has its own CSS file next to the components (`kit/charts/charts.css`),
  imported once, by `app/(trends)/layout.tsx`, never by the component: a CSS
  file a component imports becomes its own render-blocking request on every
  page that uses it (one more stylesheet costs ~20-40 ms of simulated LCP).
  Only rare, heavy areas (`kit/live`, `kit/maps`) import their own. Class
  prefix: `k-<area>-`. Do not edit `kit/kit.css` unless you own it.
- Demo data: `kit/demo/<name>.ts`, small derived values only, with
  `source`, `url`, `retrieved` (ISO date) and `licence` fields. Never commit
  raw downloads. Scripts that fetch or derive them go in `kit/demo/scripts/`
  (Python with uv, or Node). Write raw files to `kit/demo/.raw/` (gitignored).
- Docs: each area gets its own living-docs page at
  `app/(trends)/kit/<area>/page.tsx` (noindex metadata, like `/kit`). It shows
  every component with real data and a short usage note with the props.
- Do not edit `app/(trends)/kit/page.tsx`, `app/(trends)/layout.tsx`,
  `package.json` or the lockfile. The integrator links the area pages, and
  the integrator (only) may add or change `package.json` scripts (e.g.
  `predev`/`prebuild` hooks); dependencies stay fixed.

## Runtime data (live, map and lookup pages)

- Small data is committed: a project's `data/public/` (within its
  `kit/cli/budgets.mjs` budget) or `public/kit-data/` for kit demos. Server
  components import it; client islands fetch it as static files.
- Large partitioned data lives on R2, never in the repo or the build. A
  lookup uses remote mode (`LookupData.remote`, `kit/templates/lookup/remote.ts`):
  one gzipped JSON file per partition, uploaded with `Content-Encoding: gzip`
  under a versioned prefix (`v1/…`; bump it on a schema change, never
  overwrite). The base URL is an env var the project names (e.g.
  `STREET_TICKER_DATA_URL`); code never hard-codes it.
- Browsers never fetch R2: they read the same-origin route
  `/trends/<slug>/data/<partition>` (CDN-cached, ISR one day), so there is no
  CORS rule and r2.dev's rate limit is shielded. Partition names are
  validated (`isPartitionName`, default `^[a-z0-9]{1,8}$`) before they touch
  a path or URL; anything else is a 404.
- Result pages `/trends/<slug>/<key>` and their cards render on demand and are
  cached; only `remote.prerender()` keys (e.g. a leaderboard) are built ahead.
- Dev and pages built before upload: set the env var to `file:///…` (a
  folder of the same files, gzip or plain) or give `localDir`. The kit's
  fixture is `kit/demo/street-ticker/` (real data, labelled as a fixture),
  demo at `/kit/templates/lookup/remote`. A `localDir` read at request time
  in production must be listed in `outputFileTracingIncludes` (next.config.ts).

## Gates before you report

1. `pnpm typecheck` and `pnpm lint` pass.
2. `pnpm build` passes, and the JS for your area page is within budget:
   chart story pages ≤210 KB gzipped; map pages may lazy-load maplibre-gl,
   but the first-load JS must stay within budget.
3. Screenshots of your area page at 375px and 1440px (headless Chrome:
   `"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new
   --hide-scrollbars --virtual-time-budget=20000 --window-size=W,H
   --screenshot=<abs path> <url>`; for 375px, wrap the page in a 375px
   iframe, because Chrome's window can't go below ~500px). Look at them and fix
   overlaps, clipping and illegible text yourself before reporting.
4. Commit on your branch with a clear message ending with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
