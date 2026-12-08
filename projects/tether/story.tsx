import { ChartFrame } from "@/kit/components/story"
import { BarChartRace, type RaceFrame } from "@/kit/numbers/bar-chart-race"
import { quarterLabel } from "@/kit/numbers/format"
import type { ChartStoryParts } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import raceJson from "./data/public/race_bills.json"
import rankingJson from "./data/public/ranking_latest.json"
import reconJson from "./data/public/reconciliation.json"
import stableJson from "./data/public/stablecoin_tbills.json"

/*
 * tether: Tether, Sovereign Nation. A one-thing page: the bar chart race,
 * with the method in the Methodology dialog. Every figure below is read
 * from data/public/ (written by build.py) and listed in project.json claims[].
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

// The race's label column is sized to its longest name: short names leave
// the bars room for the value label at 375 px. The Cayman Islands keep their
// full name.
const raceShort: Record<string, string> = {
  "United Kingdom": "UK",
  "United Arab Emirates": "UAE",
  "China, Mainland": "China",
  "Korea, South": "South Korea",
  "British Virgin Islands": "BVI",
  [CIRCLE]: "Circle",
}

// ---- the race: quarter-end frames from Tether's first figure (Q2 2021) to
// Q3 2026, so it never opens without a Tether row
const allFrames = raceJson.frames as { label: string; rows: Row[] }[]
const firstOf = (name: string) => allFrames.find((f) => f.rows.some((r) => r.name === name))!
const tetherFirst = firstOf(TETHER)
const raceFrames = allFrames.slice(allFrames.indexOf(tetherFirst))
const frames: RaceFrame[] = raceFrames.map((f) => ({
  label: quarterLabel(f.label),
  rows: f.rows.map((r) => ({ name: r.name, value: r.value })),
}))
const circleFirst = firstOf(CIRCLE)
const tetherRankFirst = tetherFirst.rows.find((r) => r.name === TETHER)!.rank
const moveFrame = "2025-03" // Tether's reserve holder moves from the BVI to El Salvador

// ---- the latest quarter-end, ranked
const headline = rankingJson.date
const latestRows = rankingJson.bills.rows as Row[]
const tetherNow = latestRows.find((r) => r.name === TETHER)!
const caymanNow = latestRows.find((r) => r.name === CAYMAN)!
const circleNow = latestRows.find((r) => r.name === CIRCLE)!
const totalRank = rankingJson.total.ranks.tether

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

// ---- the reconciliation: Tether's bills against the TIC lines that hold them
const q = reconJson.quarterly
const moveI = q.findIndex((r) => r.date === moveFrame)
const shareSince = q.slice(moveI).map((r) => r.latamUnlistedBills / r.tetherBills)
const breakMar = reconJson.breaks["2025-03"]
const preMove = reconJson.monthly.find((r) => r.date === "2025-02")!
const postMove = reconJson.monthly.find((r) => r.date === moveFrame)!
const shl25 = reconJson.benchmark["2025-06"]

// ---- Tether's own figures at the latest quarter-end
const tetherLatest = stableJson.tether.find((r) => r.date === headline)!
const tetherReserves = (tetherLatest as { totalReserves?: number }).totalReserves! / 1e9
// Tether's "direct and indirect" figure: bills plus overnight reverse repo (quoted, never ranked)
const tetherHeadline = tetherLatest.tbillsPlusOvernightRepo / 1e9

// ---- formats
const bnLong = (v: number) => `$${v.toFixed(1)} billion`
// The annual survey is published in whole billions
const bnSurvey = (v: number) => `$${v.toFixed(0)} billion`
const pct = (v: number) => `${Math.round(v * 100)}%`
const range = (xs: number[]) => `${pct(Math.min(...xs))} to ${pct(Math.max(...xs))}`
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`

export function chartStory(): ChartStoryParts {
  return {
    chart: (
      <ChartFrame
        subtitle={`US Treasury bills held, US$ billion: every country in the US Treasury’s figures against Tether’s own reports, quarter-ends, ${frames[0].label} to ${frames[frames.length - 1].label}`}
        note="Circle (slim grey bar, no rank) is a US stablecoin company, shown for comparison."
        alt={`Bar chart race of US Treasury bills held by country, ${frames[0].label} to ${frames[frames.length - 1].label}, with Tether added from ${quarterLabel(tetherFirst.label)}. Tether starts ${ordinal(tetherRankFirst)} and climbs to ${ordinal(prevRank)}, behind the Cayman Islands and ${overtaken.name}, from ${quarterLabel(prevRun[0].date)} to ${quarterLabel(prevRun[prevRun.length - 1].date)}. ${overtaken.name}’s holdings then fall, and from ${quarterLabel(rankSince)} Tether is ${ordinal(tetherNow.rank)}, with ${bnLong(tetherNow.value)} in ${quarterLabel(headline)}, behind only the Cayman Islands at ${bnLong(caymanNow.value)}. Circle, shown for comparison, holds ${bnLong(circleNow.value)}.`}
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
              text: `${quarterLabel(moveFrame)}: Tether has moved to El Salvador, and its bills seem to show up, unnamed, under Latin America`,
            },
          ]}
          holdMs={650}
          prefix="$"
          suffix="bn"
          decimals={1}
        />
      </ChartFrame>
    ),
  }
}

export function methodology(): MethodologyParts {
  return {
    method: (
      <>
        <p>
          <b>Tether.</b> Every quarter Tether publishes a report on the reserves behind
          its stablecoin, with an accountant’s opinion on it. I took the US Treasury
          bills it owns outright from each report, {month(tetherFirst.label)} to{" "}
          {month(headline)}: {bnLong(tetherNow.value)} of its {bnLong(tetherReserves)} of
          reserves at the latest. Bills are its only Treasuries; the rest of its
          reserves includes repo loans, Bitcoin, gold, shares and secured loans.
        </p>
        <p>
          <b>The countries.</b> The US Treasury’s TIC data (Table 3) lists foreign
          holdings of Treasuries by country every month. Tether’s bills all mature
          within a year, so I set them against each country’s short-term holdings
          (bills), at the same quarter-end, not against notes and bonds.
        </p>
        <p>
          <b>Circle</b>, which issues the USDC stablecoin, is a US company, so the
          Treasury counts its holdings as domestic. It is in the race for scale, with
          no rank.
        </p>
        <p>
          <b>The unnamed Latin America line.</b> Tether’s reports say its group moved
          from the British Virgin Islands to El Salvador in January 2025. In{" "}
          {month(moveFrame)} the British Virgin Islands’ bills fell by{" "}
          {bnLong(-breakMar.bviBillsChange)}, and the part of Latin America that TIC
          doesn’t list country by country, which includes El Salvador, went from{" "}
          {bnLong(preMove.latamUnlistedBills)} to {bnLong(postMove.latamUnlistedBills)}.
          At every quarter-end since, that line has equalled {range(shareSince)} of
          Tether’s bills: a match in size, not proof. The Treasury’s June 2025 annual
          survey counts {bnSurvey(shl25.shortTermBn["El Salvador"]!)} of short-term
          Treasuries in El Salvador. That line is not a country, so it isn’t ranked.
          From June to December 2024, the part of the British Virgin Islands line that
          looks like Tether’s bills is taken out; that changes none of Tether’s ranks.
        </p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          TIC books bills where a US custodian says the holder is, not who owns them, so
          a country’s figure adds up many holders, and Tether is one company. The ranks
          measure scale, not a league of owners.
        </li>
        <li>
          Bills only. Against countries’ total Treasury holdings (bills, notes and
          bonds), Tether would be {ordinal(totalRank)}.
        </li>
        <li>
          Repo loans are not counted. Tether’s own headline figure,{" "}
          {bnLong(tetherHeadline)}, adds overnight reverse repos to its bills.
        </li>
        <li>
          Tether’s figures are its own reports, each with an accountant’s
          reasonable-assurance opinion on one day’s reserves (ISAE 3000; Moore Cayman
          and MHA Cayman to March 2022, BDO since June 2022). That is not an audit.
        </li>
        <li>TIC revises past months: these are the figures as published when retrieved.</li>
      </ul>
    ),
  }
}
