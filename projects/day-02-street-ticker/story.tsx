import { LineChart, type IndexTick } from "@/kit/charts/line"
import { ChartFrame } from "@/kit/components/story"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import type { StoryProps } from "@/kit/project/story"

import cpi from "./data/public/cpi.json"
import leaderboard from "./data/public/leaderboard.json"
import national from "./data/public/national.json"
import summary from "./data/public/summary.json"
import { int, monthLong, pct, pctYear, pts, tickerSymbol, titleCase } from "./street"

import "./street-ticker.css"

/*
 * Day 2: Street Ticker, the story under the lookup (template "lookup",
 * remote mode). Every number comes from data/public/ (build.py) and is a
 * claim in project.json. On a street's page the street's chart carries the
 * Day mark, so the E&W chart here leaves it off (resultKey).
 */

type Entry = (typeof leaderboard.national.houses.best)[number]
const BASE = "/20/street-ticker"
const s = summary
const hold = s.checks.holdout.street_subset
const recon = s.checks.hpi_reconciliation
const nb = s.checks.newbuild_first_sales
const catB = s.checks.category_b_2013
const best = s.best_street
const gap = s.neighbour_gap
/** An 80% range, short: "9.8–11.5%", or "−0.8% to 1.0%" when it crosses zero. */
const range = (lo: number, hi: number) =>
  lo < 0 ? `${pctYear(lo).replace("-", "−")} to ${pctYear(hi)}` : `${(lo * 100).toFixed(1)}–${pctYear(hi)}`
const word = (g: string) => (g === "houses" ? "Houses" : "Flats")

function StreetCell({ e }: { e: Entry }) {
  const place = titleCase(e.place)
  return (
    <>
      <a href={`${BASE}/${e.key}`}>{titleCase(e.street)}</a>
      <span className="st-sub">
        {e.district} · {place === e.la ? place : `${place}, ${e.la}`}
      </span>
    </>
  )
}

