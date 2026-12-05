import { LineChart, type IndexTick, type LineSeries } from "@/kit/charts/line"
import { ChartFrame } from "@/kit/components/story"
import { DeltaBadge } from "@/kit/numbers/delta-badge"

import project from "./project.json"
import { districtGroup, districtHeadline, streetHeadline } from "./share"
import {
  decode,
  deflateSeries,
  districtKey,
  districtRank,
  districtReturns,
  fixApos,
  groupNoun,
  groupWord,
  GROUPS,
  int,
  monthLong,
  monthShort,
  pct,
  pctYear,
  periodTime,
  range,
  rankText,
  returns,
  sepDecimals,
  streetName,
  streetSeries,
  tickerSymbol,
  versus,
  CPI,
  type DistrictRank,
  CUTOFF,
  type DistrictFile,
  type DistrictResult,
  type Excess,
  type Group,
  type StreetResult,
  type StreetSeries,
} from "./street"

import "./street-ticker.css"

/*
 * Day 2: a street's result and a district's own page (server components,
 * LookupRemote.render). The nominal and real (CPI) views are both rendered;
 * two radio buttons and CSS :has() pick one, so the toggle costs no
 * JavaScript. Excess figures carry no colour (CREW.md #6): a faster rise is
 * good for a 1995 owner and bad for today's buyer.
 */

const BASE = "/20/street-ticker"
const SOURCE = "HM Land Registry Price Paid Data; ONS Postcode Directory"
const SOURCE_REAL = `${SOURCE}; ONS CPI (D7BT)`

/** Every fifth year labelled; 2000, 2010 and 2020 hidden under 480px. */
function yearTicks(periods: string[]): IndexTick[] {
  return periods
    .map((p, index) => ({ index, label: p, short: `’${p.slice(2)}`, minor: Number(p) % 10 === 0 }))
    .filter((t) => Number(t.label) % 5 === 0)
}

const short = (name: string, fallback: string) => (name.length <= 12 ? name : fallback)

function Toggle() {
  return (
    <fieldset className="st-mode">
      <legend className="k-sr">Show prices</legend>
      <label>
        <input type="radio" name="st-mode" value="nominal" defaultChecked /> Nominal
      </label>
      <label>
        <input type="radio" name="st-mode" value="real" className="st-mode-real" /> After inflation (CPI)
      </label>
    </fieldset>
  )
}

/** "+1.9 pts a year (80% range 0.6 to 3.2)" or "No clear gap (80% range −0.4 to 0.6)". */
function ExcessValue({ x, base }: { x: Excess; base?: string }) {
  // For a street whose line starts after 1995 the gap is against the area over the street's own
  // span (build.py: excess = street annualised − area annualised over periods[start]..end), so that
  // rate is printed with it.
  const b = base ? <span className="st-muted st-small">{base}</span> : null
  const r = (
    <span className="st-muted st-small">
      80% range {x.lo < 0 ? "−" : ""}
      {Math.abs(x.lo * 100).toFixed(1)} to {x.hi < 0 ? "−" : ""}
      {Math.abs(x.hi * 100).toFixed(1)} pts
    </span>
  )
  return x.clear ? (
    <>
      <DeltaBadge value={x.value * 100} suffix=" pts" period="a year" />
      {r}
      {b}
    </>
  ) : (
    <>
      No clear gap {r}
      {b}
    </>
  )
}

function Ticker({ r, s, real }: { r: StreetResult; s: StreetSeries; real: boolean }) {
  const ret = returns(r.file, s, real)
  const last = s.index[s.index.length - 1] as number
  // A line that starts after 1995 (s.start > 0) is rebased to its own first year, so the ticker
  // never reads as the street's rise since 1995: Woodmill Road "Index 196 (2007 = 100)", not 1,004.
  const a = s.start
  const first = s.index[a] as number
  const n = CPI.length - 1
  const value = a > 0 ? (100 * last * (real ? CPI[a] / CPI[n] : 1)) / first : real ? (last * CPI[0]) / CPI[n] : last
  return (
    <p className="st-ticker" aria-label={`${streetName(r)}, ${r.file.district}, ${s.group}`}>
      <span className="st-ticker-sym">{tickerSymbol(r.file.district, r.street.street)}</span>
      <span className="st-ticker-val">
        <span className="st-ticker-lab">Index </span>
        <span className="k-num">{int(value)}</span>
        <span className="st-ticker-lab"> ({a > 0 ? r.file.periods[a] : r.file.base} = 100{real ? ", real" : ""})</span>
      </span>
      <DeltaBadge value={ret.total * 100} decimals={Math.abs(ret.total) >= 1 ? 0 : 1} period={`since ${ret.from}${real ? ", real" : ""}`} />
    </p>
  )
}

