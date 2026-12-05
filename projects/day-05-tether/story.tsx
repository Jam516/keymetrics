import { DumbbellChart, type DumbbellDatum } from "@/kit/charts/dumbbell"
import { LineChart, yearTicks } from "@/kit/charts/line"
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
// the bars room for the value label at 375 px. The Cayman Islands keep their
// full name, as everywhere else on the page.
const raceShort: Record<string, string> = {
  ...short,
  "British Virgin Islands": "BVI",
  [CIRCLE]: "Circle",
}
const nameOf = (n: string) => short[n] ?? n

// ---- the race: quarter-end frames from Tether's first figure (Q2 2021) to
// Q3 2026, so it never opens without a Tether row
const allFrames = raceJson.frames as { label: string; rows: Row[] }[]
const firstOf = (name: string) =>
  allFrames.find((f) => f.rows.some((r) => r.name === name))!
const tetherFirst = firstOf(TETHER)
const raceFrames = allFrames.slice(allFrames.indexOf(tetherFirst))
const frames: RaceFrame[] = raceFrames.map((f) => ({
  label: quarterLabel(f.label),
  rows: f.rows.map((r) => ({ name: r.name, value: r.value })),
}))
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
// Chart 2: Tether and the countries ahead of it at its first figure, then and now.
const tetherThen = tetherFirst.rows.find((r) => r.name === TETHER)!.value
const nowOf = (name: string) => latestRows.find((r) => r.name === name)?.value ?? 0
const dumbbell: DumbbellDatum[] = [
  { name: TETHER, before: tetherThen, after: tetherNow.value },
  ...aheadThen.map((c) => ({ name: c.name, label: nameOf(c.name), before: c.value, after: nowOf(c.name) })),
]
const passedSet = new Set(passed.map((c) => c.name))
const passedLabel = (d: DumbbellDatum) =>
  d.name === TETHER ? "" : passedSet.has(d.name) ? quarterLabel(passedAt(d.name)!) : "not yet"

// ---- how Tether reached 2nd: its rank at each quarter-end since Mar 2025
const hist = rankingJson.rankHistory
// the first quarter-end from which Tether has held its current rank
let sinceI = hist.length - 1
while (sinceI > 0 && hist[sinceI - 1].tetherRank === tetherNow.rank) sinceI--
const rankSince = hist[sinceI].date
// the run of quarter-ends just before that, at the rank below
let runI = sinceI - 1
while (runI > 0 && hist[runI - 1].tetherRank === hist[sinceI - 1].tetherRank) runI--
const prevRun = hist.slice(runI, sinceI)
const prevRank = prevRun[0].tetherRank
// the country that fell below Tether when it took its current rank
const overtaken = prevRun[prevRun.length - 1].ahead.find(
  (a) => !hist[sinceI].ahead.some((b) => b.name === a.name)
)!
const valueAt = (name: string, date: string) =>
  raceFrames.find((f) => f.label === date)!.rows.find((r) => r.name === name)!.value
const overtakenFrom = valueAt(overtaken.name, prevRun[prevRun.length - 1].date)
const overtakenTo = valueAt(overtaken.name, rankingJson.date)

// ---- the reconciliation: Tether's bills against the TIC lines that hold them
const q = reconJson.quarterly
const moveI = q.findIndex((r) => r.date === moveFrame)
const shareSince = q.slice(moveI).map((r) => r.latamUnlistedBills / r.tetherBills)
const bviShare2024 = q
  .filter((r) => r.date >= "2024-06" && r.date < moveFrame)
  .map((r) => r.bviBills / r.tetherBills)
const breakMar = reconJson.breaks["2025-03"]
const breakJun = reconJson.breaks["2024-06"]
const preMove = reconJson.monthly.find((r) => r.date === "2025-02")!
const postMove = reconJson.monthly.find((r) => r.date === moveFrame)!
const lastQ = q[q.length - 1]
const firstQ = q[0]

