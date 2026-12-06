import type { StoryProps } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import leaderboard from "./data/public/leaderboard.json"
import summary from "./data/public/summary.json"
import { boardDecimals, districtKey, int, monthLong, pct, pctYear, range, type Group } from "./street"

import "./street-ticker.css"

/*
 * Day 2: Street Ticker, a one-thing page (kit/project/story-shell.tsx). The
 * shell gives the headline (project.json title) and description (hook); the
 * lookup sits under them; this default export is what follows the lookup on
 * the landing page: the best and worst five districts in England and Wales,
 * for houses and for flats. The method and caveats live in the Methodology
 * dialog (methodology() below). Every number comes from data/public/
 * (build.py) and is a claim in project.json.
 */

type DEntry = {
  district: string
  la: string
  annualised: number
  lo: number
  hi: number
  total_return: number
  rank: number
  joint_rank: number
}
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
const ROWS = 5
const s = summary
const D = leaderboard.districts
const brk = leaderboard.breakaway
/** The last period is the average of January to the cutoff month: "January–April 2026". */
const lastPeriod = `January–${monthLong(s.cutoff_month)}`
const times = (total: number) => `${(1 + total).toFixed(1)}×`
const word = (g: Group) => (g === "houses" ? "Houses" : "Flats")

/**
 * Joint first (or last): a district the data cannot separate from first (or last) place, marked
 * beside its name, so the # column stays a plain ordinal rank. The end district itself is marked
 * only when it shares the place.
 */
const isJoint = (e: DEntry, shared: number) => e.joint_rank === 1 && (e.rank !== 1 || shared > 1)

