import type { Metadata } from "next"

import { pct0, pct1, monthLabel } from "@/kit/charts/format"
import { LineChart, type IndexTick, type LineSeries } from "@/kit/charts/line"
import { SkinScope } from "@/kit/components/marks"
import { ChartFrame, StoryHeader } from "@/kit/components/story"
import { rentIndex } from "@/kit/demo/rent-index"
import { Byline } from "@/kit/story/byline"
import { skinDay, skins, type SkinId } from "@/kit/skins"
import {
  Scrolly,
  ScrollyGraphic,
  ScrollyStep,
  type ScrollyVariant,
} from "@/kit/templates/scrolly/scrolly"

import "../../kit-docs.css"

export const metadata: Metadata = {
  title: "Scrollytelling · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 scrollytelling template: a sticky server-rendered chart whose state changes as text steps scroll past.",
  robots: { index: false },
}

/* ------------------------------------------------------------ the data */
const months: readonly string[] = rentIndex.months
const { annualChange } = rentIndex
const london = annualChange.London
const england = annualChange.England
const at = (ym: string) => months.indexOf(ym)

// Every number in the essay is read from the data module here, not typed in.
const iTrough = at("2021-07")
const iPeak = at("2024-11")
const iLow26 = at("2026-01")
const iLast = months.length - 1
const runStart = at("2022-12")
const runEnd = at("2025-07")
const behindFrom = at("2025-08")

// Sanity checks at build time: the essay's claims must hold for the data.
const min = Math.min(...london)
const max = Math.max(...london)
const claims: [string, boolean][] = [
  ["trough is the series low", london[iTrough] === min],
  ["peak is the series high", london[iPeak] === max],
  ["every month of 2021 negative", months.every((m, i) => !m.startsWith("2021") || london[i] < 0)],
  ["England positive throughout", england.every((v) => v > 0)],
  ["London ahead Dec 2022–Jul 2025", london.slice(runStart, runEnd + 1).every((v, k) => v > england[runStart + k])],
  ["run is bounded", london[runStart - 1] <= england[runStart - 1] && london[runEnd + 1] <= england[runEnd + 1]],
  ["London behind since Aug 2025", london.slice(behindFrom).every((v, k) => v < england[behindFrom + k])],
  ["Jan 2026 is the post-peak low", london.slice(iPeak).every((v) => v >= london[iLow26])],
]
for (const [what, ok] of claims) if (!ok) throw new Error(`Scrolly essay claim no longer true: ${what}`)

const runMonths = runEnd - runStart + 1
const behindMonths = iLast - behindFrom + 1
const gap = (london[iPeak] - england[iPeak]).toFixed(1)

const x = months.map(monthLabel)
const xTicks: IndexTick[] = months.flatMap((m, i) =>
  m.endsWith("-01") && Number(m.slice(0, 4)) % 2 === 0
    ? [{ index: i, label: m.slice(0, 4), short: `’${m.slice(2, 4)}`}]
    : []
)
const L: LineSeries = { name: "London", values: london }
const E: LineSeries = { name: "England", values: england }

/* ----------------------------------------------------------- the states */
// One fixed domain for every state, so the axis never jumps in a crossfade.
const domain: [number, number] = [-6, 14]

type StateSpec = {
  state: string
  title: string
  alt: string
  series: LineSeries[]
  annotation?: { series: string; index: number; label: React.ReactNode; dx?: number; dy?: number }
}

