import { LineChart, type IndexTick } from "@/kit/charts/line"
import { ChartFrame } from "@/kit/components/story"
import type { StoryProps } from "@/kit/project/story"

import cpi from "./data/public/cpi.json"
import leaderboard from "./data/public/leaderboard.json"
import national from "./data/public/national.json"
import summary from "./data/public/summary.json"
import {
  bound,
  districtKey,
  fixApos,
  int,
  monthLong,
  pct,
  pctYear,
  pounds,
  pts,
  range,
  boardDecimals,
  titleCase,
  type Group,
} from "./street"

import "./street-ticker.css"

/*
 * Day 2: Street Ticker, the story under the lookup (template "lookup",
 * remote mode), led by the districts (Kofi's reframe, 2026-12-05). Every
 * number comes from data/public/ (build.py) and is a claim in project.json.
 * On a result page the result's chart carries the Day mark, so the story's
 * chart leaves it off (resultKey).
 */

type DEntry = {
  district: string
  la: string
  pairs: number
  annualised: number
  lo: number
  hi: number
  total_return: number
  rank: number
  joint_rank: number
}
type SEntry = (typeof leaderboard.breakaway.houses.best)[number]
type Board = {
  eligible: number
  joint_first: number
  joint_last: number
  first_lo: number
  last_hi: number
  best: DEntry[]
  worst: DEntry[]
}
const BASE = "/20/street-ticker"
const s = summary
const D = leaderboard.districts
const head = s.district_board.headline
const hold = s.checks.holdout.street_subset
const recon = s.checks.hpi_reconciliation
const cal = s.street_model.band_calibration
const nb = s.checks.newbuild_first_sales
const rob = s.district_board.robustness
const brk = leaderboard.breakaway
const spot = s.district_board.hpi_spot_checks
/** Median gap in annualised change, district index vs UK HPI, where one district is most of its LA. */
const spotMedian = (() => {
  // From the unrounded 1995-2025 growth (30 years), not the rounded annualised fields.
  const yearly = (pct: number) => ((1 + pct / 100) ** (1 / 30) - 1) * 100
  const g = spot
    .map((x) => Math.abs(yearly(x.ours_growth_1995_2025_pct) - yearly(x.hpi_growth_1995_2025_pct)))
    .sort((a, b) => a - b)
  const m = g.length >> 1
  return g.length % 2 ? g[m] : (g[m - 1] + g[m]) / 2
})()
/** The last period is the average of January to the cutoff month: "January–April 2026". */
const lastPeriod = `January–${monthLong(s.cutoff_month)}`
const noun = (g: Group) => (g === "houses" ? "house" : "flat")
const word = (g: Group) => (g === "houses" ? "Houses" : "Flats")
/** A model estimate, so two significant figures: £1,136,000 → "£1.1 million", £71,000 → "£71,000". */
const roughPounds = (v: number) => (v >= 1e6 ? `£${(v / 1e6).toFixed(1)} million` : pounds(v))
const times = (total: number) => `${(1 + total).toFixed(1)}×`

function yearTicks(periods: string[]): IndexTick[] {
  return periods
    .map((p, index) => ({ index, label: p, short: `’${p.slice(2)}`, minor: Number(p) % 10 === 0 }))
    .filter((t) => Number(t.label) % 5 === 0)
}

function DistrictCell({ e, joint }: { e: DEntry; joint?: string }) {
  return (
    <>
      <a href={`${BASE}/${districtKey(e.district)}`}>{e.district}</a>
      <span className="st-sub">
        {e.la}
        {joint ? <span className="st-tie"> · {joint}</span> : null}
      </span>
    </>
  )
}

/**
 * Joint first (or last): a district the data cannot separate from first (or last) place, marked
 * beside its name, so the # column stays a plain ordinal rank. The end district itself is marked
 * only when it shares the place.
 */
const isJoint = (e: DEntry, shared: number) => e.joint_rank === 1 && (e.rank !== 1 || shared > 1)