function DistrictTable({ g, side }: { g: Group; side: "best" | "worst" }) {
  const b = D.national[g] as Board
  const rows = b[side].slice(0, ROWS)
  const shared = side === "best" ? b.joint_first : b.joint_last
  const edge = side === "best" ? b.first_lo : b.last_hi
  const dec = boardDecimals(rows, side, edge)
  const joint = side === "best" ? "joint first" : "joint last"
  return (
    <table className="st-table" data-k-data="">
      <caption data-k-text="">
        {word(g)}: the {rows.length} {side} of {int(b.eligible)} districts
      </caption>
      <thead>
        <tr>
          <th scope="col" className="st-n">
            #
          </th>
          <th scope="col">District</th>
          <th scope="col" className="st-n">
            A year
          </th>
          <th scope="col" className="st-n">
            Since {D.span[0]}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((e, i) => (
          <tr key={e.district}>
            <td className="st-n">{e.rank}</td>
            <td>
              <a href={`${BASE}/${districtKey(e.district)}`}>{e.district}</a>
              <span className="st-sub">
                {e.la}
                {isJoint(e, shared) ? <span className="st-tie"> · {joint}</span> : null}
              </span>
            </td>
            <td className="st-n">
              {pctYear(e.annualised)}
              <span className="st-sub">{range(e.lo, e.hi, dec[i])}</span>
            </td>
            <td className="st-n">{times(e.total_return)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Story({ resultKey }: StoryProps) {
  if (resultKey) return null
  return (
    <section className="st-boards" aria-labelledby="st-boards-h">
      <h2 id="st-boards-h" className="st-boards-h">
        The best and worst districts
      </h2>
      <div className="st-boards-grid">
        {(["houses", "flats"] as const).flatMap((g) =>
          (["best", "worst"] as const).map((side) => <DistrictTable key={`${g}-${side}`} g={g} side={side} />)
        )}
      </div>
      <p className="st-note" data-k-text="">
        A year: how much prices rose on average each year from {D.span[0]} to {lastPeriod}, before inflation. Under
        it, its 80% range: the rise is likely to sit inside it. Joint first or joint last: its range overlaps the
        end place’s, so the data can’t separate them.
      </p>
    </section>
  )
}

/** The Methodology dialog (kit/story/methods-dialog.tsx). Every number from data/public. */
export function methodology(): MethodologyParts {
  const hh = s.district_board.headline
  const mp = s.district_board.min_pairs
  const rob = s.district_board.robustness.houses.without_low_price_pairs
  const recon = s.checks.hpi_reconciliation
  const flats = recon.flats_2005_2025
  const nb = s.checks.newbuild_first_sales.houses
  const hold = s.checks.holdout.street_subset
  const cal = s.street_model.band_calibration
  const movers = (g: Group) => int(brk[g].eligible - brk[g].above - brk[g].below)
  return {
    method: (
      <>
        <p>
          When the same home sells twice, the change in its price measures the market around it. I took every such
          pair in HM Land Registry’s Price Paid data for England and Wales, January {D.span[0]} to{" "}
          {monthLong(s.cutoff_month)}: {int(s.pairs_used)} pairs, houses and flats kept apart, leaving out pairs
          whose first sale was a new build (new homes sell at a premium) and pairs spanning a rebuild in their
          postcode. The price lines are weighted repeat-sales indices (Case and Shiller’s method).
        </p>
        <p>
          Each postcode district’s line is fitted as a deviation from its local authority’s, and that from England
          and Wales; where a district has few sales, its line is pulled toward its authority’s (empirical Bayes). A
          district is ranked if it has {int(mp.pairs)} repeat sales of that kind of home, {mp.early} of them first
          sold before 2002 and {mp.late} resold since 2016: {int(hh.houses.eligible)} districts for houses,{" "}
          {int(hh.flats.eligible)} for flats. The yearly rise runs from {D.span[0]} to {lastPeriod}.
        </p>
        <p>
          A district’s 80% range is the middle 80% of its results over {s.district_board.bootstrap_reps} refits of
          the whole chain on pairs drawn at random, with replacement, from the real ones (a bootstrap). Districts
          whose range reaches the leader’s are joint first; joint last likewise.
        </p>
        <p>
          A street (a street name within a district) gets a line once it has 10 repeat sales of one kind of home:{" "}
          {int(s.street_series_total)} lines. Its line starts from its district’s and moves away only as far as its
          own sales justify (a ridge-shrunk fit). For {movers("houses")} of the {int(brk.houses.eligible)} house
          streets measured since {D.span[0]}, the 80% range of the street’s gap with its district includes zero: the
          data can’t tell the street apart from its district. For flats, {movers("flats")} of{" "}
          {int(brk.flats.eligible)}.
        </p>
        <p>
          Checks: dropping first sales under 0.3 times the local median price keeps {rob.top10_kept} of the top 10
          and {rob.bottom10_kept} of the bottom 10 house districts; my local-authority lines track the official UK
          House Price Index with a correlation of {recon.all_2005_2025.pearson_r.toFixed(2)} across{" "}
          {recon.all_2005_2025.las} authorities (2005 to 2025).
        </p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          Prices are before inflation unless a page says “after inflation”: consumer prices (CPI) rose{" "}
          {(1 + s.cpi_growth_pct / 100).toFixed(1)} times over the same years. Price changes only: no rent, costs or improvements.
          Past rises say nothing about future ones.
        </li>
        <li>
          Joint places are decided on unrounded ranges. In the tables a range is shown to two decimals, or three
          where two would make it look as if it met the end place’s range when it doesn’t.
        </li>
        <li>
          England and Wales only: Scotland and Northern Ireland keep their own land registers. Sales after{" "}
          {monthLong(s.cutoff_month)} are left out because they are not yet fully registered.
        </li>
        <li>
          Leaving out new builds’ first sales and rebuild-spanning pairs matters: keeping them would put all houses
          at {pct(nb.with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct / 100, 1)} since {D.span[0]}{" "}
          instead of {pct(nb.excluded_growth_1995_to_last_pct / 100, 1)}.
        </li>
        <li>
          Flat figures are less certain: across {flats.las} local authorities my
          flat lines rose a median {flats.ours_median_growth_pct.toFixed(1)}% from 2005 to 2025, against{" "}
          {flats.hpi_median_growth_pct.toFixed(1)}% in the official UK House Price Index.
        </li>
        <li>
          A street’s line adds little to its district’s: predicting the resales of 2025 and 2026 from earlier
          sales, the street line was off by a median {hold.mdae_street.toFixed(1)}% and the district’s by{" "}
          {hold.mdae_district.toFixed(1)}%. Street ranges were widened until they held sales kept back from the
          fit {pct(cal.houses.coverage_robust_calibrated, 0)} of the time for houses and{" "}
          {pct(cal.flats.coverage_robust_calibrated, 0)} for flats. These street figures were checked by refitting
          a random sample of districts, not the whole country.
        </li>
      </ul>
    ),
  }
}
