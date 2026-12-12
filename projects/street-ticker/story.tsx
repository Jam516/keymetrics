import type { StoryProps } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import leaderboard from "./data/public/leaderboard.json"
import summary from "./data/public/summary.json"
import { boardDecimals, districtKey, int, monthLong, pctYear, range, type Group } from "./street"

import "./street-ticker.css"

/*
 * street-ticker: Street Ticker, a one-thing page (kit/project/story-shell.tsx). The
 * shell gives the headline (project.json title) and description (hook); the
 * lookup sits under them; this default export is what follows the lookup on
 * the landing page: the best and worst five postcodes (postcode districts) in England and Wales,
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

const BASE = "/trends/street-ticker"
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
        {word(g)}: the {rows.length} {side} of {int(b.eligible)} postcodes
      </caption>
      <thead>
        <tr>
          <th scope="col" className="st-n">
            #
          </th>
          <th scope="col">Postcode</th>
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
        The best and worst postcodes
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
export function methodology({ project }: StoryProps): MethodologyParts {
  const hh = s.district_board.headline
  const flats = s.checks.hpi_reconciliation.flats_2005_2025
  const movers = (g: Group) => int(brk[g].eligible - brk[g].above - brk[g].below)
  const code = project.code ?? `https://github.com/Jam516/keymetrics/tree/master/projects/${project.dir}`
  return {
    method: (
      <>
        <p>
          When the same home sells twice, the change in its price shows how prices moved around it. I took every
          such pair in HM Land Registry’s Price Paid data for England and Wales, January {D.span[0]} to{" "}
          {monthLong(s.cutoff_month)}: {int(s.pairs_used)} pairs, houses and flats kept apart, new builds’ first
          sales left out. By postcode I mean the first half of a full postcode, the postcode district (E5 in
          E5 8AB). From these pairs each postcode gets a price line (a repeat-sales index, Case and
          Shiller’s method), pulled toward its local authority’s where it has few sales.
        </p>
        <p>
          A postcode is ranked once it has at least {int(s.district_board.min_pairs.pairs)} repeat sales of that kind of home, with
          at least {s.district_board.min_pairs.early} first sold before 2002 and {s.district_board.min_pairs.late} resold since 2016: {int(hh.houses.eligible)} postcodes for houses, {int(hh.flats.eligible)} for flats. Its 80% range
          comes from refitting everything {s.district_board.bootstrap_reps} times on resampled pairs (a bootstrap).
          Postcodes whose range reaches the leader’s are joint first; joint last likewise.
        </p>
        <p>
          A street’s line starts from its postcode’s and moves only as far as its own sales justify: for{" "}
          {movers("houses")} of the {int(brk.houses.eligible)} house streets measured since {D.span[0]}, the data
          can’t tell the street apart from its postcode. The street model, its holdout tests and the robustness
          checks are in the code: <a href={code}>fetch.py, build.py and analysis/ on GitHub</a>.
        </p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          Before inflation, unless a page says “after inflation”: consumer prices rose{" "}
          {(1 + s.cpi_growth_pct / 100).toFixed(1)} times over the same years. Price changes only, not rent or
          costs, and past rises say nothing about future ones.
        </li>
        <li>
          Joint places are decided on unrounded ranges, so a range shown to three decimals is one that two would
          make look as if it touched the end place’s.
        </li>
        <li>
          England and Wales only. Sales after {monthLong(s.cutoff_month)} are left out: they are not yet fully
          registered.
        </li>
        <li>
          Flats are less certain: across {flats.las} local authorities my flat lines rose a median{" "}
          {flats.ours_median_growth_pct.toFixed(1)}% from 2005 to 2025, against{" "}
          {flats.hpi_median_growth_pct.toFixed(1)}% in the official UK House Price Index.
        </li>
      </ul>
    ),
  }
}