// ---- formats
const bn = (v: number) => `$${v.toFixed(1)}bn`
const bnLong = (v: number) => `$${v.toFixed(1)} billion`
// The annual survey is published in whole billions
const bnSurvey = (v: number) => `$${v.toFixed(0)} billion`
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

const growth = Math.round(tetherNow.value / tetherThen)
const headline = rankingJson.date

// Bills as part of everything backing the tokens (the report's "Total Assets")
const tetherLatest = stableJson.tether.find((r) => r.date === headline)!
const tetherReserves = (tetherLatest as { totalReserves?: number }).totalReserves! / 1e9

// Tether's own rank claim: its 1 May 2026 release (Q1 2026 report) called it the
// 17th-largest holder, counting bills plus overnight and term reverse repo.
const SELF_RANK = { date: "2026-03", rank: 17 }
const selfRow = stableJson.tether.find((r) => r.date === SELF_RANK.date)!
const selfExposure = (selfRow.tbills + (selfRow.overnightReverseRepo ?? 0) + (selfRow.termReverseRepo ?? 0)) / 1e9

// The annual survey (SHL Table A7) against the monthly lines
const shl24 = reconJson.benchmark["2024-06"]
const shl25 = reconJson.benchmark["2025-06"]
// The Bahamas line: the two quarters (Q4 2021, Q3 2022) it rose about as much as Tether's bills
const bah = (d: string) => reconJson.bahamasSteps.find((r) => r.date === d)!
const bahQ4 = bah("2021-12")
const bahQ3 = bah("2022-09")

