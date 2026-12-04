import type { LookupData } from "@/kit/templates/lookup/project"
import type { LookupRow } from "@/kit/templates/lookup/types"

import rowsJson from "./data/public/rows.json"

/*
 * Lookup data for Day 2: street-ticker (project.json lookup.data; scaffolded
 * by pnpm new). Every placeholder starts with the draft marker (DRAFT and a
 * colon); pnpm ship refuses while any is left.
 *
 * Data: build.py writes data/public/rows.json as LookupRow[]
 * ({ key, name, label?, value, aliases? }[]); keys are URL slugs, and "card"
 * and "find" are reserved. A few thousand rows ship inline; beyond that, use
 * `partitioned` (see LookupData in kit/templates/lookup/project.tsx).
 */

const rows = rowsJson as LookupRow[]
const sorted = rows.map((r) => r.value).sort((a, b) => a - b)
// The median of the rows; replace it with the source's own figure if it publishes one.
const median = sorted.length
  ? sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
  : 0

const data: LookupData = {
  rows,
  format: {},
  median: { value: median, label: "DRAFT: median label" },
  text: {
    context: "DRAFT: line under the big number for {name}",
    post: "DRAFT: share text, e.g. {name}: {value}, {rank} of {total}, {rel}.",
    cardAlt: "DRAFT: card alt for {name}, stating its finding: {value}.",
  },
  chart: {
    title: "DRAFT: the chart title states the finding, with its number",
    subtitle: "DRAFT: measure, unit, period",
    source: "DRAFT: source",
    alt: "DRAFT: a text alternative that states the finding",
    rows: rows.map((r) => ({ name: r.name, label: r.label, value: r.value, key: r.key })),
  },
  card: (row) => ({
    before: `DRAFT: ${row.name}`,
    big: String(row.value),
    after: "DRAFT: after the number",
    source: "DRAFT: short source line",
    alt: `DRAFT: card alt for ${row.name}`,
  }),
  meta: (row) => ({
    title: `DRAFT: result title for ${row.name}, stating its number`,
    description: `DRAFT: result description for ${row.name}`,
  }),
}

export default data
