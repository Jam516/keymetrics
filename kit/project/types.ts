/**
 * The project contract for 0xTrends: insights into underrated global trends,
 * built on public data, with the sources and code behind it. Trends are not
 * numbered and not a fixed set; the hub lists them newest first.
 *
 * Each trend lives in `projects/<slug>/` (the kit's own examples in
 * `projects/example-<slug>/`, with `example: true`, left off the hub):
 *   project.json   this Project shape (validated by kit/project/load.ts)
 *   story.tsx      the story body: a default-exported server component that
 *                  composes kit components (TSX, not MDX: no extra deps, and
 *                  agents write it as easily)
 *   data/public/   small derived files the page imports (committed)
 *   data/raw/      gitignored; fetch.py recreates it
 *   analysis/      notebooks, SQL, scripts
 *   FACTCHECK.md, PLAN.md, cost.json
 *   lookup.ts      template "lookup" only: the data module named in
 *                  project.json `lookup.data` (see LookupSpec)
 *
 * Pages are served at /trends/<slug>, with the card (og:image, alt = card.alt) at
 * /trends/<slug>/card. Drafts render on previews and in dev, and return 404 in
 * production (VERCEL_ENV === "production").
 *
 * Template "lookup" adds, per result key: /trends/<slug>/<key> (a prerendered
 * page with its own title and description), /trends/<slug>/<key>/card (its
 * 1200×630 card), and /trends/<slug>/find?q= (the JS-off form target, a 303 to
 * the best match). The story.tsx default export is the story under the
 * context chart. Keys "card", "find" and "data" are reserved. With remote
 * data (LookupData.remote) result pages and cards render on demand and are
 * cached, and /trends/<slug>/data/<partition> serves the partition files to the
 * browser (kit/templates/lookup/remote.ts).
 */
export type TemplateId =
  | "chart-story"
  | "scrolly"
  | "lookup"
  | "live"
  | "map-story"

export type ProjectStatus = "draft" | "ready" | "live"

/** project.json `theme`: only "dark" exists; omit it for the light look. */
export type ProjectTheme = "dark"

export type ProjectSource = {
  name: string
  url: string
  /** Period the data covers, e.g. "Apr 2025 – Mar 2026" (use formatPeriod). */
  period: string
  /** ISO date the data was retrieved. */
  retrieved: string
  licence: string
  note?: string
}

/**
 * project.json `lookup` block, required when template is "lookup".
 *
 * `data` names a module in the project folder, e.g. "lookup.ts", whose
 * default export is a LookupData (kit/templates/lookup/project.tsx): the rows
 * (inline, a partitioned index and files under public/, or `remote`
 * partition files on a data host with the project's own result component;
 * see kit/templates/lookup/remote.ts), the number
 * format, median, result text, context chart, and per-result card and
 * metadata. gen-registry adds it to kit/project/registry.ts.
 */
export type LookupSpec = {
  /** Data module, relative to the project folder, e.g. "lookup.ts". */
  data: string
  /** The question above the input, e.g. "What does a one-bed cost in your borough?" */
  question: string
  placeholder: string
  /** Line under the input, e.g. "Type a London borough: Hackney, Croydon…" */
  hint: string
  /** Singular noun for messages, e.g. "borough". */
  noun: string
  /**
   * pnpm check: how the reviewer re-derives a sampled data row (a result page
   * or table row; kit/cli/check.mjs sampleClaims). Placeholders: {page},
   * {row}, {figures}. Default: re-derive each figure following `methods`.
   */
  sampleDerivation?: string
  /** pnpm check: the `sources` index a sampled row comes from (default 0). */
  sampleSourceIndex?: number
}

/** A number the story states, re-derived by the fact-check gate (pnpm check). */
export type Claim = {
  id: string
  /** The sentence as published. */
  text: string
  value: number
  unit?: string
  /** Which source and how to re-derive it, in plain words. */
  derivation: string
  sourceIndex: number
}

/** Fields for the 1200×630 card and its variants (pnpm assets). */
export type CardSpec = {
  before: string
  big: string
  suffix?: string
  after: string
  bars?: { label: string; value: number; display: string; hi?: boolean }[]
  /** Short source line for the card, e.g. "ONS · Apr 2025–Mar 2026". */
  source: string
  /** Alt text stating the finding. */
  alt: string
}

export type Project = {
  slug: string
  /**
   * A kit example (projects/example-<slug>/): renders at /trends/<slug> like a
   * trend, but the hub and its card leave it out.
   */
  example?: boolean
  /**
   * Kept off the hub and its card, but still rendered at /trends/<slug> (a
   * shipped trend kept as reference rather than deleted).
   */
  unlisted?: boolean
  /**
   * Short and snappy, 2–4 words, no number: the trend's name, e.g. "Tether
   * Sovereignty". The page's h1, the hub entry and the cards' title.
   */
  title: string
  /**
   * The finding, under the title: 1–3 plain first-person sentences with the
   * key number (a claim), no jargon, no how-to. The page's description, the
   * hub line and the thread's opening.
   */
  hook: string
  /** Kicker topic, e.g. "Housing". */
  topic: string
  template: TemplateId
  /**
   * The page theme. Omitted: the one light look. "dark" is the single
   * exception (Kofi, 2026-12-13; accra-after-dark, where night-light imagery
   * reads on black): the whole page, site header and footer included, takes
   * the dark token values in kit/kit.css. Fixed, never prefers-color-scheme.
   */
  theme?: ProjectTheme
  status: ProjectStatus
  /**
   * ISO date shown on the page ("← Trends · 6 December 2026") and the
   * cards. Required: the planned date while a draft; pnpm ship sets it to the
   * ship date. The hub sorts on it, newest first.
   */
  published: string
  updated?: string
  readingMinutes?: number
  sources: ProjectSource[]
  methods: string
  claims: Claim[]
  card: CardSpec
  /** Link to the analysis code. */
  code?: string
  /**
   * Tools named in "How I built this". Added in kit/day0-core: the footer
   * needs them and nothing else in the contract carries them. Build time,
   * tokens and dollars come from the project's cost.json (BuildCost shape).
   */
  tools?: { name: string; url?: string }[]
  /**
   * pnpm check: committed files under data/public/ (e.g. "data/public/street_model.json") the
   * fact-check reviewer gets in appendix/, for derivations that need more than the raw source: a
   * model's settings and the quantities its fit estimated, written by build.py from the code. A
   * claim whose derivation names one is re-verified when that file changes.
   */
  appendix?: string[]
  /** pnpm check, for a page that is not a lookup: as LookupSpec.sampleDerivation. */
  sampleDerivation?: string
  sampleSourceIndex?: number
  /** Template "lookup" only (required there): see LookupSpec. */
  lookup?: LookupSpec
}
