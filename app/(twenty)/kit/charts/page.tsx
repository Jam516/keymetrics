import type { Metadata } from "next"
import type { ReactNode } from "react"

import { ColumnChart } from "@/kit/charts/column"
import { DumbbellChart } from "@/kit/charts/dumbbell"
import {
  gbp,
  gbpDelta,
  gbpK,
  monthLabel,
  monthLong,
  pct0,
  pct1,
} from "@/kit/charts/format"
import { LineChart, yearTicks as yearTicksOf } from "@/kit/charts/line"
import { ScatterChart } from "@/kit/charts/scatter"
import { SmallMultiples } from "@/kit/charts/small-multiples"
import { Waterfall } from "@/kit/charts/waterfall"
import { SkinScope } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { boroughOneBed, boroughRentPay } from "@/kit/demo/borough-rent-pay"
import { rentIndex } from "@/kit/demo/rent-index"
import { houseSkinIds, skinDay, skins, type SkinId } from "@/kit/skins"

import "../kit-docs.css"

export const metadata: Metadata = {
  title: "Charts · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 server-rendered charts: line, column, dumbbell, scatter, small multiples and waterfall.",
  robots: { index: false },
}

/* ------------------------------------------------------------------ data */

const { months, annualChange } = rentIndex
const london = annualChange.London
const england = annualChange.England
const peakI = london.indexOf(Math.max(...london))
// first month after the peak from which London stays below England
let trailI = london.length
for (let i = london.length - 1; i > peakI && london[i] < england[i]; i--) trailI = i
// Jan 2016 sits at the left edge: the subtitle gives the start, so its label is dropped
const yearTicks = yearTicksOf(months, { skipFirst: true, minor: (y) => y % 2 === 1 })

const dec = rentIndex.londonDecember
const decMax = dec.reduce((a, b) => (b.value > a.value ? b : a))
const decFalls = dec.filter((d) => d.value < 0)

const oneBed = boroughOneBed.rows.map((r) => ({
  ...r,
  label: r.name.replace(" and ", " & "),
  growth: r.after / r.before - 1,
}))
const fastest = oneBed.reduce((a, b) => (b.growth > a.growth ? b : a))

const share = (d: { x: number; y: number }) => (d.y * 12) / d.x
const pay = boroughRentPay.rows.map((r) => ({
  name: r.name,
  label: r.name.replace(" and ", " & "),
  x: r.pay,
  y: r.rent,
}))
const leastShare = pay.reduce((a, b) => (share(b) < share(a) ? b : a))
const mostShare = pay.reduce((a, b) => (share(b) > share(a) ? b : a))

const regionNames = [
  "North East",
  "North West",
  "Yorkshire and The Humber",
  "East Midlands",
  "West Midlands",
  "East of England",
  "London",
  "South East",
  "South West",
]
const regions = regionNames.map((name) => ({
  name,
  label: name === "Yorkshire and The Humber" ? "Yorkshire & Humber" : name,
  values: annualChange[name],
}))
const maxOf = (v: number[]) => Math.max(...v)
const minOf = (v: number[]) => Math.min(...v)
const londonSteepest = regions.every((r) => maxOf(r.values) <= maxOf(london))
const londonDeepest = regions.every((r) => minOf(r.values) >= minOf(london))

const wf = rentIndex.londonOneBed
const wfStart = wf[0]
const wfEnd = wf[wf.length - 1]
// each step is the change over one calendar year (Jan to Jan); the last one
// runs Jan to the latest month and is named in the subtitle
const wfSteps = wf.slice(1).map((p, i) => {
  const from = wf[i]
  return {
    label: from.month.slice(0, 4),
    short: `’${from.month.slice(2, 4)}`,
    value: p.value - from.value,
  }
})
const wfFall = wfSteps.filter((s) => s.value < 0)

const day = skinDay
const skinIds = [...houseSkinIds]

/* ---------------------------------------------------------------- charts */