function Group({ r, s, real, first }: { r: StreetResult; s: StreetSeries; real: boolean; first: boolean }) {
  const { file } = r
  const name = streetName(r)
  const d = file.district
  const la = r.street.la?.name ?? file.la.name
  const ret = returns(file, s, real)
  const word = groupWord(s.group)
  const lower = word.toLowerCase()
  // A line that starts after 1995 (s.start > 0): every series is cut to the street's first year and
  // rebased to it = 100, so the end labels match the ticker ("Index 196 (2007 = 100)"); the street's
  // band uses the street's own base. Lines from 1995 keep the file's 1995 = 100.
  const a = s.start
  const rb = a > 0
  const baseYear = rb ? file.periods[a] : file.base
  const raw = (v: (number | null)[] | null | undefined) => (real ? deflateSeries(v) : (v ?? []))
  const def = (v: (number | null)[] | null | undefined, base = raw(v)[a]) =>
    rb ? raw(v).slice(a).map((x) => (x == null || !base ? null : (100 * x) / base)) : raw(v)
  const streetBase = raw(s.index)[a]
  const xs = rb ? file.periods.slice(a) : file.periods
  const series: LineSeries[] = [
    { name: `England and Wales (${lower})`, label: "E&W", values: def(file.national_index[s.group]), dashed: true },
    { name: `${file.la.name} (${lower})`, label: short(file.la.name, "Borough"), values: def(file.la_index[s.group]) },
    { name: `${d} (${lower})`, label: d, values: def(file.district_index[s.group]) },
    { name, label: "Street", values: def(s.index) },
  ].filter((x) => x.values.some((v) => v != null))
  const vs = versus(ret.vsDistrict, d)
  const title = `${word} on ${name} ${ret.total >= 0 ? "rose" : "fell"} ${pct(Math.abs(ret.total))}${real ? " after inflation" : ""} since ${ret.from}${vs ? `, ${vs}` : ""}`
  const lastSale = s.sales[1]
  const lastIdx = xs.indexOf(lastSale.slice(0, 4))
  const followed = lastIdx >= 0 && lastIdx < xs.length - 2
  const rank = districtRank(d, s.group)
  const values = def(s.index)
  const firstOwn = Number(s.sales[0].slice(0, 4))
  const end = file.periods[file.periods.length - 1]
  const late = ret.from !== file.periods[0]
  const over = (place: string, v: number | undefined) =>
    late && v !== undefined ? `${place} over ${ret.from}–${end}: ${pctYear(v)} a year` : undefined
  return (
    <section
      className="st-group"
      data-k-row={`${name}, ${word.toLowerCase()}${real ? ", after inflation" : ""}`}
      aria-label={`${word} on ${name}${real ? ", real terms" : ""}`}
    >
      <h3 className="st-group-h">
        {word} <span className="st-muted">· {int(s.pairs)} repeat sales</span>
      </h3>
      <dl className="st-stats">
        <div>
          <dt>Since {ret.from}{real ? ", after inflation" : ""}</dt>
          <dd className="k-num">
            {ret.total >= 0 ? "+" : "−"}
            {pct(Math.abs(ret.total))}
          </dd>
        </div>
        <div>
          <dt>A year</dt>
          <dd className="k-num">
            {pctYear(ret.annualised)} <span className="st-muted st-small">80% range {range(ret.lo, ret.hi)}</span>
          </dd>
        </div>
        {ret.vsDistrict ? (
          <div>
            <dt>Against {d}</dt>
            <dd>
              <ExcessValue x={ret.vsDistrict} base={over(d, ret.district)} />
            </dd>
          </div>
        ) : null}
        {ret.vsLa ? (
          <div>
            <dt>Against {la}</dt>
            <dd>
              <ExcessValue x={ret.vsLa} base={over(la, ret.la)} />
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="st-note">
        {rank ? (
          <>
            <a href={`${BASE}/${districtKey(d)}`}>{d}</a>, {lower}: {rankText(rank, s.group)}.{" "}
          </>
        ) : null}
        England and Wales {lower}: {pctYear(ret.national)} a year over the same years
        {real ? ", after inflation" : ""}. Built from {int(s.pairs)} repeat sales on this street, from{" "}
        {monthShort(s.sales[0])} to {monthShort(lastSale)}
        {s.start === 0 && firstOwn > 1995 ? `; before ${firstOwn} the line is ${d}’s` : ""}. Index to{" "}
        {monthLong(CUTOFF)}.
      </p>
      {s.rebuilt ? (
        <p className="st-note">
          This street’s early and late sales are in different postcodes, as when old homes are cleared and
          new ones built, so its line joins two sets of homes. It is left out of the boards.
        </p>
      ) : null}
      <ChartFrame
        day={first ? project.day : undefined}
        title={title}
        subtitle={`Repeat-sales price index, ${lower}, ${baseYear} = 100${real ? ` in ${baseYear} prices (CPI)` : ""}, ${ret.from} to ${monthLong(CUTOFF)}, from ${int(s.pairs)} repeat sales. ${rb ? `Every line starts at 100 in ${baseYear}, the street’s first year. ` : ""}Shaded: the street’s 80% range`}
        source={real ? SOURCE_REAL : SOURCE}
        alt={`Line chart, ${baseYear} = 100: ${title}. Street index ${int(values[values.length - 1] ?? NaN)}. ${d} ${pctYear(ret.district ?? NaN)} a year, ${file.la.name} ${pctYear(ret.la ?? NaN)}, England and Wales ${pctYear(ret.national)}, against the street’s ${pctYear(ret.annualised)}${real ? ", all after inflation" : ""}.`}
      >
        <LineChart
          series={series}
          highlight={name}
          compare={`${d} (${lower})`}
          band={{ series: name, lo: def(s.lo, streetBase), hi: def(s.hi, streetBase), label: "80% range" }}
          x={xs}
          xTicks={yearTicks(xs)}
          format={int}
          endWidth={96}
          annotation={
            followed && values[lastIdx] != null
              ? {
                  series: name,
                  index: lastIdx,
                  label: `Last resale ${monthShort(lastSale)}; after it the line follows ${d}`,
                  dx: -24,
                  dy: -36,
                }
              : undefined
          }
          caption={`${word}: index values by year, ${baseYear} = 100${real ? ` in ${baseYear} prices` : ""}`}
        />
      </ChartFrame>
    </section>
  )
}

/** A property group the street has no line for (CREW.md #19). */
function Missing({ r, g, real }: { r: StreetResult; g: Group; real: boolean }) {
  const dr = districtReturns(r.file, g, real)
  return (
    <p className="st-note">
      Not enough repeat sales of {groupNoun(g)}s on {streetName(r)} for a line (it needs 10).
      {dr
        ? ` ${groupWord(g)} in ${r.file.district} rose ${pctYear(dr.annualised)} a year since ${r.file.periods[0]}${real ? " after inflation" : ""}.`
        : ""}
    </p>
  )
}

function StreetView({ r, real }: { r: StreetResult; real: boolean }) {
  const all = streetSeries(r)
  const missing = GROUPS.filter((g) => !all.some((s) => s.group === g))
  return (
    <div className={real ? "st-view st-real" : "st-view st-nominal"}>
      <Ticker r={r} s={all[0]} real={real} />
      {all.map((s, i) => (
        <Group key={s.group} r={r} s={s} real={real} first={i === 0} />
      ))}
      {missing.map((g) => (
        <Missing key={g} r={r} g={g} real={real} />
      ))}
    </div>
  )
}

export function StreetResultView({ result: r }: { result: StreetResult }) {
  const h = streetHeadline(r)
  return (
    <article className="st-result" data-k-data="" aria-label={`Result for ${streetName(r)}, ${r.file.district}`}>
      <p className="st-place">
        {streetName(r)}, <a href={`${BASE}/${districtKey(r.file.district)}`}>{r.file.district}</a> ·{" "}
        {fixApos(r.street.place)}
      </p>
      <h2 className="st-lead">{h.sentence}</h2>
      <Toggle />
      <StreetView r={r} real={false} />
      <StreetView r={r} real />
      <p className="st-foot st-muted">
        Price changes only: no rent, costs or improvements. Past rises say nothing about future ones. Pts =
        percentage points a year.
      </p>
    </article>
  )
}

/* ---------------------------------------------------------------- district page (CREW.md #11) */

/**
 * A district's 80% range on its result page: one decimal, more where a bound that is not joint would
 * print the same as the end's bound it is compared with (sepDecimals), and the same decimals at both ends.
 */
function rankRange(rank: DistrictRank, gf: number) {
  const f = (v: number) => (1 + v) * gf - 1
  const lo = f(rank.lo)
  const hi = f(rank.hi)
  const top = rank.rank <= rank.of / 2
  const d =
    top && rank.joint !== 1
      ? sepDecimals(hi, f(rank.firstLo))
      : !top && rank.joint !== -1
        ? sepDecimals(lo, f(rank.lastHi))
        : undefined
  return range(lo, hi, d !== undefined && d > 1 ? d : undefined)
}

function DistrictGroup({ file, g, real, first }: { file: DistrictFile; g: Group; real: boolean; first: boolean }) {
  const d = file.district
  const dr = districtReturns(file, g, real)!
  const n = file.periods.length
  const years = periodTime(n - 1, n) - periodTime(0, n)
  const gf = real ? Math.pow(CPI[0] / CPI[n - 1], 1 / years) : 1
  const rank = districtRank(d, g)
  const word = groupWord(g)
  const lower = word.toLowerCase()
  const def = (v: (number | null)[] | null | undefined) => (real ? deflateSeries(v) : (v ?? []))
  const name = `${d} (${lower})`
  const la = `${file.la.name} (${lower})`
  const title = `${word} in ${d} ${dr.total >= 0 ? "rose" : "fell"} ${pct(Math.abs(dr.total))}${real ? " after inflation" : ""} since ${file.periods[0]}`
  return (
    <section
      className="st-group"
      data-k-row={`${d}, ${word.toLowerCase()}${real ? ", after inflation" : ""}`}
      aria-label={`${word} in ${d}${real ? ", real terms" : ""}`}
    >
      <h3 className="st-group-h">
        {word} <span className="st-muted">· {int(file.district_pairs[g])} repeat sales</span>
      </h3>
      <dl className="st-stats">
        <div>
          <dt>Since {file.periods[0]}{real ? ", after inflation" : ""}</dt>
          <dd className="k-num">
            {dr.total >= 0 ? "+" : "−"}
            {pct(Math.abs(dr.total))}
          </dd>
        </div>
        <div>
          <dt>A year</dt>
          <dd className="k-num">
            {pctYear(dr.annualised)}{" "}
            {rank ? (
              <span className="st-muted st-small">
                80% range {rankRange(rank, gf)}
              </span>
            ) : null}
          </dd>
        </div>
      </dl>
      <p className="st-note">
        {rank
          ? `${rankText(rank, g)}.`
          : `Not ranked: the board needs 300 repeat sales of ${lower}, 30 of them first sold before 2002 and 30 resold since 2016.`}
      </p>
      <ChartFrame
        day={first ? project.day : undefined}
        title={title}
        subtitle={`Repeat-sales price index, ${lower}, ${file.base} = 100${real ? " in 1995 prices (CPI)" : ""}, ${file.periods[0]} to ${monthLong(CUTOFF)}`}
        source={real ? SOURCE_REAL : SOURCE}
        alt={`Line chart: ${title}, against ${file.la.name} and England and Wales.`}
      >
        <LineChart
          series={[
            { name: `England and Wales (${lower})`, label: "E&W", values: def(file.national_index[g]), dashed: true },
            { name: la, label: short(file.la.name, "Borough"), values: def(file.la_index[g]) },
            { name, label: d, values: def(file.district_index[g]) },
          ]}
          highlight={name}
          compare={la}
          x={file.periods}
          xTicks={yearTicks(file.periods)}
          format={int}
          endWidth={96}
          caption={`${word} in ${d}: index values by year, ${file.base} = 100${real ? " in 1995 prices" : ""}`}
        />
      </ChartFrame>
    </section>
  )
}

function StreetTable({ file }: { file: DistrictFile }) {
  const end = file.periods[file.periods.length - 1]
  const rows = [...file.streets].sort((a, b) => (a.street + (a.disambig ?? "")).localeCompare(b.street + (b.disambig ?? "")))
  if (!rows.length) return <p className="st-note">No street in {file.district} has 10 repeat sales of the same kind of home.</p>
  return (
    <table className="st-table">
      <caption>
        The {int(rows.length)} streets in {file.district} with a price line, A to Z: yearly change since 1995 (or since
        the street’s first repeat sale, if after 2001), and against {file.district} over the same years
      </caption>
      <thead>
        <tr>
          <th scope="col">Street</th>
          <th scope="col" className="st-n">
            A year
          </th>
          <th scope="col" className="st-n">
            Against {file.district}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.flatMap((st) =>
          GROUPS.map((g) => {
            const s = decode(file, st, g)
            if (!s) return null
            const ret = returns(file, s)
            const x = ret.vsDistrict
            return (
              <tr key={`${st.key}-${g}`}>
                <td>
                  <a href={`${BASE}/${st.key}`}>{streetName({ street: st })}</a>
                  <span className="st-sub">
                    {lower(g)} · {int(s.pairs)} sales
                    {ret.from !== file.periods[0] && ret.district !== undefined
                      ? ` · from ${ret.from} · ${file.district} over ${ret.from}–${end}: ${pctYear(ret.district)}`
                      : ret.from !== file.periods[0]
                        ? ` · from ${ret.from}`
                        : ""}
                  </span>
                </td>
                <td className="st-n">{pctYear(ret.annualised)}</td>
                <td className="st-n">
                  {!x ? "–" : x.clear ? `${x.value > 0 ? "+" : "−"}${Math.abs(x.value * 100).toFixed(1)} pts` : "no clear gap"}
                </td>
              </tr>
            )
          })
        )}
      </tbody>
    </table>
  )
}
const lower = (g: Group) => (g === "houses" ? "houses" : "flats")

export function DistrictResultView({ result: r }: { result: DistrictResult }) {
  const { file } = r
  const h = districtHeadline(r)
  const lead = districtGroup(r)
  const groups = [lead, ...GROUPS.filter((g) => g !== lead)].filter((g) => file.district_index[g])
  const n = { clear: 0, all: 0 }
  for (const st of file.streets)
    for (const g of GROUPS) {
      const s = decode(file, st, g)
      if (!s) continue
      n.all++
      if (returns(file, s).vsDistrict?.clear) n.clear++
    }
  return (
    <article className="st-result" data-k-data="" aria-label={`Postcode district ${file.district}`}>
      <p className="st-place">
        Postcode district {file.district} · {file.la.name}
      </p>
      <h2 className="st-lead">{h.sentence}</h2>
      {groups.length ? <Toggle /> : null}
      {[false, true].map((real) => (
        <div key={String(real)} className={real ? "st-view st-real" : "st-view st-nominal"}>
          {groups.map((g, i) => (
            <DistrictGroup key={g} file={file} g={g} real={real} first={i === 0} />
          ))}
        </div>
      ))}
      <h3 className="st-group-h st-streets-h">Streets in {file.district}</h3>
      {n.all ? (
        <p className="st-note">
          {n.clear === 0
            ? `None of the ${int(n.all)} street lines here clearly breaks away from ${file.district}: each one’s 80% range of its gap with the district includes zero.`
            : `${int(n.clear)} of the ${int(n.all)} street lines here clearly break away from ${file.district} (the 80% range of the gap excludes zero); the rest can’t be told apart from it.`}
        </p>
      ) : null}
      <StreetTable file={file} />
      <p className="st-foot st-muted">
        Price changes only: no rent, costs or improvements. Past rises say nothing about future ones.
      </p>
    </article>
  )
}
