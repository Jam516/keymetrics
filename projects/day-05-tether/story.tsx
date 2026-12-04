import { LineChart } from "@/kit/charts/line"
import { RankedBars, type BarDatum } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import { BarChartRace, type RaceFrame } from "@/kit/numbers/bar-chart-race"
import { quarterLabel } from "@/kit/numbers/format"
import type { ChartStoryParts, StoryProps } from "@/kit/project/story"
import { Caveat } from "@/kit/story/caveat"

import raceJson from "./data/public/race_bills.json"
import rankingJson from "./data/public/ranking_latest.json"
import reconJson from "./data/public/reconciliation.json"
import stableJson from "./data/public/stablecoin_tbills.json"

/*
 * Day 5: Tether, Sovereign Nation. Every figure below is read from
 * data/public/ (written by build.py) and listed in project.json claims[].
 *
 * Basis: Tether's directly held T-bills (its quarterly reserves reports)
 * against each country's short-term Treasury holdings in TIC Table 3, like
 * for like. Circle is a US resident (TIC never counts it as foreign): the
 * grey comparison, never a highlight.
 */

type Row = { name: string; value: number; kind: string; rank: number }

const TETHER = "Tether"
const CIRCLE = "Circle (USDC)"
const CAYMAN = "Cayman Islands"

const short: Record<string, string> = {
  "United Kingdom": "UK",
  "United Arab Emirates": "UAE",
  "China, Mainland": "China",
  "Korea, South": "South Korea",
}
// The race's label column is sized to its longest name: short names leave
// the bars room for the value label at 375 px.
const raceShort: Record<string, string> = {
  ...short,
  "Cayman Islands": "Cayman Is.",
  "British Virgin Islands": "BVI",
  [CIRCLE]: "Circle",
}
const nameOf = (n: string) => short[n] ?? n

// ---- the race: quarter-end frames, Q1 2020 to Q3 2026
const raceFrames = raceJson.frames as { label: string; rows: Row[] }[]
const frames: RaceFrame[] = raceFrames.map((f) => ({
  label: quarterLabel(f.label),
  rows: f.rows.map((r) => ({ name: r.name, value: r.value })),
}))
const firstOf = (name: string) =>
  raceFrames.find((f) => f.rows.some((r) => r.name === name))!
const tetherFirst = firstOf(TETHER)
const circleFirst = firstOf(CIRCLE)
const tetherRankFirst = tetherFirst.rows.find((r) => r.name === TETHER)!.rank
const moveFrame = "2025-03" // Tether's reserve holder moves from the BVI to El Salvador

// ---- the latest month, ranked
const latest = rankingJson.bills
const latestRows = latest.rows as Row[]
const tetherNow = latestRows.find((r) => r.name === TETHER)!
const caymanNow = latestRows.find((r) => r.name === CAYMAN)!
const third = latestRows.find((r) => r.rank === tetherNow.rank + 1)!
const circleNow = latestRows.find((r) => r.name === CIRCLE)!
const totalRank = rankingJson.total.ranks.tether

// Countries ahead of Tether at its first figure, and which it has passed since.
const aheadThen = tetherFirst.rows.filter((r) => r.kind === "country" && r.rank < tetherRankFirst)
const passed = aheadThen.filter(
  (c) => (latestRows.find((r) => r.name === c.name)?.value ?? 0) < tetherNow.value
)
// The quarter Tether moved ahead of each for good (and stayed ahead at every later quarter-end).
const passedAt = (country: string) => {
  let at: string | null = null
  for (const f of raceFrames) {
    const t = f.rows.find((r) => r.name === TETHER)
    if (!t) continue
    const c = f.rows.find((r) => r.name === country)?.value ?? 0
    if (t.value > c) at ??= f.label
    else at = null
  }
  return at
}
const passedSet = new Set(passed.map((c) => c.name))
const staticRows: BarDatum[] = latestRows
  .filter((r) => r.rank <= circleNow.rank)
  .map((r) => {
    const when = passedSet.has(r.name) ? passedAt(r.name) : null
    return {
      name: r.name,
      label: when ? `${nameOf(r.name)} · ${quarterLabel(when)}` : nameOf(r.name),
      value: r.value,
    }
  })