// Regional boards (`compact`) show REGION_ROWS rows, with the same columns as the national
// boards: 40 rows of 10 sat in the landing page's HTML and its RSC payload and kept its LCP
// over 1,200 ms on the throttled mobile profile. "Since 1995" stays at 375 px (header on two lines).
// Their captions (each region's counts) are data like their rows (data-k-data); the national
// boards' captions are scanned (data-k-text).
const REGION_ROWS = 3
function DistrictBoard({
  title,
  rows,
  caption,
  side,
  shared,
  edge,
  compact = false,
}: {
  title: string
  rows: DEntry[]
  caption: string
  side: "best" | "worst"
  /** How many districts share the end place (joint_first or joint_last). */
  shared: number
  /** The end's bound: the highest lower bound (best) or the lowest upper bound (worst). */
  edge: number
  compact?: boolean
}) {
  const joint = side === "best" ? "joint first" : "joint last"
  const dec = boardDecimals(rows, side, edge)
  return (
    <div className="st-board">
      <h3>{title}</h3>
      <table className="st-table" data-k-data="">
        <caption {...(compact ? {} : { "data-k-text": "" })}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="st-n">
              #
            </th>
            <th scope="col">District</th>
            <th scope="col" className="st-n">
              A year
            </th>
            <th scope="col" className="st-n st-wide">
              Since {D.span[0]}
            </th>
            <th scope="col" className="st-n">
              Sales
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => (
            <tr key={e.district}>
              <td className="st-n">{e.rank}</td>
              <td>
                <DistrictCell e={e} joint={isJoint(e, shared) ? joint : undefined} />
              </td>
              <td className="st-n">
                {pctYear(e.annualised)}
                <span className="st-sub">{range(e.lo, e.hi, dec[i])}</span>
              </td>
              <td className="st-n st-wide">{times(e.total_return)}</td>
              <td className="st-n">{int(e.pairs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * A board's caption. Regional boards (`rows` given) leave out the "#" and rounding notes the national
 * boards above already give: 40 of these captions sit in the landing page's HTML and RSC payload, and
 * the full text pushed the document past a TCP round trip (LCP 1,212 ms on the throttled profile).
 */
function boardCaption(b: Board, g: Group, side: "best" | "worst", where: string, rows?: number) {
  const compact = rows !== undefined
  rows ??= b[side].length
  const n = side === "best" ? b.joint_first : b.joint_last
  const shown = Math.min(rows, b[side].length)
  const end = side === "best" ? "first" : "last"
  // The joint sentence only when the place is shared; say so when some sharers are below the rows shown.
  const joint =
    n > 1
      ? ` Joint ${end}: its range overlaps the ${side === "best" ? "leader’s" : "last place’s"} (${int(n)} districts in all${n > shown ? `, ${int(shown)} shown` : ""})`
      : ""
  const notes = compact
    ? ""
    : ` # counts from the ${side === "best" ? "top" : "bottom"}. Under each figure, its 80% range, to two decimals, or three where two would make it seem to meet the end’s range; ranges are compared before rounding.`
  return `The ${shown} ${noun(g)} districts with the ${side === "best" ? "highest" : "lowest"} yearly change of ${int(b.eligible)} ranked in ${where}, ${D.span[0]} to ${lastPeriod}.${notes}${joint}`
}

function StreetCell({ e }: { e: SEntry }) {
  return (
    <>
      <a href={`${BASE}/${e.key}`}>{fixApos(titleCase(e.street))}</a>
      <span className="st-sub">
        {e.district} · {fixApos(e.label)}
      </span>
    </>
  )
}

function BreakawayBoard({ g, side }: { g: Group; side: "best" | "worst" }) {
  const rows = brk[g][side]
  return (
    <div className="st-board">
      <h3>
        {word(g)}: {side === "best" ? "furthest ahead of" : "furthest behind"} their district
      </h3>
      <table className="st-table" data-k-data="">
        <caption data-k-text="">
          {(() => {
            const all = side === "best" ? brk[g].above : brk[g].below
            const who = `${noun(g)} streets that clearly ${side === "best" ? "beat" : "trail"} their own district`
            const lead =
              all === rows.length
                ? `The ${int(all)} ${who}, by gap a year`
                : `Of the ${int(all)} ${who}, the ${rows.length} with the biggest gap a year`
            return `${lead}, ${D.span[0]} to ${lastPeriod}. Under each gap, its 80% range`
          })()}
        </caption>
        <thead>
          <tr>
            <th scope="col">Street</th>
            <th scope="col" className="st-n">
              A year
            </th>
            <th scope="col" className="st-n st-wide">
              District
            </th>
            <th scope="col" className="st-n">
              Gap
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.key}>
              <td>
                <StreetCell e={e} />
              </td>
              <td className="st-n">{pctYear(e.annualised)}</td>
              <td className="st-n st-wide">{pctYear(e.district_annualised)}</td>
              <td className="st-n">
                {e.excess_vs_district > 0 ? "+" : "−"}
                {pts(e.excess_vs_district)} pts
                <span className="st-sub">
                  {bound(e.excess_vs_district_lo)} to {bound(e.excess_vs_district_hi)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Story({ project, resultKey }: StoryProps) {
  const span = `${D.span[0]} to ${lastPeriod}`
  const hb = D.national.houses.best[0]
  const hw = D.national.houses.worst[0]
  const fb = D.national.flats.best[0]
  const fw = D.national.flats.worst[0]
  const hh = head.houses
  const ser = D.series.houses
  const cpiIndex = cpi.annual.map((v) => (v / cpi.annual[0]) * 100)
  const chartTitle = `Since 1995 houses in ${hb.district} rose ${times(hb.total_return)}; in ${hw.district}, ${times(hw.total_return)}`
  const moves = (g: Group) => pct(brk[g].moves_with_district_share, g === "houses" ? 2 : 1)
  const movers = (g: Group) => int(brk[g].eligible - brk[g].above - brk[g].below)
  const sep = s.neighbour_separation.houses
  return (
    <>
      {resultKey ? null : (
        <>
          <p className="st-lede">
            Since 1995 house prices in {hb.district} ({hb.la}) have gone up {times(hb.total_return)}; in{" "}
            {hw.district} ({hw.la}) {times(hw.total_return)}, before inflation (consumer prices rose{" "}
            {times(s.cpi_growth_pct / 100)}).
            {"best_typical_1995" in hh
              ? ` A typical ${hb.district} house sold for ${pounds(hh.best_typical_1995)} in 1995 and, on its district’s index, would now be worth about ${roughPounds(hh.best_typical_now)}; a typical ${hw.district} house went from ${pounds(hh.worst_typical_1995)} to about ${roughPounds(hh.worst_typical_now)} on the same basis.`
              : ""}{" "}
            Those are the ends of a ranking of {int(hh.eligible)} postcode districts. Almost every street measured since 1995
            can’t be told apart from its district: type your postcode to see yours.
          </p>
          <ul className="st-tape" data-k-data="" aria-label="Best and worst postcode districts since 1995, houses">
            <li className="st-tape-head" aria-hidden="true">
              Houses since 1995 · top
            </li>
            {D.national.houses.best.slice(0, 3).map((e) => (
              <li key={e.district} data-k-row={e.district}>
                <a href={`${BASE}/${districtKey(e.district)}`}>{e.district}</a>{" "}
                <span className="st-tape-type">{e.la}</span> {times(e.total_return)}
              </li>
            ))}
            <li className="st-tape-head" aria-hidden="true">
              Bottom
            </li>
            {D.national.houses.worst.slice(0, 3).map((e) => (
              <li key={e.district} data-k-row={e.district}>
                <a href={`${BASE}/${districtKey(e.district)}`}>{e.district}</a>{" "}
                <span className="st-tape-type">{e.la}</span> {times(e.total_return)}
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>The best and worst postcode districts</h2>
      <ChartFrame
        day={resultKey ? undefined : project.day}
        title={chartTitle}
        subtitle={`Repeat-sales price index, houses, 1995 = 100, ${span}, with England and Wales and consumer prices (CPI). Shaded: ${ser.best.district}’s 80% range`}
        source="HM Land Registry Price Paid Data; ONS CPI (D7BT)"
        alt={`Line chart: ${chartTitle}. All houses in England and Wales rose ${times(s.ew_houses_growth_pct / 100)} and consumer prices ${times(s.cpi_growth_pct / 100)}.`}
      >
        <LineChart
          series={[
            { name: "Consumer prices (CPI)", label: "CPI", values: cpiIndex, dashed: true },
            { name: "England and Wales houses", label: "E&W", values: national.houses.index },
            { name: `${ser.worst.district} houses`, label: ser.worst.district, values: ser.worst.index },
            { name: `${ser.best.district} houses`, label: ser.best.district, values: ser.best.index },
          ]}
          highlight={`${ser.best.district} houses`}
          compare={`${ser.worst.district} houses`}
          band={{ series: `${ser.best.district} houses`, lo: ser.best.lo, hi: ser.best.hi, label: "80% range" }}
          x={national.periods}
          xTicks={yearTicks(national.periods)}
          format={int}
          endWidth={72}
          caption={`House price index by year, 1995 = 100: ${ser.best.district}, ${ser.worst.district}, England and Wales, and CPI`}
        />
      </ChartFrame>
      <p>
        Every postcode district with enough repeat sales of the same kind of home is ranked on how fast its prices
        rose a year from {span}: {int(hh.eligible)} for houses and {int(head.flats.eligible)} for flats. Houses in{" "}
        {hb.district} rose {pctYear(hb.annualised)} a year and in {hw.district} {pctYear(hw.annualised)}, a gap of{" "}
        {hh.annualised_gap_pp.toFixed(1)} points a year. At the ends the 80% ranges are narrow ({hb.district}{" "}
        {bound(hb.lo)}% to {bound(hb.hi)}%, {hw.district} {bound(hw.lo)}% to {bound(hw.hi)}%), so the two ends are
        far apart and clearly so. Near each end,
        though, districts can’t be separated: {int(hh.joint_first)} share first place and {int(hh.joint_last)}{" "}
        share last.
      </p>
      {(["houses", "flats"] as const).map((g) => (
        <div key={g}>
          {g === "flats" ? (
            <p className="st-note">
              Flats in {fb.district} rose {pctYear(fb.annualised)} a year and in {fw.district}{" "}
              {pctYear(fw.annualised)}. Read the flats boards with care: across local authorities our flat
              indices rose a median {recon.flats_2005_2025.ours_median_growth_pct.toFixed(1)}% from 2005 to 2025
              against {recon.flats_2005_2025.hpi_median_growth_pct.toFixed(1)}% in the official UK House Price
              Index, so they are less validated than houses.
            </p>
          ) : null}
          <DistrictBoard
            title={`${word(g)}: best districts in England and Wales`}
            rows={D.national[g].best}
            caption={boardCaption(D.national[g], g, "best", "England and Wales")}
            side="best"
            shared={D.national[g].joint_first}
            edge={D.national[g].first_lo}
          />
          <DistrictBoard
            title={`${word(g)}: worst districts in England and Wales`}
            rows={D.national[g].worst}
            caption={boardCaption(D.national[g], g, "worst", "England and Wales")}
            side="worst"
            shared={D.national[g].joint_last}
            edge={D.national[g].last_hi}
          />
        </div>
      ))}

      <h2>By region</h2>
      {Object.entries(D.regions).map(([region, byGroup]) => (
        <details key={region} className="st-region">
          <summary>{region}</summary>
          {(["houses", "flats"] as const).map((g) => {
            const r = (byGroup as Partial<Record<Group, Board>>)[g]
            return r ? (
              <div key={g}>
                <DistrictBoard
                  title={`${word(g)}: best in ${region}`}
                  rows={r.best.slice(0, REGION_ROWS)}
                  caption={boardCaption(r, g, "best", region, REGION_ROWS)}
                  side="best"
                  shared={r.joint_first}
                  edge={r.first_lo}
                  compact
                />
                <DistrictBoard
                  title={`${word(g)}: worst in ${region}`}
                  rows={r.worst.slice(0, REGION_ROWS)}
                  caption={boardCaption(r, g, "worst", region, REGION_ROWS)}
                  side="worst"
                  shared={r.joint_last}
                  edge={r.last_hi}
                  compact
                />
              </div>
            ) : null
          })}
        </details>
      ))}

      <h2>Most streets can’t be told apart from their district</h2>
      <p>
        We also built a price line for every street with at least 10 repeat sales of the same kind of home:{" "}
        {int(s.street_series_total)} lines. For {movers("houses")} of the {int(brk.houses.eligible)} house streets
        measured since 1995 ({moves("houses")}), the 80% range of the gap with their own district includes
        zero: the data can’t tell the street apart from the district around it. That means no clear evidence of
        a difference, not an identical path: a street’s line leans on its district unless its own sales say
        otherwise. The same holds for{" "}
        {movers("flats")} of {int(brk.flats.eligible)} flat streets ({moves("flats")}). Streets close together rarely differ clearly either: of{" "}
        {int(sep.pairs_within_400m)} pairs of house streets within 400 m of each other, {int(sep.separated_pairs)}{" "}
        ({pct(sep.separated_share, 2)}) have ranges that don’t overlap.
      </p>
      <p>
        Only {int(brk.houses.above)} house streets clearly beat their district and {int(brk.houses.below)} clearly
        trail it. Flat streets break away more often, and mostly downward.
      </p>
      <BreakawayBoard g="houses" side="best" />
      <BreakawayBoard g="houses" side="worst" />
      <details className="st-region">
        <summary>Flats: {int(brk.flats.above)} streets ahead of their district, {int(brk.flats.below)} behind</summary>
        <BreakawayBoard g="flats" side="best" />
        <BreakawayBoard g="flats" side="worst" />
      </details>

      <h2>How the numbers are made</h2>
      <p>
        When the same home sells twice, the change in its price measures the market around it with the home
        held roughly fixed (improvements aside). This is the repeat-sales method, in Case and Shiller’s weighted form, used on{" "}
        {int(s.pairs_used)} pairs of sales from HM Land Registry. Each postcode district’s index is fitted as a
        deviation from its local authority’s, which is fitted as a deviation from England and Wales; each
        deviation is pulled toward its parent where data is thin. A
        district’s 80% range comes from refitting the whole chain {s.district_board.bootstrap_reps} times on
        pairs drawn at random, with replacement, from the real ones. To be ranked a district needs{" "}
        {s.district_board.min_pairs.pairs} repeat sales of that kind of home, {s.district_board.min_pairs.early} of
        them first sold before 2002 and {s.district_board.min_pairs.late} resold since 2016.
      </p>
      <p>
        Two checks on the ends of the board, and one on the index itself. Dropping sales at under 0.3 times the local median price (a very
        low first price can inflate the later rise) keeps{" "}
        {rob.houses.without_low_price_pairs.top10_kept} of the top 10 and{" "}
        {rob.houses.without_low_price_pairs.bottom10_kept} of the bottom 10 house districts. Dropping every pair
        with any new home sold in its postcode between the two sales (a sign of rebuilding) keeps{" "}
        {rob.houses.strict_redevelopment_rule.top10_kept} and {rob.houses.strict_redevelopment_rule.bottom10_kept}.
        And where one postcode district holds most of a local authority’s sales, so the official UK House Price
        Index for that authority is close to a district index, the two agree on houses since 1995 to a median{" "}
        {spotMedian.toFixed(2)} points a year across {spot.length} such authorities.
      </p>
      <p>
        A street’s line starts from its district’s index and moves away only as far as its own sales justify.
        Sales whose first price was under 0.3 times the local median are left out of street lines, and a
        street whose resales scatter more than its district’s gets a wider band. The bands were widened until,
        on sales held back from the fit, they held the street’s estimate{" "}
        {pct(cal.houses.coverage_robust_calibrated, 0)} of the time for houses and{" "}
        {pct(cal.flats.coverage_robust_calibrated, 0)} for flats, against 80% intended. A street whose early and
        late sales are in different postcodes (old homes cleared, new ones built) keeps a flagged line but is
        left off the boards. These street figures were checked by refitting the streets of a random sample of
        districts, not the whole country.
      </p>
      <p>
        Pairs whose first sale was a new build are left out: new homes sell at a premium, which can
        understate growth. Keeping them, and the pairs that span a rebuild in their postcode, would put all houses at{" "}
        {pct(nb.houses.with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct / 100, 1)} since 1995
        instead of {pct(nb.houses.excluded_growth_1995_to_last_pct / 100, 1)}. Our local-authority indices track
        the official UK House Price Index with a correlation of {recon.all_2005_2025.pearson_r.toFixed(2)} across{" "}
        {recon.all_2005_2025.las} local authorities (2005 to 2025). Refitting on sales before 2025 and predicting
        the {int(s.checks.holdout.test_pairs_on_indexed_streets)} resales of 2025 and 2026 on streets with a line,
        the street index was off by a median {hold.mdae_street.toFixed(1)}%, the district index by{" "}
        {hold.mdae_district.toFixed(1)}% and the England and Wales index by {hold.mdae_ew.toFixed(1)}%: the
        street adds little beyond its district.
      </p>
      <p>
        Returns are price changes only, before rent, costs or improvements, nominal unless the page says after
        inflation (CPI, not CPIH, which contains housing costs). Sales after {monthLong(s.cutoff_month)} are
        left out because they are not yet fully registered.
      </p>
    </>
  )
}
