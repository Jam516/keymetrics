import { LineChart, type IndexTick, type LineSeries } from "@/kit/charts/line"
import { ChartFrame } from "@/kit/components/story"
import { DeltaBadge } from "@/kit/numbers/delta-badge"

import leaderboard from "./data/public/leaderboard.json"
import project from "./project.json"
import {
  deflateSeries,
  groupWord,
  int,
  monthLong,
  monthShort,
  pct,
  pctYear,
  returns,
  streetName,
  streetSeries,
  tickerSymbol,
  titleCase,
  versus,
  CPI,
  CUTOFF,
  type Returns,
  type StreetResult,
  type StreetSeries,
} from "./street"

import "./street-ticker.css"

/*
 * Day 2: one street's result (server component, LookupRemote.render). The
 * nominal and real (CPI) views are both rendered; two radio buttons and CSS
 * :has() pick one, so the toggle costs no JavaScript.
 */

const SOURCE = "HM Land Registry Price Paid Data; ONS Postcode Directory"
const SOURCE_REAL = `${SOURCE}; ONS CPI (D7BT)`

type Entry = (typeof leaderboard.national.houses.best)[number]

/** "No. 1 of 265,109 house streets in England and Wales", from leaderboard.json. */
function ranks(key: string, group: "houses" | "flats"): string[] {
  const out: string[] = []
  const noun = group === "houses" ? "house streets" : "flat streets"
  const nat = leaderboard.national[group]
  const find = (list: Entry[]) => list.findIndex((e) => e.key === key) + 1
  const b = find(nat.best)
  const w = find(nat.worst)
  if (b) out.push(`No. ${b} of ${int(nat.eligible)} ${noun} in England and Wales`)
  if (w) out.push(`No. ${w} from the bottom of ${int(nat.eligible)} ${noun} in England and Wales`)
  for (const [region, byGroup] of Object.entries(leaderboard.regions)) {
    const r = (byGroup as Record<string, { eligible: number; best: Entry[]; worst: Entry[] } | undefined>)[group]
    if (!r) continue
    const rb = find(r.best)
    const rw = find(r.worst)
    if (rb) out.push(`No. ${rb} of ${int(r.eligible)} ${noun} in ${region}`)
    if (rw) out.push(`No. ${rw} from the bottom of ${int(r.eligible)} ${noun} in ${region}`)
  }
  return out
}

/** Every fifth year labelled; 2000, 2010 and 2020 hidden under 480px. */
function yearTicks(periods: string[]): IndexTick[] {
  return periods
    .map((p, index) => ({ index, label: p, short: `’${p.slice(2)}`, minor: Number(p) % 10 === 0 }))
    .filter((t) => Number(t.label) % 5 === 0)
}

const short = (name: string, fallback: string) => (name.length <= 12 ? name : fallback)

function Ticker({ r, s, ret, real }: { r: StreetResult; s: StreetSeries; ret: Returns; real: boolean }) {
  const la = r.file.la.name
  const last = s.index[s.index.length - 1] as number
  const value = real ? (last * CPI[0]) / CPI[CPI.length - 1] : last
  return (
    <p className="st-ticker" aria-label={`${streetName(r)}, ${r.file.district}, ${s.group}`}>
      <span className="st-ticker-sym">{tickerSymbol(r.file.district, r.street.street)}</span>
      <span className="st-ticker-val k-num">{int(value)}</span>
      <DeltaBadge value={ret.total * 100} decimals={Math.abs(ret.total) >= 1 ? 0 : 1} period={`since ${ret.from}${real ? ", real" : ""}`} />
      {ret.excessLa !== undefined ? (
        <DeltaBadge value={ret.excessLa * 100} suffix=" pts" period={`a year vs ${la}`} better="up" />
      ) : null}
    </p>
  )
}

