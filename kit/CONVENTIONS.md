# /20 kit conventions

Rules for anyone (human or agent) adding to `kit/`. Read `AGENTS.md` first.

## Decisions already made (do not reopen)

- Next.js 16 App Router only. Read `node_modules/next/dist/docs/` before
  writing Next-specific code. No Astro.
- Light theme only. No dark mode, no `prefers-color-scheme`, no `next-themes`.
  A skin may darken its hero band on the page (a skin slot) and the matching
  masthead band on its social cards; never the page body, the charts, or the
  rest of a card.
- Brand: "Instrument". The design tokens live in `kit/kit.css`. The /20 brand
  stays inside the `(twenty)` route group; never touch `app/(site)`.
- URLs: `keymetrics.world/20/<slug>`. Living docs at `/kit` and `/kit/<area>`.
- Public data only. Nothing from Kofi's employer. No mock data, no lorem
  ipsum, no invented numbers. Every demo cites its source, period and licence.
- Dependencies are pinned and fixed for step 4: d3-scale, d3-shape, d3-array,
  d3-geo, topojson-client, maplibre-gl and pmtiles. Do not add others. If you
  believe you need one, stop and say why in your report.

## Skeleton vs skin

- Skeleton (never per-project): grid, spacing, type scale, chart grammar,
  byline, source block, Day N/20 mark. Tokens: `--k-paper`, `--k-ink*`,
  `--k-muted`, `--k-rule`, `--k-grey`, `--k-text-*`, `--k-1..8`, `--k-measure`,
  `--k-column`, `--k-wide`, `--k-cat-*`, `--k-seq-*`, `--k-div-*`,
  `--k-good`, `--k-bad`.
- Skin tokens (per project, set under `[data-skin]`): `--k-accent`,
  `--k-accent-ink`, `--k-accent-soft`, `--k-font-display`,
  `--k-display-weight`, `--k-display-track`, `--k-display-scale`, the hero
  and motif slots (`--k-hero-*`, `--k-motif*`, `--k-stat-*`), and the
  below-the-hero motif slots `--k-frame-rule` / `--k-frame-rule-width` /
  `--k-frame-rule-image` (chart frame top rule, default 2px ink; Terminal:
  a 3px double rule), the type slots `--k-chart-label-font` (names and
  labels in charts and tables), `--k-chart-title-font` /
  `--k-chart-title-case` / `--k-chart-title-size` / `--k-chart-title-track`
  (the ChartFrame title; Terminal: caps mono), and
  `--k-card-bar` (social card bar, default the accent), `--k-card-band` +
  `--k-card-head-*` (a dark masthead band on the card, After Dark) and
  `--k-card-tag` + `--k-card-tag-*` (the card's number on a price tag,
  Storefront), which mirror `band` / `tag` in `skinOgAccent`, and
  `--k-card-line-scale` / `--k-card-big-scale` (the HTML card's sentence and
  number size in the display face; keep them in step with the skin's
  `lineScale` / `bigScale` in `kit/share/og.tsx`, and check the card on
  /kit/skins: it has no fit step, so nothing may overflow at any width from
  300 to 1200 px). Each skin's accent
  must be clearly distinct from every other skin's, from good/bad and from
  the chart ramps.
- Change colour means good or bad, never direction. `--k-good` (green) and
  `--k-bad` (brick crimson) are skeleton tokens; skins never override them.
  A change is coloured only when the caller states which direction is
  better (`better: "up" | "down"` on DeltaBadge, Ticker items and
  Waterfall, `Column.better` on DataTable delta columns); otherwise ▲/▼ and
  the text stay ink. The old `--k-up` / `--k-down` aliases are gone.
- Chart categorical slots: `--k-cat-1` is the skin accent. When a skin's
  accent collides with another slot (OKLab ΔE < 0.10), the skin may override
  that `--k-cat-N` in its block, and must re-run
  `validate_palette.js "<4 hexes>" --mode light --surface "#f9fafb" --pairs all`
  and record the set in `skinCategorical` (kit/palettes.ts). Terminal does
  this: cat-3 is violet `#8a4fc9`, because cyan sits on the house teal.
- Components read tokens only. Never hard-code a colour or a font in a
  component. Highlight = `--k-accent`, context = `--k-grey`, text inks for
  all labels and values (never the series colour for text, except
  `--k-accent-ink` on the highlighted item).

## Chart grammar (every chart)

- Wrap in `<ChartFrame>` (kit/components/story.tsx): the title states the
  finding, plus a subtitle (measure, unit, period), the source line, the
  keymetrics.world · @0xKofi credit and the Day mark. Give it an `alt` that
  states the finding. One Day mark per page: pass `day` to the page's first
  chart only (on a lookup result page that is the result's chart; the story
  gets `resultKey` in its props and leaves `day` off).
- Direct labels, no legends. One highlight against grey: one accent thing
  per chart. What it is compared with (e.g. "the cheapest") is
  `--k-ink-2` with ink labels, never a second accent (RankedBars `compare`);
  a skin whose accent is itself dark sets `--k-compare` lighter (Treasury:
  `--k-muted`). Annotate the one
  point that matters (bracket, callout or marker). Few gridlines, no chart junk.
- Server-rendered SVG or HTML: zero client JS unless the chart is an island
  people interact with. Islands are `"use client"` files, kept small, and they
  render meaningful server HTML first (works with JS off).
- Tabular figures (`font-variant-numeric: tabular-nums`) for every number.
  Values use `--k-font-mono`. Labels must be at least 12px at 375px.
- Mobile first: design at 375px, then 1440px. No horizontal scroll.
  SVGs use a viewBox and scale. Text inside SVG must stay ≥12px at 375px, so
  render text in HTML overlays or pick viewBox widths that keep it legible.
- Motion: 150–250 ms ease-out, and nothing moves under
  `prefers-reduced-motion`.
- A project page runs the pre-judge self-check (ties, rounding, scope,
  index bases, overclaiming words, link cues, 375 px) in
  `.claude/skills/build-day/SKILL.md` section 5 before its first `pnpm check`.

## Files and ownership

- Components live in `kit/<area>/` (for example `kit/charts/line.tsx`). Each
  area has its own CSS file next to the components (`kit/charts/charts.css`),
  imported once, by `app/(twenty)/layout.tsx`, never by the component: a CSS
  file a component imports becomes its own render-blocking request on every
  page that uses it (one more stylesheet costs ~20-40 ms of simulated LCP).
  Only rare, heavy areas (`kit/live`, `kit/maps`) import their own. Class
  prefix: `k-<area>-`. Do not edit `kit/kit.css` unless you own it.
- Demo data: `kit/demo/<name>.ts`, small derived values only, with
  `source`, `url`, `retrieved` (ISO date) and `licence` fields. Never commit
  raw downloads. Scripts that fetch or derive them go in `kit/demo/scripts/`
  (Python with uv, or Node). Write raw files to `kit/demo/.raw/` (gitignored).
- Docs: each area gets its own living-docs page at
  `app/(twenty)/kit/<area>/page.tsx` (noindex metadata, like `/kit`). It shows
  every component with real data, at least two skins (`<SkinScope>`), and a
  short usage note with the props.
- Do not edit `app/(twenty)/kit/page.tsx`, `app/(twenty)/layout.tsx`,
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
  `/20/<slug>/data/<partition>` (CDN-cached, ISR one day), so there is no
  CORS rule and r2.dev's rate limit is shielded. Partition names are
  validated (`isPartitionName`, default `^[a-z0-9]{1,8}$`) before they touch
  a path or URL; anything else is a 404.
- Result pages `/20/<slug>/<key>` and their cards render on demand and are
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