function Board({ title, rows, caption }: { title: string; rows: Entry[]; caption: string }) {
  return (
    <div className="st-board">
      <h3>{title}</h3>
      <table className="st-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="st-n">
              #
            </th>
            <th scope="col">Street</th>
            <th scope="col" className="st-n">
              A year
            </th>
            <th scope="col" className="st-n st-wide">
              Since {leaderboard.span[0]}
            </th>
            <th scope="col" className="st-n">
              Sales
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => (
            <tr key={e.key}>
              <td className="st-n">{i + 1}</td>
              <td>
                <StreetCell e={e} />
              </td>
              <td className="st-n">
                {pctYear(e.annualised)}
                <span className="st-sub">{range(e.lo, e.hi)}</span>
              </td>
              <td className="st-n st-wide">{pct(e.total_return)}</td>
              <td className="st-n">{e.pairs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type RegionBoard = { eligible: number; best: Entry[]; worst: Entry[] }

function yearTicks(periods: string[]): IndexTick[] {
  return periods
    .map((p, index) => ({ index, label: p, short: `’${p.slice(2)}`, minor: Number(p) % 10 === 0 }))
    .filter((t) => Number(t.label) % 5 === 0)
}

export default function Story({ project, resultKey }: StoryProps) {
  const span = `${leaderboard.span[0]} to ${monthLong(s.cutoff_month)}`
  const cpiIndex = cpi.annual.map((v) => (v / cpi.annual[0]) * 100)
  const ewTitle = `Home prices in England and Wales rose ${pct(s.ew_all_growth_pct / 100, 1)} since 1995; consumer prices rose ${pct(s.cpi_growth_pct / 100, 1)}`
  return (
    <>
      {resultKey ? null : (
        <ul className="st-tape" aria-label="Best and worst streets since 1995">
          <li className="st-tape-head" aria-hidden="true">
            Since 1995
          </li>
          {[s.best_house_street, s.best_flat_street, s.worst_house_street, s.worst_flat_street].map((e) => (
            <li key={e.key}>
              <a href={`${BASE}/${e.key}`}>{tickerSymbol(e.district, e.street)}</a>{" "}
              <span className="st-tape-type">{e.type}</span>{" "}
              <DeltaBadge value={e.total_return * 100} decimals={e.total_return >= 1 ? 0 : 1} context="since 1995" />
            </li>
          ))}
        </ul>
      )}
      <h2>The market every street is measured against</h2>
      <ChartFrame
        day={resultKey ? undefined : project.day}
        title={ewTitle}
        subtitle={`Repeat-sales price index, all homes, England and Wales, and CPI (D7BT), 1995 = 100, ${span}. Shaded: the index's 80% range`}
        source="HM Land Registry Price Paid Data; ONS CPI (D7BT)"
        alt={`Line chart: ${ewTitle}. Houses rose ${pct(s.ew_houses_growth_pct / 100, 1)} and flats ${pct(s.ew_flats_growth_pct / 100, 1)}.`}
      >
        <LineChart
          series={[
            { name: "Consumer prices (CPI)", label: "CPI", values: cpiIndex, dashed: true },
            { name: "England and Wales homes", label: "Homes", values: national.all.index },
          ]}
          highlight="England and Wales homes"
          band={{ series: "England and Wales homes", lo: national.all.lo, hi: national.all.hi, label: "80% range" }}
          x={national.periods}
          xTicks={yearTicks(national.periods)}
          format={int}
          endWidth={72}
          caption="England and Wales home price index and CPI by year, 1995 = 100"
        />
      </ChartFrame>

      <h2>The leaderboard</h2>
      <p>
        Every street with at least 10 repeat sales of the same kind of home, a sale before 2002 and a resale
        in 2016 or later: {int(s.leaderboard_eligible.houses)} house streets and{" "}
        {int(s.leaderboard_eligible.flats)} flat streets. Ranked on the shrunk yearly change from{" "}
        {span}, so a street needs its whole 80% range to be high, not one lucky sale. Under each yearly
        figure, its 80% range. Each street links to its chart.
      </p>
      {(["houses", "flats"] as const).map((g) => (
        <div key={g}>
          <Board
            title={`${word(g)}: best in England and Wales`}
            rows={leaderboard.national[g].best}
            caption={`The 10 ${g === "houses" ? "house" : "flat"} streets with the highest yearly change, ${span}`}
          />
          <Board
            title={`${word(g)}: worst in England and Wales`}
            rows={leaderboard.national[g].worst}
            caption={`The 10 ${g === "houses" ? "house" : "flat"} streets with the lowest yearly change, ${span}`}
          />
        </div>
      ))}

      <h2>By region</h2>
      {Object.entries(leaderboard.regions).map(([region, byGroup]) => (
        <details key={region} className="st-region">
          <summary>{region}</summary>
          {(["houses", "flats"] as const).map((g) => {
            const r = (byGroup as Partial<Record<"houses" | "flats", RegionBoard>>)[g]
            return r ? (
              <div key={g}>
                <Board
                  title={`${word(g)}: best in ${region}`}
                  rows={r.best}
                  caption={`Of ${int(r.eligible)} ${g === "houses" ? "house" : "flat"} streets in ${region}`}
                />
                <Board
                  title={`${word(g)}: worst in ${region}`}
                  rows={r.worst}
                  caption={`Of ${int(r.eligible)} ${g === "houses" ? "house" : "flat"} streets in ${region}`}
                />
              </div>
            ) : null
          })}
        </details>
      ))}

      <h2>Closest neighbours, biggest gap</h2>
      <p>
        {titleCase(gap.higher.street)} and {titleCase(gap.lower.street)} in {gap.higher.district} (
        {gap.higher.la}) are {gap.metres} m apart. Since 1995 the first rose {pctYear(gap.higher.annualised)} a
        year and the second {pctYear(gap.lower.annualised)}: a gap of {pts(gap.gap)} points a year, and their
        80% ranges do not overlap. Pairs of streets whose centres are within 400 m:
      </p>
      {(["houses", "flats"] as const).map((g) => (
        <div className="st-board" key={g}>
          <h3>{word(g)}</h3>
          <table className="st-table">
            <caption>
              The 5 pairs of {g === "houses" ? "house" : "flat"} streets within 400 m with the biggest gap in yearly
              change, {span}
            </caption>
            <thead>
              <tr>
                <th scope="col">Higher</th>
                <th scope="col">Lower</th>
                <th scope="col" className="st-n">
                  Apart
                </th>
                <th scope="col" className="st-n">
                  Gap a year
                </th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.neighbours[g].top.slice(0, 5).map((p) => (
                <tr key={p.higher.key + p.lower.key}>
                  <td>
                    <StreetCell e={p.higher} />
                    <span className="st-sub">{pctYear(p.higher.annualised)} a year</span>
                  </td>
                  <td>
                    <StreetCell e={p.lower} />
                    <span className="st-sub">{pctYear(p.lower.annualised)} a year</span>
                  </td>
                  <td className="st-n">{p.metres} m</td>
                  <td className="st-n">{pts(p.gap)} pts</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <h2>How the numbers are made</h2>
      <p>
        A street is priced like a stock from its own resales. When the same home sells twice, the change in
        its price is a measure of what happened to the market around it, with the home itself held fixed.
        This is the repeat-sales method (Case and Shiller&rsquo;s weighted version) used on{" "}
        {int(s.pairs_used)} pairs of sales from HM Land Registry, for {int(s.street_series_total)} street
        indices.
      </p>
      <p>
        Most streets have few resales, and a street with 10 is a noisy stock. So each street&rsquo;s line
        starts from its postcode district&rsquo;s index and moves away from it only as far as its own sales
        justify: a street with a dozen pairs sits close to its district; one with hundreds follows its own
        data. The shaded band is the 80% range: the line is likely to be inside it. Comparing a street with
        its borough uses the same years for both.
      </p>
      <p>
        Pairs whose first sale was a new build are left out: new homes sell at a premium, so they would
        understate growth. Keeping them would have put houses at {pct(nb.houses.with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct / 100, 1)}{" "}
        since 1995 instead of {pct(nb.houses.excluded_growth_1995_to_last_pct / 100, 1)}. So are pairs that
        span a rebuild of their postcode, where the later home may not be the same building.
      </p>
      <p>
        The top street needs its own caveat. {titleCase(best.street)} in {best.district} rose{" "}
        {pct(best.total_return)} on {best.pairs} repeat sales, from terraced houses that sold for a few
        thousand pounds in the late 1990s. Its range ({pctYear(best.lo)} to {pctYear(best.hi)} a year) clears
        every other street, but a low starting price makes any later price look like a big return.
      </p>
      <p>
        Two checks. Our local-authority indices track the official UK House Price Index (a different method
        on the same sales) with a correlation of {recon.all_2005_2025.pearson_r.toFixed(2)} across{" "}
        {recon.all_2005_2025.las} local authorities for 2005 to 2025. And refitting on sales before 2025, then
        predicting the {int(s.checks.holdout.test_pairs_on_indexed_streets)} resales of 2025 and 2026 on
        indexed streets, the street index was off by a median {hold.mdae_street.toFixed(1)}%, the district
        index by {hold.mdae_district.toFixed(1)}% and the England and Wales index by{" "}
        {hold.mdae_ew.toFixed(1)}%. Streets carry real information, but not much more than their district:
        read a street&rsquo;s line with its band.
      </p>
      <p>
        Returns here are price changes only, before rent, costs or improvements, nominal unless the page
        says after inflation (CPI, not CPIH, which contains housing costs). Sales after{" "}
        {monthLong(s.cutoff_month)} are left out because they are not yet fully registered. Category B sales
        (repossessions, company sales) are excluded; adding them from October 2013 changes the rise since
        2013 by under 1 point (houses {catB.houses.a_only_growth_2013_to_last_pct.toFixed(1)}% without them,{" "}
        {catB.houses.a_plus_b_growth_2013_to_last_pct.toFixed(1)}% with them).
      </p>
    </>
  )
}
