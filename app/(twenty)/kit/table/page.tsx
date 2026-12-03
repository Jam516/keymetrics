import type { Metadata } from "next"

import { SkinScope } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { londonStreetColumns, londonStreets, vsAreaFootnote } from "@/kit/demo/london-streets"
import { decodeRows } from "@/kit/table/data"
import { DataTable, loadTableFile, Sparkline } from "@/kit/table/data-table"
import { houseSkinIds, skinDay, skins } from "@/kit/skins"

import "../kit-docs.css"

export const metadata: Metadata = {
  title: "Tables · Kit · 20 Days, 20 Data Stories",
  description: "DataTable: sortable, searchable, virtualised tables for the /20 kit.",
  robots: { index: false },
}

const gbp = (v: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(v)
const nf = new Intl.NumberFormat("en-GB")

const props = [
  ["src", "Public path of the compact columnar JSON under /kit-data/. Read from disk for the server page; fetched by the island, never bundled."],
  ["columns", "Column[]: key, label, type (text · number · date · delta · sparkline), width (px), priority (1 always, 2 scrolls on mobile, 3 hidden under 640px), sub, format (Intl options), suffix, search, sortable, points (sparkline labels), missing and missingLabel (text and screen-reader text for an empty cell)."],
  ["defaultSort", "{ key, dir }. Also the order of the server-rendered first page."],
  ["label · noun", "Accessible name of the table region; singular and plural for the status line."],
  ["params", "URL parameter names, default { q: \"q\", sort: \"sort\" }. Give each table on a page its own. Sort is ?sort=-median for descending."],
  ["searchLabel · placeholder", "Visible label and hint for the search box."],
  ["firstPage · rowHeight · height", "Rows in the server HTML (20), fixed row height in px (40), max height of the scroll box (560)."],
] as const

export default async function TablePage() {
  const file = await loadTableFile(londonStreets.src)
  const rows = decodeRows(file, londonStreetColumns)
  const iMedian = londonStreetColumns.findIndex((c) => c.key === "median")
  const iArea = londonStreetColumns.findIndex((c) => c.key === "area")
  const iTrend = londonStreetColumns.findIndex((c) => c.key === "trend")
  const medians = rows.map((r) => r.c[iMedian] as number)
  const millionPlus = medians.filter((m) => m >= 1_000_000).length
  const top = rows.reduce((a, b) => ((b.c[iMedian] as number) > (a.c[iMedian] as number) ? b : a))
  // The title states what the default view (most sales first) shows on top.
  const iSales = londonStreetColumns.findIndex((c) => c.key === "sales")
  const sales = (r: (typeof rows)[number]) => r.c[iSales] as number
  const busiest = rows.reduce((a, b) => (sales(b) > sales(a) ? b : a))
  const runnerUp = rows.filter((r) => r !== busiest).reduce((a, b) => (sales(b) > sales(a) ? b : a))
  const sample = rows.find((r) => r.c[0] === "Abbey Road" && r.c[iArea] === "NW8") ?? rows[0]

  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit · tables</p>
        <h1 className="d-title">Tables</h1>
        <p className="d-lede">
          <code>DataTable</code> sorts, searches and scrolls{" "}
          {nf.format(file.rows)} real rows without a library. The server
          renders the first 20 and the count; the island fetches a compact
          file and keeps only the rows in view in the DOM. Sort and search
          live in the URL, so every view can be shared.
        </p>
      </header>

      {houseSkinIds.map((id, k) => (
        <section key={id} className="d-section" aria-labelledby={`t-${id}`}>
          <h2 id={`t-${id}`} className="d-h2">
            Skin: {skins[id].name}
          </h2>
          <SkinScope skin={id}>
            <ChartFrame
              day={skinDay[id]}
              title={`${busiest.c[0]}, ${busiest.c[iArea]}, had more property sales than any other London street in the year to October: ${sales(busiest)}`}
              subtitle={`Standard-price sales and median price paid by street, Nov 2025–Oct 2026, busiest first. Next: ${runnerUp.c[0]}, ${runnerUp.c[iArea]}, with ${sales(runnerUp)}. Streets with two or more sales.`}
              note={`Search any street, postcode district or borough. ${vsAreaFootnote}`}
              source={`${londonStreets.source}, ${londonStreets.period}. OGL v3.0.`}
              alt={`Table of ${nf.format(file.rows)} London streets by number of sales in the 12 months to October 2026. ${busiest.c[0]}, ${busiest.c[iArea]}, had the most, ${sales(busiest)}. ${nf.format(millionPlus)} had a median above £1m; the highest was ${top.c[0]}, ${top.c[iArea]}, at ${gbp(top.c[iMedian] as number)}.`}
            >
              <DataTable
                src={londonStreets.src}
                columns={londonStreetColumns}
                defaultSort={{ key: "sales", dir: "desc" }}
                label={`London streets by number of sales (${skins[id].name})`}
                noun={["street", "streets"]}
                params={k === 0 ? { q: "q", sort: "sort" } : { q: "q2", sort: "sort2" }}
                searchLabel="Find your street"
                placeholder="Street, postcode or borough"
              />
            </ChartFrame>
          </SkinScope>
        </section>
      ))}

      <section className="d-section" aria-labelledby="t-spark">
        <h2 id="t-spark" className="d-h2">
          Sparkline
        </h2>
        <p className="d-note">
          Server-rendered SVG, scaled to its own range: it shows shape, not
          level. Gaps break the line; the last point is marked in the accent,
          and the reader&apos;s match draws the whole line in it.{" "}
          {String(sample.c[0])}, {String(sample.c[iArea])}:
        </p>
        <div className="d-marks">
          {houseSkinIds.map((id) => (
            <SkinScope key={id} skin={id}>
              <Sparkline
                values={sample.c[iTrend] as (number | null)[]}
                label={`${sample.c[0]}: median price by year, 2017 to 2026`}
              />{" "}
              <Sparkline
                values={sample.c[iTrend] as (number | null)[]}
                label={`${sample.c[0]}: median price by year, 2017 to 2026, highlighted`}
                highlight
              />
            </SkinScope>
          ))}
        </div>
      </section>

      <section className="d-section" aria-labelledby="t-props">
        <h2 id="t-props" className="d-h2">
          Props
        </h2>
        <dl className="d-type">
          {props.map(([k, v]) => (
            <div key={k} className="d-type-row">
              <dt>
                <code>{k}</code>
              </dt>
              <dd className="d-note" style={{ margin: 0 }}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
        <p className="d-note">
          Mobile: priority-3 columns hide under 640px; the rest scroll
          sideways inside the table, never the page, with the first column
          and the header sticky. Deltas show ▲ and ▼ in ink; a delta column is coloured{" "}
          <code>--k-good</code> / <code>--k-bad</code> only when it sets{" "}
          <code>better</code>. The default sort is Sales (most first), so the
          table opens on well-traded streets rather than two-sale outliers. The
          reader&apos;s best match (exact, then prefix, then first result) is
          tinted <code>--k-accent-soft</code>.
        </p>
      </section>

      <section className="d-section" aria-labelledby="t-data">
        <h2 id="t-data" className="d-h2">
          Dataset
        </h2>
        <p className="d-note">
          {londonStreets.source} (
          <a href={londonStreets.url}>gov.uk</a>), {londonStreets.period},
          retrieved {londonStreets.retrieved}. {nf.format(Number(file.meta.transactions))}{" "}
          standard-price Greater London sales, aggregated to{" "}
          {nf.format(file.rows)}{" "}streets (street name plus postcode district,
          two or more sales in the latest 12 months). Each street&apos;s
          median is also set against its postcode district&apos;s median over
          the same months, so every row has a comparison. No house numbers are
          published here. Licence: {londonStreets.licence}.{" "}
          {londonStreets.attribution}
        </p>
      </section>
    </main>
  )
}