export function chartStory({ project }: StoryProps): ChartStoryParts {
  const ticShort = "US Treasury, TIC Table 3 (short-term holdings)"
  const tetherShort = "Tether quarterly reserves reports"

  // Ticks on each December quarter-end, labelled "Dec ’24" (not "’25") so the
  // March 2025 jump reads in 2025, then the last quarter-end in place of the
  // December just before it; under 480px odd years are hidden, and so is any
  // tick within two years of the last one, which would run into its label.
  const xTicks = [
    ...yearTicks(q.map((r) => r.date), { minor: (y) => y % 2 === 1 })
      .filter((t) => t.index < q.length - 4)
      .map((t) => (q.length - 1 - t.index <= 8 ? { ...t, minor: true } : t)),
    {
      index: q.length - 1,
      label: monthShort(lastQ.date),
      short: `${monthShort(lastQ.date).slice(0, 3)} ’${lastQ.date.slice(2, 4)}`,
    },
  ]

  return {
    chart: (
      <ChartFrame
        day={project.day}
        title={`From ${ordinal(tetherRankFirst)} in ${monthShort(tetherFirst.label)} to ${ordinal(tetherNow.rank)} since ${monthShort(rankSince)}: Tether’s climb against every country’s Treasury bills`}
        subtitle={`Short-term US Treasury holdings (bills), US$ billion, every country in TIC Table 3 against Tether’s directly held T-bills, quarter-ends, ${frames[0].label} to ${frames[frames.length - 1].label}`}
        note={
          <>
            {`Circle (slim grey bar, no rank) is a US company, shown for comparison only. From ${quarterLabel("2024-06")} to ${quarterLabel("2024-12")} Tether’s bills appear to sit in the British Virgin Islands line, so the line’s rise above its May 2024 level (at most Tether’s bills) is taken out of it there; that changes none of Tether’s ranks. From ${quarterLabel(moveFrame)} they appear to sit in TIC’s unlisted Latin America line, which is not a country and is not ranked.`}
          </>
        }
        source={`${ticShort}; ${tetherShort}; Circle USDC examination reports`}
        alt={`Bar chart race of short-term US Treasury holdings by country, ${frames[0].label} to ${frames[frames.length - 1].label}, with Tether’s T-bills added from ${quarterLabel(tetherFirst.label)}. Tether starts ${ordinal(tetherRankFirst)} and climbs to ${ordinal(prevRank)}, behind the Cayman Islands and ${overtaken.name}, from ${quarterLabel(prevRun[0].date)} to ${quarterLabel(prevRun[prevRun.length - 1].date)}. ${overtaken.name}’s holdings then fall, and from ${quarterLabel(rankSince)} Tether is ${ordinal(tetherNow.rank)}, with ${bnLong(tetherNow.value)} in ${quarterLabel(headline)}, behind only the Cayman Islands at ${bnLong(caymanNow.value)}. Circle, shown for comparison, holds ${bnLong(circleNow.value)}.`}
      >
        <BarChartRace
          frames={frames}
          highlight={TETHER}
          compare={CIRCLE}
          compareRank={false}
          top={tetherRankFirst}
          scale="all"
          labels={raceShort}
          missing={{
            [CIRCLE]: `Circle: no itemised figure before ${quarterLabel(circleFirst.label)}`,
          }}
          annotations={[
            {
              at: quarterLabel(moveFrame),
              name: TETHER,
              text: `From ${quarterLabel(moveFrame)}, after Tether’s move to El Salvador, its bills appear in TIC’s unlisted Latin America line`,
            },
          ]}
          holdMs={650}
          prefix="$"
          suffix="bn"
          decimals={1}
        />
      </ChartFrame>
    ),
    finding: (
      <>
        Tether reported holding {bnLong(tetherNow.value)} of US Treasury bills
        directly at 30 {month(headline)}. Set against each country’s
        short-term Treasuries in the Treasury’s TIC data, only the Cayman
        Islands holds more, though each country’s line adds up every holder US
        custodians report there, and Tether is one company. On total holdings
        (bills, notes and bonds) it would rank {ordinal(totalRank)}.
      </>
    ),
    body: (
      <>
        <p>
          Tether’s first T-bill figure, in {month(tetherFirst.label)}, was{" "}
          {bnLong(tetherThen)}. That would have ranked {ordinal(tetherRankFirst)}:{" "}
          {aheadThen.length} countries held more. Its bills have grown about{" "}
          {growth}-fold since, and it has passed {passed.length} of those{" "}
          {aheadThen.length}. Only the Cayman Islands is still ahead.
        </p>
        <p>
          {overtaken.name} made the last step, not Tether. From{" "}
          {month(prevRun[0].date)} to {month(prevRun[prevRun.length - 1].date)}{" "}
          Tether was {ordinal(prevRank)}, behind the Cayman Islands and{" "}
          {overtaken.name}. Then {overtaken.name}’s short-term holdings fell from{" "}
          {bnLong(overtakenFrom)} to {bnLong(overtakenTo)} in six months, and
          Tether has been {ordinal(tetherNow.rank)} since {month(rankSince)}.
        </p>

        <ChartFrame
          title={`Tether has passed ${passed.length} of the ${aheadThen.length} countries that held more bills in ${monthShort(tetherFirst.label)}`}
          subtitle={`Short-term US Treasury holdings (bills), US$ billion, ${month(tetherFirst.label)} (ring) and ${month(headline)} (dot), Tether and the ${aheadThen.length} countries that held more in ${month(tetherFirst.label)}. Dashed line: Tether in ${month(headline)}. Right: the quarter Tether moved ahead of each for good`}
          source={`${ticShort}, ${monthShort(tetherFirst.label)} and ${monthShort(headline)}; ${tetherShort}`}
          alt={`Dot chart of short-term US Treasury holdings in ${month(tetherFirst.label)} and ${month(headline)}. Tether rises from ${bnLong(tetherThen)} to ${bnLong(tetherNow.value)} and has passed ${passed.length} of the ${aheadThen.length} countries ahead of it in ${month(tetherFirst.label)}, the last of them ${overtaken.name} in ${quarterLabel(rankSince)}, after ${overtaken.name}’s holdings fell to ${bnLong(overtakenTo)}. Only the Cayman Islands, at ${bnLong(caymanNow.value)}, is still ahead; ${third.name} is next at ${bnLong(third.value)}.`}
        >
          <DumbbellChart
            data={dumbbell}
            highlight={[TETHER]}
            format={bn}
            beforeLabel={monthShort(tetherFirst.label)}
            afterLabel={monthShort(headline)}
            sort="after"
            changeLabel="Passed"
            formatChange={passedLabel}
            changeWidth="5.5em"
            labelRoom={64}
            nameWidth="8em"
            keyRow={TETHER}
            reference={tetherNow.value}
            mobileTop={dumbbell.length}
            noun="holders"
            caption={`Short-term US Treasury holdings, US$ billion, ${month(tetherFirst.label)} and ${month(headline)}, with the quarter Tether moved ahead of each country for good`}
          />
        </ChartFrame>

        <p>
          The comparison is on maturity. Tether’s Treasuries are all bills,
          which mature within a year, so it is ranked against each country’s
          short-term holdings in the Treasury’s TIC data, not against their
          notes and bonds. Bills are {bnLong(tetherNow.value)} of its{" "}
          {bnLong(tetherReserves)} of reserves; the rest includes repo loans,
          Bitcoin, gold, shares and secured loans. Only bills Tether owns
          outright count. Tether’s own headline figure, in its release of 30
          October 2026, is {bnLong(tetherHeadline)} of “direct and indirect”
          holdings: in its reserves report, that is the bills plus overnight
          reverse repos, cash it lends against Treasuries that it hands back
          when the loan ends. That is not ranked here.
        </p>
        <p>
          The lines around Tether are financial centres more than nations: the
          Cayman Islands, Ireland, Luxembourg and Belgium largely stand for
          funds and custodians holding bills for owners elsewhere. Tether ranks
          itself differently: its release of 1 May 2026 called it the{" "}
          {ordinal(SELF_RANK.rank)}-largest holder of US Treasuries, counting{" "}
          {bnLong(selfExposure)} of bills and repo in {month(SELF_RANK.date)}.
          Counted this page’s way, its bills alone against each country’s total
          holdings, it would be {ordinal(totalRank)} in {month(headline)}.
        </p>
        <p>
          The bigger finding is that Tether appears to be in the Treasury’s
          table already, without its name on it. Tether’s reports say its group moved
          from the British Virgin Islands to El Salvador in January 2025. Two
          months later, in {month(moveFrame)}, the British Virgin Islands’
          short-term holdings fell by {bnLong(-breakMar.bviBillsChange)}, and the
          part of Latin America that TIC does not list country by country, which
          includes El Salvador, went from {bnLong(preMove.latamUnlistedBills)} to{" "}
          {bnLong(postMove.latamUnlistedBills)}. At every quarter-end since, that
          line has equalled {range(shareSince)} of Tether’s bills.
        </p>
        <p>
          The Treasury’s own annual survey, which names El Salvador separately,
          points the same way: in {month("2025-06")} it counts{" "}
          {bnSurvey(shl25.shortTermBn["El Salvador"]!)} of short-term Treasuries
          held in El Salvador, up from under $0.5 billion a year earlier.
        </p>

        <ChartFrame
          title={`Since ${monthShort(moveFrame)}, an unnamed Latin American line in the Treasury’s data has equalled ${range(shareSince)} of Tether’s bills`}
          subtitle={`Tether’s directly held T-bills against the TIC short-term holdings of the British Virgin Islands (dashed) and of Latin American countries TIC does not list separately, US$ billion, quarter-ends, ${monthShort(firstQ.date)} to ${monthShort(lastQ.date)}. Bracket: the gap in ${monthShort(lastQ.date)}`}
          source={`${tetherShort}; ${ticShort}`}
          alt={`Line chart, ${monthShort(firstQ.date)} to ${monthShort(lastQ.date)}. Tether’s T-bills rise from ${bnLong(firstQ.tetherBills)} to ${bnLong(lastQ.tetherBills)}. The British Virgin Islands line, dashed, stays well below Tether until ${monthShort("2024-06")}, then holds ${range(bviShare2024)} of Tether’s bills until it drops in ${monthShort(moveFrame)}, when the unlisted Latin America line jumps to ${bnLong(postMove.latamUnlistedBills)}. Since then that line has been ${range(shareSince)} of Tether’s bills, ${bnLong(lastQ.latamUnlistedBills)} in ${monthShort(lastQ.date)}.`}
        >
          <LineChart
            series={[
              { name: "British Virgin Islands", label: "BVI", values: q.map((r) => r.bviBills), dashed: true },
              { name: "Latin America, unlisted", label: "Latin Am.", values: q.map((r) => r.latamUnlistedBills) },
              { name: "Tether’s T-bills", label: "Tether", values: q.map((r) => r.tetherBills) },
            ]}
            highlight="Tether’s T-bills"
            compare="Latin America, unlisted"
            bracket={{
              from: "Tether’s T-bills",
              to: "Latin America, unlisted",
              label: `${bn(lastQ.tetherBills - lastQ.latamUnlistedBills)} gap`,
            }}
            baseline={false}
            yGutter
            x={q.map((r) => monthShort(r.date))}
            xTicks={xTicks}
            format={bn}
            tickFormat={(v) => `$${v}bn`}
            endWidth={132}
            annotation={{
              series: "Latin America, unlisted",
              index: moveI,
              dx: 24,
              dy: 44,
              // Two explicit lines keep the note's paper box as narrow as its text.
              label: (
                <>
                  Tether moves
                  <br />
                  to El Salvador
                </>
              ),
            }}
            caption="Tether’s T-bills and the TIC short-term holdings of the British Virgin Islands and unlisted Latin America, US$ billion, by quarter-end"
          />
        </ChartFrame>

        <p>
          The match is not perfect, and the earlier years are murkier. The
          monthly British Virgin Islands line jumped{" "}
          {bnLong(breakJun.bviBillsChange)} in {month("2024-06")}, when Tether’s
          bills rose only {bnLong(breakJun.tetherBillsChangeQ1toQ2)} over the
          whole quarter. One reading is a custodian starting to report, under
          the British Virgin Islands, bills Tether already owned: from then on
          the line tracks Tether’s bills, until they move to the Latin America
          line in {month(moveFrame)}. The annual survey cuts against that
          reading: for the same month it counts just{" "}
          {bnSurvey(shl24.shortTermBn["British Virgin Islands"]!)} of short-term
          Treasuries in the British Virgin Islands, against the monthly line’s{" "}
          {bnLong(shl24.monthly["British Virgin Islands"])}. In two quarters, the
          Bahamas line rose about as much as Tether’s bills: it rose{" "}
          {bnLong(bahQ4.bahamasBillsChange)} against Tether’s{" "}
          {bnLong(bahQ4.tetherBillsChange)} in the last quarter of 2021, and{" "}
          {bnLong(bahQ3.bahamasBillsChange)} against{" "}
          {bnLong(bahQ3.tetherBillsChange)} in the third quarter of 2022. Even now
          the Latin America line is{" "}
          {bnLong(lastQ.tetherBills - lastQ.latamUnlistedBills)} short of
          Tether’s bills.
        </p>
        <p>
          Circle, which issues the USDC stablecoin, held{" "}
          {bnLong(circleNow.value)} of Treasuries outright in {month(headline)}.
          It is a US company and its reserve fund is a US fund, so the Treasury
          counts those holdings as domestic. It is in the race for scale, as a
          slim grey bar without a rank, not as a foreign holder.
        </p>
      </>
    ),
    caveat: (
      <Caveat>
        TIC records where a custodian says the holder is, not who ultimately owns
        the bills, so a line can hold more than one owner, and TIC revises past
        months: these are the figures as published when retrieved. The ranking compares
        Tether only with countries outside the US: US money funds and the Federal Reserve
        are not in TIC. Tether’s figures are its own quarterly reports, each with
        an accountant’s reasonable-assurance opinion on one day’s reserves
        report under ISAE 3000 (Moore Cayman and MHA Cayman to March 2022, BDO
        since June 2022), not an audit.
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
