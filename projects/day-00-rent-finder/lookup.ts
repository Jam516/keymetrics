import { gbp } from "@/kit/demo/london-rent"
import { rentLookup } from "@/kit/demo/lookup-rent"
import { rentCard } from "@/kit/share/rent-share"
import type { LookupData } from "@/kit/templates/lookup/project"
import type { LookupRow } from "@/kit/templates/lookup/types"

/*
 * Lookup data for the Day 0 rent finder (project.json lookup.data). Real
 * data: ONS median agreed one-bed rents by London borough, Apr 2025–Mar 2026,
 * with the five-year PIPR change (kit/demo/lookup-rent.ts). Inline rows: 33
 * boroughs is small.
 */

const rows: LookupRow[] = rentLookup.rows.map(({ part: _part, ...r }) => {
  void _part
  return r
})
const top = rows.reduce((a, b) => (b.value > a.value ? b : a))
const min = Math.min(...rows.map((r) => r.value))
const cheapest = rows.filter((r) => r.value === min).map((r) => r.name)
const ratio = (top.value / min).toFixed(1)
const and = (xs: string[]) => xs.join(", ").replace(/, ([^,]*)$/, " and $1")
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

const data: LookupData = {
  rows,
  format: { prefix: "£" },
  median: { value: rentLookup.median, label: "London's median" },
  text: {
    context: "a month for a one-bed in {name}, the median agreed rent",
    post: "A one-bed in {name} costs {value} a month: {rank} of {total} London boroughs, {rel}.",
    cardAlt: `Social card: a one-bed in {name} costs {value} a month, compared with London's cheapest borough rent of ${gbp(min)}.`,
  },
  chart: {
    title: `The priciest borough costs ${ratio}× the cheapest`,
    subtitle: "Median monthly rent, one-bedroom homes, by London borough, Apr 2025–Mar 2026",
    source: `${rentLookup.source}. Agreed rents, not asking prices. ${rentLookup.licence}.`,
    alt: `Ranked bar chart of median one-bed rent in London's 33 boroughs. ${top.name} is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(min)} paid in ${and(cheapest)}. The London median is ${gbp(rentLookup.median)}.`,
    rows: rows.map((r) => ({ name: r.name, label: r.label, value: r.value, key: r.key })),
    highlight: [top.name],
    compare: cheapest,
    reference: { value: rentLookup.median, label: `London median ${gbp(rentLookup.median)}` },
    noun: "boroughs",
  },
  card: (row) => {
    const c = rentCard(row.key)!
    return { before: c.before, big: c.big, suffix: c.suffix, after: c.after, bars: c.bars, source: c.source, alt: c.alt }
  },
  meta: (row) => {
    const diff = row.value - rentLookup.median
    const rel =
      diff === 0
        ? "exactly London's median"
        : `${gbp(Math.abs(diff))} ${diff > 0 ? "above" : "below"} London's median of ${gbp(rentLookup.median)}`
    return {
      title: `A one-bed in ${row.name} costs ${gbp(row.value)} a month, ${row.tie ? "joint " : ""}${ordinal(row.rank!)} of 33 London boroughs`,
      description: `Median agreed one-bed rent in ${row.name}, Apr 2025–Mar 2026: ${gbp(row.value)} a month, ${rel}. ONS data.`,
    }
  },
}

export default data
