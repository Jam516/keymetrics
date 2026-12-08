/*
 * Lookup template: shared (server + client) types. No React, no Node APIs.
 */
import type { DeltaBetter } from "@/kit/numbers/delta-badge"

import type { NumFormat } from "@/kit/numbers/format"

/** One answer the reader can look up. Serialisable. */
export type LookupRow = {
  /** URL slug, unique: /<base>/<key>. */
  key: string
  /** Full name, shown and matched. */
  name: string
  /** Shorter chart label. */
  label?: string
  value: number
  /** Extra names that should match (old names, abbreviations, postcodes). */
  aliases?: string[]
  /**
   * 1-based rank, highest value first. Optional for inline data (the island
   * ranks the rows itself); required in partitioned files, where the client
   * never holds every row.
   */
  rank?: number
  /** Shares its value with another row ("joint 4th"). Set it with `rank` in partitioned files. */
  tie?: boolean
  /**
   * A change for a DeltaBadge, where the data has one. `better` follows the
   * DeltaBadge rule: "up" or "down" colours the change good/bad; omit it (or
   * null) and the change stays ink.
   */
  delta?: { value: number; period: string; better?: DeltaBetter }
}

/** One entry of a match index: the key, its display name, and other names. */
export type IndexEntry = { key: string; name: string; aliases?: string[] }

/**
 * The prebuilt match index for partitioned data, a small static JSON file
 * fetched on first focus. Entries are tuples to keep it small:
 * [key, name, partition index, ...aliases].
 */
export type PartitionedIndex = {
  v: 1
  /** Partition ids; a result file is the `partition` URL pattern with {part} replaced. */
  partitions: string[]
  /** Row count across every partition (for "ranks Nth of N"). */
  total: number
  entries: [key: string, name: string, part: number, ...aliases: string[]][]
}

/** One result file: every row in one partition, keyed by row key. */
export type PartitionFile = {
  v: 1
  partition: string
  rows: Record<string, LookupRow>
}

/** How the client gets a result row once the matcher picks a key. */
export type LookupResolve =
  /** Every row ships with the page (small data: up to a few thousand rows). */
  | { mode: "inline"; rows: LookupRow[] }
  /**
   * Big data: the index is fetched lazily (first focus), and a result's
   * partition file is fetched on match, then cached. `partition` is a URL
   * pattern such as "/kit-data/lookup/rent/{part}.json".
   */
  | { mode: "partitioned"; index: string; partition: string; total: number }

/**
 * Text for a result, as templates with {placeholders}, so the client can fill
 * them without functions crossing the server/client boundary:
 * {name} {label} {value} {rank} {total} {rel} (e.g. "£400 above London's median").
 */
export type LookupText = {
  /** One line under the big number, e.g. "a month for a one-bed in {name}". */
  context: string
  /** Prefilled post text for ShareResult. */
  post: string
  /** Alt text of the result's social card. */
  cardAlt: string
}

/** Serialisable props for the client island. */
export type LookupIslandProps = {
  /** Path the result keys hang off, e.g. "/kit/templates/lookup". */
  base: string
  /** Origin for canonical share URLs, e.g. "https://keymetrics.world". */
  site: string
  /** Form action with JS off: a route handler that redirects ?q= to /<base>/<key>. */
  findAction: string
  question: string
  /** The question's heading level: "h1" when it is the page's heading (result pages), "h2" under a page headline. */
  questionTag?: "h1" | "h2"
  placeholder: string
  hint: string
  format: NumFormat
  median: { value: number; label: string }
  text: LookupText
  resolve: LookupResolve
  /** The RankedBars id whose row is marked as the reader's. */
  chartId: string
  /** Result rendered on the server (a /<base>/<key> page). */
  initial?: LookupRow
  /** Social card URL pattern, e.g. "/kit/templates/lookup/{key}/card" (a prerendered route handler). */
  card: string
  /** Singular noun for messages, e.g. "borough". */
  noun: string
}
