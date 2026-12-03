import type { Metadata } from "next"

import type { BarDatum } from "@/kit/components/ranked-bars"
import { gbp } from "@/kit/demo/london-rent"
import { rentLookup } from "@/kit/demo/lookup-rent"
import { rentCard } from "@/kit/share/rent-share"
import { formatDate, formatPeriod } from "@/kit/story/format"
import type { Source } from "@/kit/story/sources-drawer"
import { LookupTemplate } from "@/kit/templates/lookup/lookup-template"
import type { LookupResolve, LookupRow } from "@/kit/templates/lookup/types"

import "../../kit-docs.css"

/*
 * The Lookup template demo with real data: London one-bed rents (ONS).
 * Shared by the inline pages (/kit/templates/lookup[/<key>]) and the
 * partitioned ones (/kit/templates/lookup/partitioned[/<key>]).
 */

export const SITE = "https://keymetrics.world"
export const BASE = "/kit/templates/lookup"
export const PART_BASE = `${BASE}/partitioned`
export const PART_INDEX = "/kit-data/lookup/rent-index.json"
export const PART_FILE = "/kit-data/lookup/rent/{part}.json"

const rows = rentLookup.rows
const inlineRows: LookupRow[] = rows.map((r) => ({
  key: r.key,
  name: r.name,
  label: r.label,
  value: r.value,
  rank: r.rank,
  tie: r.tie,
  delta: r.delta,
}))
export const rentKeys = rows.map((r) => r.key)
export const rentRow = (key: string) => inlineRows.find((r) => r.key === key)

const top = rows.reduce((a, b) => (b.value > a.value ? b : a))
const min = Math.min(...rows.map((r) => r.value))
const cheapest = rows.filter((r) => r.value === min)
const ratio = (top.value / min).toFixed(1)
const period = formatPeriod("2025-04", "2026-03")
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** Title and description that state one result's finding. */
export function rentMetadata(key: string, base: string): Metadata {
  const r = rentRow(key)!
  const tie = rows.filter((o) => o.value === r.value).length > 1
  const diff = r.value - rentLookup.median
  const rel =
    diff === 0
      ? "exactly London's median"
      : `${gbp(Math.abs(diff))} ${diff > 0 ? "above" : "below"} London's median of ${gbp(rentLookup.median)}`
  const card = { url: `${BASE}/${key}/card`, width: 1200, height: 630, alt: rentCard(key)!.alt }
  const title = `A one-bed in ${r.name} costs ${gbp(r.value)} a month, ${tie ? "joint " : ""}${ordinal(r.rank!)} of 33 London boroughs`
  const description = `Median agreed one-bed rent in ${r.name}, ${period}: ${gbp(r.value)} a month, ${rel}. ONS data.`
  return {
    title,
    description,
    alternates: { canonical: `${base}/${key}` },
    openGraph: { title, description, url: `${base}/${key}`, images: [card] },
    twitter: { card: "summary_large_image", title, description, images: [card] },
    robots: { index: false },
  }
}

const chartRows: BarDatum[] = rows.map((r) => ({
  name: r.name,
  label: r.label,
  value: r.value,
  key: r.key,
}))

const sources: Source[] = [
  {
    name: "ONS, Private rental market in London: April 2025 to March 2026",
    url: "https://www.ons.gov.uk/economy/inflationandpriceindices/adhocs/3389privaterentalmarketinlondonapril2025tomarch2026",
    period,
    retrieved: "2026-11-29",
    licence: rentLookup.licence,
    note: `Published ${formatDate("2026-04-27")}. Median of agreed one-bedroom rents by borough: the big number and the chart.`,
  },
  {
    name: "ONS, Price Index of Private Rents, 18 November 2026 release",
    url: "https://www.ons.gov.uk/economy/inflationandpriceindices/datasets/priceindexofprivaterentsukmonthlypricestatistics",
    period: "Oct 2021 and Oct 2026",
    retrieved: "2026-12-03",
    licence: "Open Government Licence v3.0",
    note: "Average one-bedroom rent by borough: the five-year change only. No series for the City of London.",
  },
]

const methods =
  "The big number is the median agreed one-bedroom rent for the twelve months, from rents Valuation Office Agency officers collected from letting agents and landlords, not asking prices. The London median is the median of all London records, not the middle of the 33 borough medians. The five-year change uses a different ONS series (the Price Index of Private Rents' average one-bed rent, October 2021 against October 2026), so it is shown as a change only, never mixed with the median. Inner and Outer London follow the ONS statistical definition."

const islandText = {
  context: "a month for a one-bed in {name}, the median agreed rent",
  post: "A one-bed in {name} costs {value} a month: {rank} of {total} London boroughs, {rel}.",
  cardAlt:
    "Social card: a one-bed in {name} costs {value} a month, compared with London's cheapest borough rent of " +
    gbp(min) +
    ".",
}