const states: StateSpec[] = [
  {
    state: "all",
    title: `London rent growth swung from ${pct1(min)} to ${pct1(max)} in ten years`,
    alt: `Line chart of the annual change in London's average private rent, January 2016 to October 2026. It ranges from ${pct1(min)} to ${pct1(max)}.`,
    series: [L],
  },
  {
    state: "trough",
    title: `In 2021, London rents fell, bottoming at ${pct1(london[iTrough])}`,
    alt: `The same line, with its low point marked: ${pct1(london[iTrough])} in ${monthLabel(months[iTrough])}. London's annual change was below zero in every month of 2021.`,
    series: [L],
    annotation: {
      series: "London",
      index: iTrough,
      label: (
        <>
          {monthLabel(months[iTrough])}: <b>{pct1(london[iTrough])}</b>
        </>
      ),
      dx: 26,
      dy: 22,
    },
  },
  {
    state: "peak",
    title: `By November 2024, rents were rising ${pct1(london[iPeak])} a year`,
    alt: `The same line, with its high point marked: ${pct1(london[iPeak])} in ${monthLabel(months[iPeak])}, the fastest annual rise in the ten years shown.`,
    series: [L],
    annotation: {
      series: "London",
      index: iPeak,
      label: (
        <>
          {monthLabel(months[iPeak])}: <b>{pct1(london[iPeak])}</b>
        </>
      ),
      dx: -24,
      dy: -10,
    },
  },
  {
    state: "england",
    title: `London outpaced England for ${runMonths} months in a row`,
    alt: `Lines for London and England. London's annual rent growth was above England's in every month from ${monthLabel(months[runStart])} to ${monthLabel(months[runEnd])}. At the peak, London was ${pct1(london[iPeak])} and England ${pct1(england[iPeak])}.`,
    series: [L, E],
    annotation: {
      series: "England",
      index: iPeak,
      label: (
        <>
          England <b>{pct1(england[iPeak])}</b>
        </>
      ),
      dx: -30,
      dy: 30,
    },
  },
  {
    state: "latest",
    title: `London now trails England: ${pct1(london[iLast])} against ${pct1(england[iLast])}`,
    alt: `Lines for London and England to ${monthLabel(months[iLast])}. London's growth fell to ${pct1(london[iLow26])} in ${monthLabel(months[iLow26])} and was ${pct1(london[iLast])} in ${monthLabel(months[iLast])}, below England's ${pct1(england[iLast])}.`,
    series: [L, E],
    annotation: {
      series: "London",
      index: iLow26,
      label: (
        <>
          {monthLabel(months[iLow26])}: <b>{pct1(london[iLow26])}</b>
        </>
      ),
      dx: -26,
      dy: 30,
    },
  },
]

function graphics(day: number) {
  return states.map((s) => (
    <ScrollyGraphic key={s.state} state={s.state} alt={s.alt}>
      <ChartFrame
        day={day}
        title={s.title}
        subtitle="Annual change in average private rent, %, Jan 2016–Oct 2026"
        source={`${rentIndex.source}. OGL v3.0.`}
        alt={s.alt}
      >
        <LineChart
          series={s.series}
          highlight="London"
          x={x}
          xTicks={xTicks}
          format={pct1}
          tickFormat={pct0}
          domain={domain}
          annotation={s.annotation}
          height={210}
          endWidth={98}
          caption={`Annual change in average private rent, ${s.series.map((v) => v.name).join(" and ")}, by month`}
        />
      </ChartFrame>
    </ScrollyGraphic>
  ))
}