// ---- the reconciliation: Tether's bills against the TIC lines that hold them
const q = reconJson.quarterly
const moveI = q.findIndex((r) => r.date === moveFrame)
const shareSince = q.slice(moveI).map((r) => r.latamUnlistedBills / r.tetherBills)
const bviShare2024 = q
  .filter((r) => r.date >= "2024-06" && r.date < moveFrame)
  .map((r) => r.bviBills / r.tetherBills)
const bviSharePre = q.filter((r) => r.date < "2024-06").map((r) => r.bviBills / r.tetherBills)
const breakMar = reconJson.breaks["2025-03"]
const breakJun = reconJson.breaks["2024-06"]
const preMove = reconJson.monthly.find((r) => r.date === "2025-02")!
const postMove = reconJson.monthly.find((r) => r.date === moveFrame)!
const lastQ = q[q.length - 1]
const firstQ = q[0]

// ---- formats
const bn = (v: number) => `$${v.toFixed(1)}bn`
const bnLong = (v: number) => `$${v.toFixed(1)} billion`
const pct = (v: number) => `${Math.round(v * 100)}%`
const range = (xs: number[]) => `${pct(Math.min(...xs))} to ${pct(Math.max(...xs))}`
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const monthShort = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}`

// Tether's own "direct and indirect" figure: bills plus overnight reverse repo (quoted, never ranked)
const tetherHeadline =
  stableJson.tether.find((r) => r.date === rankingJson.date)!.tbillsPlusOvernightRepo / 1e9

const growth = Math.round(tetherNow.value / tetherFirst.rows.find((r) => r.name === TETHER)!.value)
const headline = rankingJson.date

export function chartStory({ project }: StoryProps): ChartStoryParts {
  const ticShort = "US Treasury, TIC Table 3 (short-term holdings)"
  const tetherShort = "Tether quarterly reserves reports"

  const xTicks = q
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.date.endsWith("-12"))
    .map(({ r, i }) => ({ index: i, label: `Dec ${r.date.slice(0, 4)}`, short: `’${r.date.slice(2, 4)}` }))

  return {
    chart: (
      <ChartFrame
        day={project.day}
        title={`Ranked on Treasury bills, Tether is now ${ordinal(tetherNow.rank)} only to the Cayman Islands`}
        subtitle={`Short-term US Treasury holdings (bills), US$ billion, every country in TIC Table 3 against Tether’s directly held T-bills, quarter-ends, ${frames[0].label} to ${frames[frames.length - 1].label}`}
        note={
          <>
            Circle (grey) is a US company, so the Treasury never counts its
            holdings as foreign: it is shown for comparison only. British Virgin
            Islands, {quarterLabel("2024-06")} to {quarterLabel("2024-12")}:
            Tether’s part is taken out so it is not counted twice. From{" "}
            {quarterLabel(moveFrame)} Tether’s bills sit in TIC’s unlisted Latin
            America line, which is not a country and is not ranked.
          </>
        }
        source={`${ticShort}; ${tetherShort}; Circle USDC examination reports`}
        alt={`Bar chart race of short-term US Treasury holdings by country, ${frames[0].label} to ${frames[frames.length - 1].label}, with Tether’s T-bills added from ${quarterLabel(tetherFirst.label)}. Tether starts ${ordinal(tetherRankFirst)} and climbs to ${ordinal(tetherNow.rank)} by ${quarterLabel(headline)} with ${bnLong(tetherNow.value)}, behind only the Cayman Islands at ${bnLong(caymanNow.value)}. Circle, shown for comparison, holds ${bnLong(circleNow.value)}.`}
      >
        <BarChartRace
          frames={frames}
          highlight={TETHER}
          compare={CIRCLE}
          top={10}
          labels={raceShort}
          missing={{
            [TETHER]: `Tether: no T-bill figure before ${quarterLabel(tetherFirst.label)}`,
            [CIRCLE]: `Circle: no itemised figure before ${quarterLabel(circleFirst.label)}`,
          }}
          annotations={[
            {
              at: quarterLabel(moveFrame),
              name: TETHER,
              text: "Tether moves to El Salvador; TIC now books its bills under Latin America",
            },
          ]}
          holdMs={550}
          prefix="$"
          suffix="bn"
          decimals={1}
        />
      </ChartFrame>
    ),
    finding: (
      <>
        Tether held {bnLong(tetherNow.value)} of US Treasury bills directly in{" "}
        {month(headline)}: more than any country holds in short-term Treasuries
        except the Cayman Islands. On total holdings (bills, notes and bonds) it
        would rank {ordinal(totalRank)}.
      </>
    ),
    body: (
      <>
        <p>
          Tether’s first T-bill figure, in {month(tetherFirst.label)}, was{" "}
          {bnLong(tetherFirst.rows.find((r) => r.name === TETHER)!.value)}. That
          would have ranked {ordinal(tetherRankFirst)}: {aheadThen.length}{" "}
          countries held more. Its bills have grown about {growth}-fold since,
          and it has passed {passed.length} of those {aheadThen.length}. Only the
          Cayman Islands is still ahead.
        </p>

        <ChartFrame
          day={project.day}
          title={`Tether has passed ${passed.length} of the ${aheadThen.length} countries that held more bills in ${monthShort(tetherFirst.label)}`}
          subtitle={`Short-term US Treasury holdings (bills), US$ billion, ${month(headline)}, the ${staticRows.length} largest holders. Next to each country Tether has passed: the quarter it moved ahead for good`}
          source={`${ticShort}, ${monthShort(headline)}; ${tetherShort}; Circle USDC examination report`}
          alt={`Ranked bar chart of short-term US Treasury holdings in ${month(headline)}. The Cayman Islands leads with ${bnLong(caymanNow.value)}; Tether is ${ordinal(tetherNow.rank)} with ${bnLong(tetherNow.value)}, ahead of ${third.name} at ${bnLong(third.value)}. Tether has passed ${passed.length} of the ${aheadThen.length} countries that were ahead of it in ${month(tetherFirst.label)}. Circle, a US company shown for comparison, holds ${bnLong(circleNow.value)}.`}
        >
          <RankedBars
            id="tether-latest"
            data={staticRows}
            highlight={[TETHER]}
            compare={[CIRCLE]}
            format={bn}
            collapse={false}
            noun="holders"
          />
        </ChartFrame>

        <p>
          The comparison is like for like. Tether holds bills, Treasuries that
          mature within a year, so it is ranked against each country’s
          short-term holdings in the Treasury’s TIC data, not against their
          notes and bonds. Only bills Tether owns outright count. Tether’s own
          headline figure, {bnLong(tetherHeadline)} of
          “direct and indirect” exposure, adds overnight repo loans, where the
          Treasuries belong to the borrower; it is not ranked here.
        </p>
        <p>
          The bigger finding is that Tether is already in the Treasury’s table,
          without its name on it. TIC records a holding under the country of the
          holder a US custodian reports. In {month(moveFrame)}, the first month
          Tether’s report names its El Salvador company as the holder, the
          British Virgin Islands’ short-term holdings fell by{" "}
          {bnLong(-breakMar.bviBillsChange)}. The part of Latin America that TIC
          does not list country by country, which includes El Salvador, went
          from {bnLong(preMove.latamUnlistedBills)} to{" "}
          {bnLong(postMove.latamUnlistedBills)} in the same month. At every
          quarter-end since, that line has equalled {range(shareSince)} of
          Tether’s bills.
        </p>

        <ChartFrame
          day={project.day}
          title={`Since ${monthShort(moveFrame)}, an unnamed Latin American line in the Treasury’s data has matched ${range(shareSince)} of Tether’s bills`}
          subtitle={`Tether’s directly held T-bills against the TIC short-term holdings of the British Virgin Islands and of Latin American countries TIC does not list separately, US$ billion, quarter-ends, ${monthShort(firstQ.date)} to ${monthShort(lastQ.date)}`}
          source={`${tetherShort}; ${ticShort}`}
          alt={`Line chart, ${monthShort(firstQ.date)} to ${monthShort(lastQ.date)}. Tether’s T-bills rise from ${bnLong(firstQ.tetherBills)} to ${bnLong(lastQ.tetherBills)}. The British Virgin Islands line stays well below Tether until ${monthShort("2024-06")}, then holds ${range(bviShare2024)} of Tether’s bills until it drops in ${monthShort(moveFrame)}, when the unlisted Latin America line jumps to ${bnLong(postMove.latamUnlistedBills)}. Since then that line has been ${range(shareSince)} of Tether’s bills, ${bnLong(lastQ.latamUnlistedBills)} in ${monthShort(lastQ.date)}.`}
        >
          <LineChart
            series={[
              { name: "British Virgin Islands", label: "BVI", values: q.map((r) => r.bviBills) },
              { name: "Latin America, unlisted", label: "Latin Am.", values: q.map((r) => r.latamUnlistedBills) },
              { name: "Tether’s T-bills", label: "Tether", values: q.map((r) => r.tetherBills) },
            ]}
            highlight="Tether’s T-bills"
            x={q.map((r) => monthShort(r.date))}
            xTicks={xTicks}
            format={bn}
            tickFormat={(v) => `$${v}bn`}
            endWidth={96}
            annotation={{
              series: "Latin America, unlisted",
              index: moveI,
              dx: 24,
              dy: 44,
              label: <>Tether moves to El Salvador</>,
            }}
            caption="Tether’s T-bills and the TIC short-term holdings of the British Virgin Islands and unlisted Latin America, US$ billion, by quarter-end"
          />
        </ChartFrame>

        <p>
          The match is not perfect, and the earlier years are murkier. From{" "}
          {monthShort("2024-06")} to {monthShort("2024-12")} the British Virgin
          Islands line held {range(bviShare2024)} of Tether’s bills, after a{" "}
          {bnLong(breakJun.bviBillsChange)} jump in {month("2024-06")} that was
          not Tether buying: its bills rose {bnLong(breakJun.tetherBillsChangeQ1toQ2)}{" "}
          that quarter. Before then the line never held more than{" "}
          {pct(Math.max(...bviSharePre))} of what Tether reported, and the data
          does not show where the rest was counted. Even now the Latin America
          line is {bnLong(lastQ.tetherBills - lastQ.latamUnlistedBills)} short of
          Tether’s bills.
        </p>
        <p>
          Circle, which issues the USDC stablecoin, held{" "}
          {bnLong(circleNow.value)} of Treasuries outright in {month(headline)}.
          It is a US company and its reserve fund is a US fund, so the Treasury
          counts those holdings as domestic. It is in the charts for scale, in
          grey, not as a foreign holder.
        </p>
      </>
    ),
    caveat: (
      <Caveat>
        TIC records where a custodian says the holder is, not who ultimately owns
        the bills, so a line can hold more than one owner. Tether’s figures are
        its own quarterly reports with an accountant’s assurance opinion on a
        single date, not a full audit.
      </Caveat>
    ),
  }
}

/** Fallback body (templates without slots): the chart and the body. */
export default function Story(props: StoryProps) {
  const parts = chartStory(props)
  return (
    <>
      {parts.chart}
      {parts.body}
    </>
  )
}
