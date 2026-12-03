/**
 * The project contract for "20 Days, 20 Data Stories".
 *
 * Each project lives in `projects/day-NN-<slug>/`:
 *   project.json   this Project shape (validated by kit/project/load.ts)
 *   story.tsx      the story body: a default-exported server component that
 *                  composes kit components (TSX, not MDX: no extra deps, and
 *                  agents write it as easily)
 *   data/public/   small derived files the page imports (committed)
 *   data/raw/      gitignored; fetch.py recreates it
 *   analysis/      notebooks, SQL, scripts
 *   FACTCHECK.md, PLAN.md, cost.json
 *
 * Pages are served at /20/<slug>. Drafts render on previews and in dev, and
 * return 404 in production (VERCEL_ENV === "production").
 */
import type { SkinId } from "@/kit/skins"

export type TemplateId =
  | "chart-story"
  | "scrolly"
  | "lookup"
  | "live"
  | "map-story"

export type ProjectStatus = "draft" | "ready" | "live"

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
  day: number
  slug: string
  /** States the finding, not the topic. */
  title: string
  /** One-line hook for the hub, cards and the thread. */
  hook: string
  /** Kicker topic, e.g. "Housing". */
  topic: string
  template: TemplateId
  skin: SkinId
  status: ProjectStatus
  /** ISO date; required once status is "live". */
  published?: string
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
}
