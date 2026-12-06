import { gbp } from "@/kit/demo/london-rent"
import { rentLookup } from "@/kit/demo/lookup-rent"
import type { LookupData } from "@/kit/templates/lookup/project"
import type { LookupRow } from "@/kit/templates/lookup/types"

/*
 * Lookup data for the kit's example rent finder (project.json lookup.data). Real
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
const median = rentLookup.median
/** "£400 above London's median" / "exactly London's median": the result text's comparison. */
const vsMedian = (value: number) => {
  const diff = value - median
  return diff === 0 ? "exactly London’s median" : `${gbp(Math.abs(diff))} ${diff > 0 ? "above" : "below"} London’s median`
}
/** Short name for a card bar: "K&C" for "X and Y", otherwise the first word. */
const shortName = (name: string) =>
  / and /.test(name)
    ? name
        .split(" and ")
        .map((w) => w[0])
        .join("&")
    : name.split(" ")[0]
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

const data: LookupData = {
  rows,
  format: { prefix: "£" },
  median: { value: rentLookup.median, label: "London’s median" },
  text: {
    context: "a month for a one-bed in {name}, the median agreed rent",
    post: "A one-bed in {name} costs {value} a month: {rank} of {total} London boroughs, {rel}.",
    cardAlt: `Social card: a one-bed in {name} costs {value} a month, {rel} of ${gbp(median)}.`,
  },
  chart: {
    title: `The priciest borough costs ${ratio}× the cheapest`,
    subtitle: "Median monthly rent, one-bedroom homes, by London borough, Apr 2025–Mar 2026",
    source: `${rentLookup.source}. Agreed rents, not asking prices. ${rentLookup.licence}.`,
    alt: `Ranked bar chart of median one-bed rent in London’s 33 boroughs. ${top.name} is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(min)} paid in ${and(cheapest)}. The London median is ${gbp(rentLookup.median)}.`,
    rows: rows.map((r) => ({ name: r.name, label: r.label, value: r.value, key: r.key })),
    highlight: [top.name],
    compare: cheapest,
    reference: { value: rentLookup.median, label: `London median ${gbp(rentLookup.median)}` },
    noun: "boroughs",
  },
  // The result's card makes the same comparison as the result text: the
  // borough's rent against London's median, never a different yardstick.
  card: (row) => ({
    before: `A one-bed in ${row.name.replace(" and ", " & ")} costs`,
    big: gbp(row.value),
    after: `a month, ${vsMedian(row.value)}`,
    bars: [
      { label: shortName(row.name), value: row.value, display: gbp(row.value), hi: true },
      { label: "Median", value: median, display: gbp(median) },
    ],
    source: "ONS · Apr 2025–Mar 2026",
    alt: `A one-bed in ${row.name} costs ${gbp(row.value)} a month, ${vsMedian(row.value)} of ${gbp(median)}.`,
  }),
  meta: (row) => {
    const rel = `${vsMedian(row.value)} of ${gbp(median)}`
    return {
      title: `A one-bed in ${row.name} costs ${gbp(row.value)} a month, ${row.tie ? "joint " : ""}${ordinal(row.rank!)} of 33 London boroughs`,
      description: `Median agreed one-bed rent in ${row.name}, Apr 2025–Mar 2026: ${gbp(row.value)} a month, ${rel}. ONS data.`,
    }
  },
}

export default data