export function RentLookupPage({
  selected,
  mode,
  initial,
}: {
  selected?: string
  mode: "inline" | "partitioned"
  /** Partitioned result pages read their row from the partition file. */
  initial?: LookupRow
}) {
  const base = mode === "inline" ? BASE : PART_BASE
  const resolve: LookupResolve =
    mode === "inline"
      ? { mode: "inline", rows: inlineRows }
      : { mode: "partitioned", index: PART_INDEX, partition: PART_FILE, total: rows.length }
  const row = initial ?? (selected ? rentRow(selected) : undefined)
  return (
    <LookupTemplate
      day={1}
      topic="Housing"
      base={base}
      site={SITE}
      findAction={`${base}/find`}
      question="What does a one-bed cost in your borough?"
      placeholder="Your borough"
      hint="Type a London borough: Hackney, Croydon, Camden…"
      noun="borough"
      format={{ prefix: "£" }}
      median={{ value: rentLookup.median, label: "London's median" }}
      text={islandText}
      resolve={resolve}
      chartId={`lookup-${mode}`}
      initial={row}
      card={`${BASE}/{key}/card`}
      chart={{
        title: `The priciest borough costs ${ratio}× the cheapest`,
        subtitle: `Median monthly rent, one-bedroom homes, by London borough, ${period}`,
        source: `${rentLookup.source}. Agreed rents, not asking prices. ${rentLookup.licence}.`,
        alt: `Ranked bar chart of median one-bed rent in London's 33 boroughs. ${top.name} is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(min)} paid in ${cheapest.map((c) => c.name).join(", ").replace(/, ([^,]*)$/, " and $1")}. The London median is ${gbp(rentLookup.median)}.`,
        rows: chartRows,
        highlight: [top.name],
        compare: cheapest.map((c) => c.name),
        reference: { value: rentLookup.median, label: `London median ${gbp(rentLookup.median)}` },
        bracket: {
          from: min,
          to: top.value,
          label: (
            <>
              <b>{ratio}×</b> +{gbp(top.value - min)} a month
            </>
          ),
          fromLabel: `${gbp(min)} cheapest`,
        },
        noun: "boroughs",
      }}
      sources={sources}
      methods={methods}
      build={{
        tools: [
          { name: "Next.js", url: "https://nextjs.org" },
          { name: "ONS open data" },
          { name: "Claude Code" },
        ],
        cost: { minutes: 30 },
        code: { href: "https://github.com/Jam516/keymetrics/tree/master/kit/templates/lookup", label: "View the template code" },
      }}
      footer={<TemplateNotes mode={mode} />}
    >
      <h2>Where a one-bed costs most</h2>
      <p>
        Across London&rsquo;s 33 boroughs the median agreed rent for a one-bed
        runs from {gbp(min)} a month in{" "}
        {cheapest.map((c) => c.name).join(", ").replace(/, ([^,]*)$/, " and $1")} to{" "}
        {gbp(top.value)} in {top.name}: {ratio} times as much. The middle of
        all London records is {gbp(rentLookup.median)}.
      </p>
    </LookupTemplate>
  )
}

function TemplateNotes({ mode }: { mode: "inline" | "partitioned" }) {
  return (
    <aside className="d-section" aria-labelledby="lt-notes">
      <h2 id="lt-notes" className="d-h2">
        Template notes
      </h2>
      <p className="d-note">
        This page is the Lookup app template ({mode} data). The other demo:{" "}
        {mode === "inline" ? (
          <a href={PART_BASE}>partitioned data</a>
        ) : (
          <a href={BASE}>inline data</a>
        )}
        .
      </p>
      <div className="d-propnote">
        <p className="d-label">
          <b>LookupTemplate</b> (kit/templates/lookup)
        </p>
        <code className="d-props">
          {`day, topic, skin?, base, site, findAction, question, placeholder, hint, noun,
format: NumFormat, median: { value, label }, text: { context, post, cardAlt },
resolve: { mode: "inline", rows } | { mode: "partitioned", index, partition, total },
chartId, initial?: LookupRow, card: "/…/{key}/card",
chart: { title, subtitle, source, alt, rows, highlight?, compare?, reference?, bracket?, noun? },
sources, methods, build, children (story), footer?`}
        </code>
        <p className="d-note">
          URLs: <code>/&lt;base&gt;</code> and <code>/&lt;base&gt;/&lt;key&gt;</code>, every key
          prerendered with its own title and its own 1200×630 card at{" "}
          <code>/&lt;base&gt;/&lt;key&gt;/card</code> (og:image, with that result&rsquo;s alt). Typing moves the path with{" "}
          <code>history.replaceState</code>. With JS off the input is a{" "}
          <code>&lt;form method=&quot;get&quot;&gt;</code> posting to{" "}
          <code>/&lt;base&gt;/find?q=</code>, a route handler that runs the same matcher and
          answers 303 to the result page; old <code>?q=</code> links resolve on load.
        </p>
        <p className="d-note">
          Matcher: normalise (case, accents, &ldquo;&amp;&rdquo;/&ldquo;and&rdquo;,
          punctuation), then exact, prefix, every-word prefix, substring, and a typo pass
          (edit distance ≤2). 10,000 keys: 2–11 ms a keystroke. Partitioned data fetches a
          small index on first focus and one partition file per match.
        </p>
      </div>
    </aside>
  )
}