const charts: {
  id: string
  name: string
  usage: string
  props: [string, string][]
  render: (skin: SkinId) => ReactNode
}[] = [
  {
    id: "line",
    name: "LineChart",
    usage:
      "Change over time for a few series. One series in accent, the rest grey, each named at its end.",
    props: [
      ["series", "{ name, label?, values: (number | null)[] }[]"],
      ["highlight", "series name drawn in accent"],
      ["x · xTicks", "one label per value · { index, label, short?, minor? }[]; yearTicks(dates) builds them for YYYY-MM data and labels quarter-ends “Dec ’24”, never a bare year"],
      ["format · tickFormat?", "value labels · grid labels"],
      ["annotation?", "{ series, index, label, dx?, dy? }: ring + leader + note"],
      ["height? · endWidth? · domain? · includeZero?", "260 · 108 · auto · true"],
      ["compare?", "one series in ink-2 with an ink end label: what the highlight is measured against"],
      ["bracket?", "{ from, to, label }: a labelled bracket between two series at their last point (e.g. the gap)"],
      ["baseline? · yGutter?", "zero as the dark rule (default true) · y labels in a left gutter, clear of every line (default false)"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={`London’s rent inflation peaked at ${pct1(london[peakI])} in ${monthLong(months[peakI])} and has trailed England’s since ${monthLong(months[trailI])}`}
        subtitle={`Annual change in average private rent, %, monthly, Jan 2016 to ${monthLabel(rentIndex.latest)}`}
        source={`${rentIndex.source} (data to ${monthLabel(rentIndex.latest)}). ${rentIndex.licence}.`}
        alt={`Line chart of annual private rent inflation in London and England since 2016. London peaked at ${pct1(london[peakI])} in ${monthLong(months[peakI])}, above England's ${pct1(england[peakI])}, and has been below England every month since ${monthLong(months[trailI])}; in ${monthLong(rentIndex.latest)} London was ${pct1(london.at(-1)!)} and England ${pct1(england.at(-1)!)}.`}
      >
        <LineChart
          series={[
            { name: "England", values: england },
            { name: "London", values: london },
          ]}
          highlight="London"
          x={months.map(monthLabel)}
          xTicks={yearTicks}
          format={pct1}
          tickFormat={pct0}
          domain={[-4, 16]}
          annotation={{
            series: "London",
            index: peakI,
            dx: -34,
            dy: -22,
            label: (
              <>
                Peak <b>{pct1(london[peakI])}</b>, {monthLabel(months[peakI])}
              </>
            ),
          }}
          caption="Annual change in average private rent, London and England"
        />
      </ChartFrame>
    ),
  },
  {
    id: "column",
    name: "ColumnChart",
    usage:
      "A value per period or category, including negatives. Highlight the column that matters; annotate one.",
    props: [
      ["data", "{ label, short?, value }[]"],
      ["highlight?", "labels drawn in accent"],
      ["format · tickFormat?", "value labels · grid labels"],
      ["annotation?", "{ label, note, dx?, dy? } or an array of them: leader from the column end. Annotate every column the title names that is too small to read at 375px"],
      ["height? · domain?", "240 · auto, always includes zero"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={`London rents fell in ${decFalls.map((d) => d.label).join(" and ")}, then rose ${pct1(decMax.value)} in ${decMax.label}`}
        subtitle="Annual change in London’s average private rent to December of each year, %"
        source={`${rentIndex.source}. ${rentIndex.licence}.`}
        alt={`Column chart of London's annual rent change each December from 2016 to 2025. Rents fell in ${decFalls.map((d) => `${d.label} (${pct1(d.value)})`).join(" and ")}, and rose most in ${decMax.label} (${pct1(decMax.value)}).`}
      >
        <ColumnChart
          data={dec.map((d) => ({ ...d, short: `’${d.label.slice(2)}` }))}
          highlight={[decMax.label]}
          format={pct1}
          tickFormat={pct0}
          domain={[-4, 12]}
          // both falls are a few pixels tall at 375px, and value labels
          // are dropped there, so each one the title names gets a note
          annotation={decFalls.map((d) => ({
            label: d.label,
            note: <><b>{pct1(d.value)}</b> in {d.label}</>,
            dx: 14,
            dy: 30,
          }))}
          caption="London annual rent change to December"
        />
      </ChartFrame>
    ),
  },
  {
    id: "dumbbell",
    name: "DumbbellChart",
    usage:
      "Before and after for many rows. Ring = before, smaller filled dot = after, and an arrowhead past the dot points the way each row moved. The arrow has a minimum length and the ring is larger than the dot, so a small change still reads as ring, dot and arrow, not one glyph. Values sit outside each pair.",
    props: [
      ["data", "{ name, label?, before, after }[]"],
      ["beforeLabel · afterLabel", "period names, set over the first row (or over keyRow)"],
      ["keyRow? · reference?", "the row the period names sit over · a dashed rule at one value through every row"],
      ["nameWidth? · labelRoom?", "name column width (default 190px) · px kept clear for outer values under 480px"],
      ["highlight?", "row names drawn in accent"],
      ["sort?", "\"after\" | \"change\" | \"growth\" | \"none\""],
      ["format", "value labels"],
      ["changeLabel? · formatChange?", "the right-hand column the rows are sorted by (default % rise for \"growth\")"],
      ["mobileTop? · noun?", "rows shown under 480px before \"Show all N noun\" (default 10)"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={`${fastest.name}’s average one-bed rent rose ${Math.round(fastest.growth * 100)}% in five years, more than any other London borough`}
        subtitle={`Average monthly rent for a one-bedroom home, ${monthLabel(boroughOneBed.before)} and ${monthLabel(boroughOneBed.after)}, sorted by % rise`}
        note="City of London is not published at borough level."
        source={`${boroughOneBed.source}. ${boroughOneBed.licence}.`}
        alt={`Dot chart of average one-bed rent in 32 London boroughs, ${monthLabel(boroughOneBed.before)} against ${monthLabel(boroughOneBed.after)}. Every borough rose. ${fastest.name} rose most, ${Math.round(fastest.growth * 100)}%, from ${gbp(fastest.before)} to ${gbp(fastest.after)} a month.`}
      >
        <DumbbellChart
          data={oneBed}
          highlight={[fastest.name]}
          format={gbp}
          beforeLabel={monthLabel(boroughOneBed.before)}
          afterLabel={monthLabel(boroughOneBed.after)}
          sort="growth"
          noun="boroughs"
          caption="Average one-bed rent by London borough"
        />
      </ChartFrame>
    ),
  },
  {
    id: "scatter",
    name: "ScatterChart",
    usage:
      "Two measures per item. Grey context, labelled highlights, and a reference line that carries the finding.",
    props: [
      ["data", "{ name, label?, x, y }[]"],
      ["highlight?", "names drawn in accent and labelled"],
      ["xFormat · yFormat · xLabel · yLabel", "axis formats and titles"],
      ["reference?", "{ slope, intercept?, label }: y = slope·x + intercept"],
      ["labelValue?", "(d) => string, a second line on highlight labels"],
      ["height? · xDomain? · yDomain?", "320 · auto · auto"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={`In every London borough, the average rent is more than a third of a full-time worker’s median pay`}
        subtitle={`Average monthly private rent (all homes, ${monthLabel(boroughRentPay.month)}) against median gross annual pay of full-time employees living there (April 2026, provisional)`}
        note={`Lowest share: ${leastShare.name}, ${Math.round(share(leastShare) * 100)}%. Highest: ${mostShare.name}, ${Math.round(share(mostShare) * 100)}%. City of London has no pay estimate.`}
        source={`${boroughRentPay.source}. ${boroughRentPay.licence}.`}
        alt={`Scatter chart of 32 London boroughs, median full-time pay against average rent. Every borough sits above the line where a year's rent equals a third of pay. ${mostShare.name} is highest at ${Math.round(share(mostShare) * 100)}% of pay; ${leastShare.name} lowest at ${Math.round(share(leastShare) * 100)}%.`}
      >
        <ScatterChart
          data={pay}
          highlight={[mostShare.name, leastShare.name]}
          xFormat={gbpK}
          yFormat={gbp}
          xLabel="Median full-time pay, £ a year →"
          yLabel="↑ Average rent, £ a month"
          yDomain={[1000, 4000]}
          reference={{ slope: 1 / 36, label: "Rent = ⅓ of pay" }}
          labelValue={(d) => `${Math.round(share(d) * 100)}% of pay`}
          caption="Median pay and average rent by London borough"
        />
      </ChartFrame>
    ),
  },
  {
    id: "small-multiples",
    name: "SmallMultiples",
    usage:
      "The same measure for many groups, one panel each on a shared scale. Highlight one panel.",
    props: [
      ["panels", "{ name, label?, values: (number | null)[] }[]"],
      ["kind?", "\"line\" | \"column\""],
      ["highlight?", "panel name drawn in accent"],
      ["x · xTicks", "one label per value · { index, label }[] (two or three)"],
      ["format · tickFormat?", "latest value in the title · grid labels"],
      ["height? · domain?", "96 · shared, auto"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={
          londonSteepest && londonDeepest
            ? "London’s rent inflation swung harder than any other English region’s: the highest peak and the deepest fall"
            : "Rent inflation by English region since 2016"
        }
        subtitle={`Annual change in average private rent, %, monthly, Jan 2016 to ${monthLabel(rentIndex.latest)}. Latest value in each title.`}
        note={`London: high ${pct1(maxOf(london))}, low ${pct1(minOf(london))}. No other region fell below ${pct1(Math.min(...regions.filter((r) => r.name !== "London").map((r) => minOf(r.values))))}.`}
        source={`${rentIndex.source}. ${rentIndex.licence}.`}
        alt={`Nine small line charts of annual rent inflation by English region since 2016 on a shared scale. London had the highest peak, ${pct1(maxOf(london))}, and the lowest trough, ${pct1(minOf(london))}.`}
      >
        <SmallMultiples
          panels={regions}
          highlight="London"
          x={months.map(monthLabel)}
          xTicks={[
            { index: 0, label: "2016" },
            { index: months.length - 1, label: monthLabel(rentIndex.latest) },
          ]}
          format={pct1}
          tickFormat={pct0}
          domain={[-3, 12]}
          caption="Annual change in average private rent by English region"
        />
      </ChartFrame>
    ),
  },
  {
    id: "waterfall",
    name: "Waterfall",
    usage:
      "How a level got from A to B. The start in ink, steps in grey, the end total in accent; each step's sign is in its label (+/−), never in its colour. Pass better to colour steps good/bad.",
    props: [
      ["start", "{ label, short?, value }"],
      ["steps", "{ label, short?, value }[]: signed changes"],
      ["total", "{ label, short? }: computed from start + steps"],
      ["format · formatDelta · tickFormat?", "levels · signed steps · scale (no grid; the baseline only)"],
      ["better?", "\"up\" | \"down\": colour steps --k-good / --k-bad; omit for grey"],
      ["height? · domain?", "260 · auto, always includes zero"],
    ],
    render: (skin) => (
      <ChartFrame
        day={day[skin]}
        title={`London’s average one-bed rent is ${gbp(wfEnd.value - wfStart.value)} a month higher than in January 2020, after a ${gbp(-wfFall.reduce((a, s) => a + s.value, 0))} dip in ${wfFall.map((s) => s.label).join(" and ")}`}
        subtitle={`Average monthly rent for a one-bedroom home in London: January 2020, the change over each calendar year (2026: January to ${monthLabel(wfEnd.month).slice(0, 3)}), and ${monthLabel(wfEnd.month)}`}
        source={`${rentIndex.source}. ${rentIndex.licence}.`}
        alt={`Waterfall chart of London's average one-bed rent, from ${gbp(wfStart.value)} in January 2020 to ${gbp(wfEnd.value)} in ${monthLong(wfEnd.month)}. ${wfSteps.map((s) => `${s.label}: ${gbpDelta(s.value)}`).join("; ")}.`}
      >
        <Waterfall
          // Phones: "Start" and the end month, so the start never reads as
          // a repeat of the first year's step ("Jan ’20 ’20").
          start={{ label: monthLabel(wfStart.month), short: "Start", value: wfStart.value }}
          steps={wfSteps}
          total={{ label: monthLabel(wfEnd.month), short: monthLabel(wfEnd.month).slice(0, 3) }}
          format={gbp}
          formatDelta={gbpDelta}
          domain={[0, 2000]}
          caption="London average one-bed rent, change by year"
        />
      </ChartFrame>
    ),
  },
]

/* ------------------------------------------------------------------ page */

export default function ChartsPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · design system · charts</p>
        <h1 className="d-title">Charts</h1>
        <p className="d-lede">
          Six server-rendered charts, zero client JavaScript. Marks are SVG
          stretched to the column; every label is HTML at 12px or more, so
          they stay legible at 375px. Every demo is real ONS data, and every
          title states what the data shows.
        </p>
        <p className="d-note">
          Import from <code>@/kit/charts/&lt;name&gt;</code> and wrap each
          chart in <code>&lt;ChartFrame&gt;</code>. Shared pieces live in{" "}
          <code>kit/charts/primitives.tsx</code> (<code>Plot</code>,{" "}
          <code>Layer</code>, <code>YGrid</code>, <code>XTicks</code>,{" "}
          <code>Annotation</code>, <code>ChartTable</code>) and{" "}
          <code>kit/charts/layout.ts</code> (<code>spread</code>, label
          collision avoidance). Each chart also renders a screen-reader data
          table. Demo data: <code>kit/demo/rent-index.ts</code> and{" "}
          <code>kit/demo/borough-rent-pay.ts</code>, generated by{" "}
          <code>kit/demo/scripts/fetch_rents.py</code>.
        </p>
      </header>

      {charts.map((c) => (
        <section key={c.id} className="d-section" aria-labelledby={`c-${c.id}`}>
          <h2 id={`c-${c.id}`} className="d-h2">
            {c.name}
          </h2>
          <p className="d-note">{c.usage}</p>
          <ul className="d-note">
            {c.props.map(([k, v]) => (
              <li key={k}>
                <code>{k}</code>: {v}
              </li>
            ))}
          </ul>
          <div className="d-skin-cols">
            {skinIds.map((id) => (
              <SkinScope key={id} skin={id} className="d-story">
                <p className="d-label">Skin: {skins[id].name}</p>
                {c.render(id)}
              </SkinScope>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
