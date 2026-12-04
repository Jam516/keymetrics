import { boroughOneBed } from "@/kit/demo/borough-rent-pay"
import { londonRent } from "@/kit/demo/london-rent"
import type { LookupRow } from "@/kit/templates/lookup/types"

/**
 * Lookup template demo rows: London one-bed rents by borough (real data).
 *
 * value  median agreed one-bed rent, £/month, Apr 2025–Mar 2026
 *        (ONS, Private rental market in London; VOA rent officers' records)
 * delta  change in the average one-bed rent, Oct 2021 → Oct 2026
 *        (ONS, Price Index of Private Rents). A different measure from the
 *        median above, so it is shown as a change only. City of London has
 *        no PIPR one-bed series, so it has no delta.
 * part   Inner or Outer London, ONS statistical definition (Haringey and
 *        Newham inner, Greenwich outer), used to split the partitioned demo.
 * Licence (both): Open Government Licence v3.0.
 */

/** ONS Inner London (statistical): 13 boroughs plus the City. */
export const innerLondon = new Set([
  "Camden",
  "City of London",
  "Hackney",
  "Hammersmith and Fulham",
  "Haringey",
  "Islington",
  "Kensington and Chelsea",
  "Lambeth",
  "Lewisham",
  "Newham",
  "Southwark",
  "Tower Hamlets",
  "Wandsworth",
  "Westminster",
])

/** URL key: lowercase, "&" → "and", other punctuation → "-". Same rule as kit/share/rent-share. */
export const keyOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const pipr = new Map<string, { before: number; after: number }>(
  boroughOneBed.rows.map((r) => [r.name, r])
)

export const rentLookup = {
  source: londonRent.source,
  licence: londonRent.licence,
  median: londonRent.londonMedian,
  deltaPeriod: "Oct 2021–Oct 2026",
  rows: londonRent.rows.map((r): LookupRow & { part: "inner" | "outer" } => {
    const p = pipr.get(r.name)
    return {
      key: keyOf(r.name),
      name: r.name,
      label: r.label,
      value: r.value,
      rank: 1 + londonRent.rows.filter((o) => o.value > r.value).length,
      tie: londonRent.rows.filter((o) => o.value === r.value).length > 1 || undefined,
      delta: p
        ? {
            value: Number((((p.after - p.before) / p.before) * 100).toFixed(1)),
            // Named in full: a different measure (average, PIPR) and period from
            // the median beside it, so the reader is never left to assume it is
            // the same rent.
            period: "average one-bed rent, Oct\u00a02021–\u2060Oct\u00a02026 (ONS PIPR)", // the dates never split across lines
            // No `better`: whether a rent rise is good depends on who reads it,
            // so the change stays ink (kit rule: colour only when better is set).
          }
        : undefined,
      part: innerLondon.has(r.name) ? "inner" : "outer",
    }
  }),
}
