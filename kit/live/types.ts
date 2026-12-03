/**
 * The live-snapshot contract. A scheduled job (kit/demo/scripts/snapshot-*.mjs,
 * later Vercel Cron or GitHub Actions writing to R2) produces one JSON file in
 * this shape; the page bakes the last one in at build time and polls the file.
 */

/** Which direction is good; null when neither is (the change stays ink). */
export type Better = "up" | "down" | null

export type LiveSnapshot = {
  /** ISO time the job wrote the file. The hook uses it as the change marker. */
  generatedAt: string
  source: { name: string; url: string; note?: string }
  licence: { name: string; url: string }
  region: string
  /** The headline figure for the latest period. */
  current: {
    label: string
    unit: string
    value: number
    /** Value one period earlier, for the delta. */
    prev: number | null
    from: string
    to: string
    /** Source's own band, e.g. "very high". */
    index?: string
    /** True when the value is a forecast, not yet a published actual. */
    estimate?: boolean
    better: Better
  }
  /** A breakdown of the current period (shares that sum to ~100). */
  mix: {
    from: string
    to: string
    unit: string
    items: {
      key: string
      label: string
      value: number
      prev: number | null
      better: Better
    }[]
  }
  /** Recent history of the headline figure, oldest first. e = estimate. */
  history: { t: string; v: number; e?: boolean }[]
}

export type SnapshotStatus = "live" | "stale" | "offline"
