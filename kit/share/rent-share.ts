import type { CardBar } from "@/kit/components/social-card"
import { gbp, londonRent } from "@/kit/demo/london-rent"

/** Same slug rule as the Lookup island's shareable URLs (?b=kensington-and-chelsea). */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/** Short name for a card bar: "K&C" for "X and Y", otherwise the first word. */
const shortName = (name: string) =>
  / and /.test(name)
    ? name
        .split(" and ")
        .map((w) => w[0])
        .join("&")
    : name.split(" ")[0]

const min = Math.min(...londonRent.rows.map((r) => r.value))
const cheapest = londonRent.rows.filter((r) => r.value === min).map((r) => r.name)

export const rentBoroughs = londonRent.rows.map((r) => ({ ...r, slug: slugify(r.name) }))

export type RentCard = {
  day: number
  name: string
  before: string
  big: string
  suffix?: string
  after: string
  bars: CardBar[]
  source: string
  alt: string
  /** Prefilled post text for the X intent. */
  post: string
}

/**
 * The social-card fields for one borough against London's cheapest rent
 * (joint cheapest: Bexley, Croydon, Havering). A joint-cheapest borough is
 * compared with the London median instead, so no card says "1.0×".
 */
export function rentCard(slug: string): RentCard | undefined {
  const b = rentBoroughs.find((r) => r.slug === slug)
  if (!b) return undefined
  const label = b.name.replace(" and ", " & ")
  const source = "ONS · Apr 2025–Mar 2026"
  const median = londonRent.londonMedian
  if (b.value === min) {
    const below = median - b.value
    return {
      day: 1,
      name: b.name,
      before: `A one-bed in ${label} costs`,
      big: gbp(b.value),
      after: "a month, joint cheapest in London",
      bars: [
        { label: shortName(b.name), value: b.value, display: gbp(b.value), hi: true },
        { label: "Median", value: median, display: gbp(median) },
      ],
      source,
      alt: `A one-bed in ${b.name} costs ${gbp(b.value)} a month, joint cheapest in London and ${gbp(below)} below the London median of ${gbp(median)}.`,
      post: `A one-bed in ${b.name} costs ${gbp(b.value)} a month: joint cheapest in London, ${gbp(below)} below the median.`,
    }
  }
  const ratio = (b.value / min).toFixed(1)
  const others = cheapest.join(", ").replace(/, ([^,]*)$/, " or $1")
  return {
    day: 1,
    name: b.name,
    before: `A one-bed in ${label} costs`,
    big: ratio,
    suffix: "×",
    after: "London's cheapest rent",
    bars: [
      { label: shortName(b.name), value: b.value, display: gbp(b.value), hi: true },
      // "3 cheapest": three boroughs tie at the minimum, so the bar names how many
      { label: cheapest.length > 1 ? `${cheapest.length} cheapest` : "Cheapest", value: min, display: gbp(min) },
    ],
    source,
    alt: `A one-bed in ${b.name} costs ${ratio} times the rent in ${others}: ${gbp(b.value)} against ${gbp(min)} a month.`,
    post: `A one-bed in ${b.name} costs ${ratio}× London's cheapest rent: ${gbp(b.value)} a month against ${gbp(min)}.`,
  }
}