function Group({ r, s, real, first }: { r: StreetResult; s: StreetSeries; real: boolean; first: boolean }) {
  const { file } = r
  const name = streetName(r)
  const la = file.la.name
  const ret = returns(file, s, r.street.key, real)
  const word = groupWord(s.group)
  const lower = word.toLowerCase()
  const d = (v: (number | null)[] | null | undefined) => (real ? deflateSeries(v) : (v ?? []))
  const series: LineSeries[] = [
    { name: `${la} (${lower})`, label: short(la, "Borough"), values: d(file.la_index[s.group]) },
    { name: `${file.district} (${lower})`, label: file.district, values: d(file.district_index[s.group]) },
    { name: `England and Wales (${lower})`, label: "E&W", values: d(file.national_index[s.group]), dashed: true },
    { name, label: "Street", values: d(s.index) },
  ].filter((x) => x.values.some((v) => v != null))
  const ahead = versus(ret.excessLa, la)
  const rose = ret.total >= 0 ? "rose" : "fell"
  const title = `${word} on ${name} ${rose} ${pct(Math.abs(ret.total))}${real ? " after inflation" : ""} since ${ret.from}${ahead ? `, ${ahead}` : ""}`
  const lastSale = s.sales[1]
  const followed = Number(lastSale.slice(0, 4)) < Number(ret.to) - 1
  const rk = ranks(r.street.key, s.group)
  return (
    <section className="st-group" aria-label={`${word} on ${name}${real ? ", real terms" : ""}`}>
      <h2 className="st-group-h">
        {word} <span className="st-muted">· {int(s.pairs)} repeat sales</span>
      </h2>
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
            {pctYear(ret.annualised)}{" "}
            <span className="st-muted st-small">
              (80% range {pctYear(ret.lo)} to {pctYear(ret.hi)})
            </span>
          </dd>
        </div>
        {ret.excessDistrict !== undefined ? (
          <div>
            <dt>vs {file.district}</dt>
            <dd>
              <DeltaBadge value={ret.excessDistrict * 100} suffix=" pts" period="a year" better="up" />
            </dd>
          </div>
        ) : null}
        {ret.excessLa !== undefined ? (
          <div>
            <dt>vs {la}</dt>
            <dd>
              <DeltaBadge value={ret.excessLa * 100} suffix=" pts" period="a year" better="up" />
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="st-note">
        England and Wales {lower}: {pctYear(ret.national)} a year over the same years
        {real ? ", after inflation" : ""}. Built from {int(s.pairs)} repeat sales on this street, from{" "}
        {monthShort(s.sales[0])} to {monthShort(lastSale)}
        {followed
          ? `; after its last resale the line follows ${file.district}, so the range widens`
          : ""}
        . Index to {monthLong(CUTOFF)}.
      </p>
      {rk.length ? (
        <p className="st-rank">
          On the leaderboard: {rk.join("; ")}.
        </p>
      ) : null}
      <ChartFrame
        day={first ? project.day : undefined}
        title={title}
        subtitle={`Repeat-sales price index, ${lower}, ${file.base} = 100${real ? " in 1995 prices (CPI)" : ""}, ${ret.from} to ${monthLong(CUTOFF)}. Shaded: the street's 80% range`}
        source={real ? SOURCE_REAL : SOURCE}
        alt={`Line chart: ${title}. ${file.district} ${pctYear(ret.district ?? NaN)} a year, ${la} ${pctYear(ret.la ?? NaN)}, England and Wales ${pctYear(ret.national)}, against the street's ${pctYear(ret.annualised)}${real ? ", all after inflation" : ""}.`}
      >
        <LineChart
          series={series}
          highlight={name}
          band={{ series: name, lo: d(s.lo), hi: d(s.hi), label: "80% range" }}
          x={file.periods}
          xTicks={yearTicks(file.periods)}
          format={int}
          endWidth={96}
          caption={`${word}: index values by year, ${file.base} = 100${real ? " in 1995 prices" : ""}`}
        />
      </ChartFrame>
    </section>
  )
}

function View({ r, real }: { r: StreetResult; real: boolean }) {
  const all = streetSeries(r)
  const main = all[0]
  return (
    <div className={real ? "st-view st-real" : "st-view st-nominal"}>
      <Ticker r={r} s={main} ret={returns(r.file, main, r.street.key, real)} real={real} />
      {all.map((s, i) => (
        <Group key={s.group} r={r} s={s} real={real} first={i === 0} />
      ))}
    </div>
  )
}

export function StreetResultView({ result: r }: { result: StreetResult }) {
  const place = [...new Set([r.street.locality, r.street.town, r.file.la.name].filter(Boolean).map((x) => titleCase(x as string)))]
  return (
    <article className="st-result" aria-label={`Result for ${streetName(r)}, ${r.file.district}`}>
      <p className="st-place">
        {streetName(r)}, {r.file.district} · {place.join(" · ")}
      </p>
      <fieldset className="st-mode">
        <legend className="k-sr">Show prices</legend>
        <label>
          <input type="radio" name="st-mode" value="nominal" defaultChecked /> Nominal
        </label>
        <label>
          <input type="radio" name="st-mode" value="real" className="st-mode-real" /> After inflation (CPI)
        </label>
      </fieldset>
      <View r={r} real={false} />
      <View r={r} real />
      <p className="st-foot st-muted">
        Price changes only: no rent, costs or improvements. Pts = percentage points a year. Green: ahead of
        the area; red: behind it.
      </p>
    </article>
  )
}