function Essay({ id, skin, variant }: { id: string; skin: SkinId; variant: ScrollyVariant }) {
  const day = skinDay[skin]
  return (
    <SkinScope skin={skin}>
      <article>
        <StoryHeader
          topic="Housing"
          headline={`London rents went from falling to rising ${pct1(max)} a year, and are now growing slower than England's`}
          dek="Ten years of the ONS Price Index of Private Rents, one month at a time."
        >
          <Byline day={day} published="2026-12-03" readingMinutes={2} />
        </StoryHeader>

        <Scrolly
          id={id}
          variant={variant}
          label="London rent growth, January 2016 to October 2026, in five steps"
          graphics={graphics(day)}
        >
          <ScrollyStep state="all">
            <p>
              The ONS tracks what private renters pay across the UK, month by
              month. Over the ten years from January 2016, the annual change in
              London&rsquo;s average rent ran from <b>{pct1(min)}</b> to{" "}
              <b>{pct1(max)}</b>.
            </p>
          </ScrollyStep>
          <ScrollyStep state="trough">
            <p>
              In every month of 2021, London rents were lower than a year
              before. The low point came in {monthLabel(months[iTrough])}, at{" "}
              <b>{pct1(london[iTrough])}</b>. England as a whole never fell in these ten years:
              that month its rents were still up <b>{pct1(england[iTrough])}</b>.
            </p>
          </ScrollyStep>
          <ScrollyStep state="peak">
            <p>
              Then the rebound. By {monthLabel(months[iPeak])}, London rents
              were <b>{pct1(london[iPeak])}</b> higher than a year earlier: the
              fastest annual rise in the ten years shown.
            </p>
          </ScrollyStep>
          <ScrollyStep state="england">
            <p>
              For <b>{runMonths}</b> months in a row, from{" "}
              {monthLabel(months[runStart])} to {monthLabel(months[runEnd])},
              London&rsquo;s rents rose faster than England&rsquo;s. At the
              peak the gap was <b>{gap}</b> points: {pct1(london[iPeak])}{" "}
              against {pct1(england[iPeak])}.
            </p>
          </ScrollyStep>
          <ScrollyStep state="latest">
            <p>
              The surge has cooled. London&rsquo;s growth slowed to{" "}
              <b>{pct1(london[iLow26])}</b> in {monthLabel(months[iLow26])}{" "}
              and was <b>{pct1(london[iLast])}</b> in{" "}
              {monthLabel(months[iLast])}, behind England&rsquo;s{" "}
              <b>{pct1(england[iLast])}</b>. London has now trailed England for{" "}
              {behindMonths} months running.
            </p>
          </ScrollyStep>
        </Scrolly>

        <p className="d-note">
          Source: {rentIndex.source} (
          <a href={rentIndex.url}>ons.gov.uk</a>), retrieved {rentIndex.retrieved}.
          Official statistics in development; not seasonally adjusted.
          Licence: {rentIndex.licence}.
        </p>
      </article>
    </SkinScope>
  )
}

const props = [
  ["<Scrolly>", "id (unique; steps get #id-step-N), label (accessible name), graphics (ScrollyGraphic[]), variant: \"side\" (default; graphic sticky on the right) | \"behind\" (full-width graphic held at the top, cards scroll over it and are read beneath), children (ScrollyStep[])."],
  ["<ScrollyGraphic>", "state (id), alt (text alternative, announced politely when the state becomes active), children (a server-rendered chart, usually in a ChartFrame)."],
  ["<ScrollyStep>", "state (which graphic state it shows; steps may share one), children (the text)."],
] as const

export default function ScrollyKitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit / templates / scrolly</p>
        <h1 className="d-title">Scrollytelling</h1>
        <p className="d-lede">
          A sticky chart, with text steps that scroll past and change it. Each
          state is pre-rendered on the server; the island only picks which one
          is visible. With JavaScript off, reduced motion or in print, every
          step is followed by its own chart. Jump to a step:{" "}
          <a href="#rent-step-3">step 3</a>, <a href="#rent-step-5">step 5</a>.
        </p>
      </header>

      <section className="d-section" aria-labelledby="s-instrument">
        <h2 id="s-instrument" className="d-h2 d-h2-demo">
          Skin: {skins.instrument.name} · variant: side
        </h2>
        <Essay id="rent" skin="instrument" variant="side" />
      </section>

      <section className="d-section" aria-labelledby="s-terminal">
        <h2 id="s-terminal" className="d-h2 d-h2-demo">
          Skin: {skins.terminal.name} · variant: behind
        </h2>
        <Essay id="rent-t" skin="terminal" variant="behind" />
      </section>

      <section className="d-section" aria-labelledby="s-props">
        <h2 id="s-props" className="d-h2">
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
          The sticky layout turns on in CSS only, with{" "}
          <code>@media screen and (scripting: enabled) and (prefers-reduced-motion: no-preference)</code>,
          so there is no flash before hydration. Active-step detection is one
          IntersectionObserver with a thin band at the middle of the viewport
          (70% down when the graphic sits on top: on mobile and in the behind variant); focus inside a step also
          activates it. States crossfade with opacity over 200 ms.
        </p>
      </section>
    </main>
  )
}
