import type { Metadata } from "next"

import { BackRow } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { LineChart, type IndexTick, type LineSeries } from "@/kit/charts/line"
import { streetFixture, titleCase, type DistrictFile, type StreetGroup, type StreetType } from "@/kit/demo/street-ticker"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import type { CardSpec } from "@/kit/project/types"
import { POSTCODE_RULES } from "@/kit/templates/lookup/partition"
import {
  readRemotePartition,
  REMOTE_TEXT,
  remoteLookup,
  remoteResult,
} from "@/kit/templates/lookup/remote"
import { RemoteLookupTemplate } from "@/kit/templates/lookup/remote-template"
import { MethodsButton, MethodsDialog } from "@/kit/story/methods-dialog"
import type { Source } from "@/kit/story/sources-drawer"

import "../../../kit-docs.css"
import "./remote-docs.css"

/*
 * The Lookup template in remote mode, on a real-data test fixture: three
 * postcode districts in the street-ticker file shape, read from
 * kit/demo/street-ticker/ with the template's local file:// mode (set
 * KIT_LOOKUP_DEMO_DATA_URL to point it at another folder or a host). The
 * result component, card and metadata below are what a project supplies.
 */

export const SITE = "https://keymetrics.world"
const INLINE_DEMO = "/kit/templates/lookup"
export const REMOTE_BASE = `${INLINE_DEMO}/remote`
/** Prerendered at build; every other street renders on first request. */
export const PRERENDER = ["e8-mare-street"]

type Street = DistrictFile["streets"][number]
export type StreetResult = { file: DistrictFile; street: Street }

const GROUPS: StreetGroup[] = ["flats", "houses"]
const groupName = { flats: "Flats", houses: "Houses" }
const num = (v: number) => Math.round(v).toLocaleString("en-GB")
const times = (t: StreetType) => `${(1 + t.total_return).toFixed(1)}×`
const pctYear = (v: number) => `${(v * 100).toFixed(1)}%`
const streetName = (s: Street) => titleCase(s.street)
/** A series' growth over a span, as "3.2×". */
function growth(values: (number | null)[] | null, periods: string[], span: [string, string]) {
  const a = values?.[periods.indexOf(span[0])]
  const b = values?.[periods.indexOf(span[1])]
  return a && b ? `${(b / a).toFixed(1)}×` : "(no data)"
}

/** The street's main group: the one with more repeat sales. */
const mainGroup = (s: Street): StreetGroup =>
  GROUPS.filter((g) => s.types[g]).sort((a, b) => s.types[b]!.pairs - s.types[a]!.pairs)[0]

/** "in line with E8" / "0.4 points a year ahead of E8". */
function versus(excess: number, place: string) {
  const pts = Math.abs(excess * 100)
  if (pts < 0.05) return `in line with ${place}`
  return `${pts.toFixed(1)} points a year ${excess > 0 ? "ahead of" : "behind"} ${place}`
}

export const streetRemote = remoteLookup<DistrictFile, StreetResult>({
  env: "KIT_LOOKUP_DEMO_DATA_URL",
  localDir: streetFixture.localDir,
  file: streetFixture.file,
  rules: POSTCODE_RULES,
  entries(raw) {
    const codes = new Map<string, string[]>()
    for (const [pc, keys] of Object.entries(raw.postcodes))
      for (const k of keys) codes.set(k, [...(codes.get(k) ?? []), pc])
    return raw.streets.map((s) => ({
      key: s.key,
      name: `${streetName(s)}, ${raw.district}`,
      aliases: codes.get(s.key) ?? [],
    }))
  },
  result(raw, key) {
    const street = raw.streets.find((s) => s.key === key)
    return street ? { file: raw, street } : undefined
  },
  name: (r) => `${streetName(r.street)}, ${r.file.district}`,
  render: (r) => <StreetResultView result={r} />,
  card: (r) => streetCard(r),
  meta(r) {
    const g = mainGroup(r.street)
    const t = r.street.types[g]!
    return {
      title: `${streetName(r.street)}, ${r.file.district}: ${g} up ${times(t)} since ${t.span[0]} (kit fixture)`,
      description: `${groupName[g]} on ${streetName(r.street)} rose ${times(t)} from ${t.span[0]} to ${t.span[1]}, ${pctYear(t.annualised)} a year, ${versus(t.excess_vs_district, r.file.district)}. Repeat sales, HM Land Registry. A kit test fixture, not street-ticker's index.`,
    }
  },
  prerender: () => PRERENDER,
  text: {
    ...REMOTE_TEXT,
    noPartition: "This fixture holds E8, LS6 and CF10 only: no streets in {part}.",
    noMatch: "Nothing matched that. Type a postcode in E8, LS6 or CF10, e.g. E8 1BP.",
  },
})

/** The fixture's district files, through the same reader as the routes. */
export async function fixtureFiles() {
  const files = await Promise.all(streetFixture.districts.map((d) => readRemotePartition(streetRemote, d)))
  return files.filter(Boolean) as DistrictFile[]
}

/** One street by key (a malformed key, an unknown district or street → undefined). */
export async function streetResult(key: string) {
  return (await remoteResult(streetRemote, key)) as StreetResult | undefined
}

export function streetCard(r: StreetResult): CardSpec {
  const g = mainGroup(r.street)
  const t = r.street.types[g]!
  return {
    before: `${groupName[g]} on ${streetName(r.street)}, ${r.file.district}, sell for`,
    big: times(t),
    after: `their ${t.span[0]} price, ${versus(t.excess_vs_district, r.file.district)} (kit fixture)`,
    source: `HM Land Registry · ${t.span[0]}–${t.span[1]}`,
    alt: `Social card: ${g} on ${streetName(r.street)}, ${r.file.district}, rose ${times(t)} from ${t.span[0]} to ${t.span[1]}, ${versus(t.excess_vs_district, r.file.district)}. Kit test fixture.`,
  }
}

/** Every fifth year labelled; 2000, 2010 and 2020 hidden under 480px. */
function yearTicks(periods: string[]): IndexTick[] {
  return periods
    .map((p, index) => ({ index, label: p, short: `’${p.slice(2)}`, minor: Number(p) % 10 === 0 }))
    .filter((t) => Number(t.label) % 5 === 0)
}

/** The project's result: one index chart per property group, with its band and comparisons. */
export function StreetResultView({ result: { file, street } }: { result: StreetResult }) {
  const name = streetName(street)
  return (
    <article className="rd-result" aria-label={`Result for ${name}, ${file.district}`}>
      <p className="k-lt-card-name">
        {name}, {file.district} · {titleCase(street.town)} · {file.la.name}
      </p>
      {GROUPS.filter((g) => street.types[g]).map((g) => {
        const t = street.types[g]!
        const series: LineSeries[] = [
          { name: `${file.la.name} (${groupName[g].toLowerCase()})`, label: file.la.name, values: file.la_index[g] ?? [] },
          { name: `${file.district} (${groupName[g].toLowerCase()})`, label: file.district, values: file.district_index[g] ?? [] },
          { name: "England and Wales", label: "E&W", values: file.national_index[g], dashed: true },
          { name, label: "Street", values: t.index },
        ].filter((s) => s.values.length)
        const title = `${groupName[g]} on ${name} rose ${times(t)} since ${t.span[0]}, ${versus(t.excess_vs_district, file.district)}`
        return (
          <section key={g} className="rd-group">
            <p className="rd-stats">
              <b className="k-num">{times(t)}</b> since {t.span[0]}{" "}
              <span className="rd-muted">
                ({pctYear(t.annualised)} a year, {t.pairs.toLocaleString("en-GB")} repeat sales)
              </span>
              {t.excess_vs_la != null ? (
                <span className="rd-delta">
                  <DeltaBadge
                    value={t.excess_vs_la * 100}
                    suffix=" pts"
                    decimals={1}
                    period={`a year vs ${file.la.name}`}
                    better="up"
                  />
                </span>
              ) : null}
            </p>
            <ChartFrame
              title={title}
              subtitle={`Repeat-sales price index, ${groupName[g].toLowerCase()}, ${file.base} = 100, ${t.span[0]}–${t.span[1]}. Shaded: the street's 80% range`}
              note="Kit test fixture, not street-ticker's index: plain annual repeat-sales indices and a simple shrunk street line (kit/demo/scripts/build_street_ticker_fixture.py)."
              source={`${streetFixture.source}. ${streetFixture.licence}.`}
              alt={`Line chart: ${title}. Over the same years ${file.la.name} rose ${growth(file.la_index[g], file.periods, t.span)} and England and Wales ${growth(file.national_index[g], file.periods, t.span)}.`}
            >
              <LineChart
                series={series}
                highlight={name}
                band={{ series: name, lo: t.lo, hi: t.hi, label: "80% range" }}
                x={file.periods}
                xTicks={yearTicks(file.periods)}
                format={num}
                endWidth={96}
                caption={`${groupName[g]}: index values by year, ${file.base} = 100`}
              />
            </ChartFrame>
          </section>
        )
      })}
    </article>
  )
}

/** Every fixture street, as plain links: the JS-off way in, and the docs' list. */
export function FixtureStreets({ files }: { files: DistrictFile[] }) {
  return (
    <section className="rd-list" aria-labelledby="rd-list-h">
      <h2 id="rd-list-h">Streets in the fixture</h2>
      <ul>
        {files.map((f) => (
          <li key={f.district}>
            <b>{f.district}</b> ({f.la.name}):{" "}
            {f.streets.map((s, i) => (
              <span key={s.key}>
                {i ? ", " : ""}
                <a href={`${REMOTE_BASE}/${s.key}`}>{streetName(s)}</a>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function streetMetadata(r: StreetResult | undefined, key?: string): Metadata {
  if (!r || !key) return {}
  const { title, description } = streetRemote.meta(r)
  const url = `${REMOTE_BASE}/${key}`
  const card = { url: `${url}/card`, width: 1200, height: 630, alt: streetCard(r).alt }
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [card] },
    twitter: { card: "summary_large_image", title, description, images: [card] },
    robots: { index: false },
  }
}

const remoteSources: Source[] = [
  {
    name: "HM Land Registry, Price Paid Data (complete file)",
    url: streetFixture.url,
    period: streetFixture.period,
    retrieved: streetFixture.retrieved,
    licence: streetFixture.licence,
    note: "Category A sales of houses and flats; repeat sales of the same address. Address data: Royal Mail and Ordnance Survey rights.",
  },
  {
    name: "ONS, ONS Postcode Directory (November 2026)",
    url: "https://www.arcgis.com/home/item.html?id=c30935856807445cb57da840abf54b29",
    period: "November 2026",
    retrieved: streetFixture.retrieved,
    licence: "Open Government Licence v3.0; contains OS data and Royal Mail data",
    note: "Street centroids and each district's local authority code.",
  },
]

const remoteMethods =
  "A kit test fixture, not street-ticker's index. District, borough and England and Wales lines are Bailey–Muth–Nourse annual repeat-sales indices (log price ratios of consecutive sales of the same address, same type and tenure, held at least six months, regressed on year dummies; 1995 = 100). A street's line is its district's index times a ridge-regression deviation fitted to the street's own repeat sales with a fixed prior, and the shaded band is that deviation's 80% interval. Four streets per district only."

export function RemoteLookupDemo({ result, files }: { result?: StreetResult; files: DistrictFile[] }) {
  const streets = files.reduce((n, f) => n + f.streets.length, 0)
  // The one-thing shell, as LookupProjectPage builds it for /trends projects
  // (kit/project/story-shell.tsx): the landing page leads with the headline
  // and description (the question an h2); a result page with the question.
  const head = (
    <>
      <BackRow status="Kit demo" />
      {result ? (
        <p className="k-kicker k-lt-kicker">Housing</p>
      ) : (
        <header className="k-os-head">
          <p className="k-kicker">Housing</p>
          <h1 className="k-headline">
            Kit fixture: how {streets} streets in {files.map((f) => f.district).join(", ").replace(/, ([^,]*)$/, " and $1")} have done since 1995
          </h1>
          <p className="k-os-desc">
            This is the remote lookup running on a small slice of real HM Land
            Registry sales. It is not street-ticker&rsquo;s index: the street lines come
            from a simple model, explained under Methodology.
          </p>
        </header>
      )}
    </>
  )
  const end = (
    <>
      <div className="k-os-foot">
        <MethodsButton />
        <p className="k-os-credit">Source: HM Land Registry · {streetFixture.period}</p>
      </div>
      <MethodsDialog
        method={remoteMethods}
        caveats={
          <ul>
            <li>A test fixture: only a few streets per district, chosen to exercise the template.</li>
          </ul>
        }
        sources={remoteSources}
        build={{
          tools: [{ name: "Next.js", url: "https://nextjs.org" }, { name: "DuckDB" }, { name: "Claude Code" }],
          code: { href: "https://github.com/Jam516/keymetrics/tree/master/kit/templates/lookup", label: "View the template code" },
        }}
      />
      <RemoteNotes />
    </>
  )
  return (
    <RemoteLookupTemplate
      topic="Housing"
      base={REMOTE_BASE}
      findAction={`${REMOTE_BASE}/find`}
      question="How has your street done since 1995?"
      questionTag={result ? "h1" : "h2"}
      placeholder="Your postcode"
      hint="Type a postcode in E8, LS6 or CF10 (this fixture's districts), e.g. E8 1BP, then pick a street."
      noun="street"
      data={`${REMOTE_BASE}/data/{part}`}
      rules={streetRemote.rules}
      text={{ ...REMOTE_TEXT, ...streetRemote.text }}
      initial={result ? { key: result.street.key, name: streetRemote.name(result) } : undefined}
      result={result ? streetRemote.render(result) : undefined}
      context={<FixtureStreets files={files} />}
      sources={remoteSources}
      methods={remoteMethods}
      head={head}
      end={end}
    />
  )
}

function RemoteNotes() {
  return (
    <aside className="d-section" aria-labelledby="lt-remote-notes">
      <h2 id="lt-remote-notes" className="d-h2">
        Template notes: remote data
      </h2>
      <p className="d-note">
        This page is the Lookup app template in remote mode. Other demos:{" "}
        <a href={INLINE_DEMO}>inline data</a>, <a href={`${INLINE_DEMO}/partitioned`}>partitioned data</a>.
      </p>
      <div className="d-propnote">
        <p className="d-label">
          <b>LookupData.remote</b> = remoteLookup&lt;Raw, Result&gt;({"{ … }"}) (kit/templates/lookup/remote.ts)
        </p>
        <code className="d-props">
          {`env: "STREET_TICKER_DATA_URL", localDir?: "path/in/repo", file?: "v1/districts/{part}.json",
rules: { query: string[] (regex sources), key?: "^([a-z0-9]+)-", name?: "^[a-z0-9]{1,8}$" },
entries(raw, part) → { key, name, aliases? }[], result(raw, key) → Result | undefined,
name(result), render(result) → ReactNode (server), card(result) → CardSpec, meta(result) → { title, description },
prerender?() → keys built ahead, text?: { noPartition, partition, noMatch }
LookupData: { remote, context?: ReactNode }   (instead of rows / partitioned)`}
        </code>
        <p className="d-note">
          Rows live in one file per partition at <code>&lt;base URL&gt;/&lt;file&gt;</code>; the base
          comes from the env var the project names (<code>https://…</code>, gzip bytes with{" "}
          <code>Content-Encoding: gzip</code> are fine), or <code>file:///…</code>, or{" "}
          <code>localDir</code> when the variable is unset (dev, fixtures, pages built before upload).
          The browser never calls the data host: it reads{" "}
          <code>/trends/&lt;slug&gt;/data/&lt;partition&gt;</code>, a same-origin route handler that sends
          the partition&rsquo;s match entries and is cached on the CDN (ISR, one day). Partition names
          must pass <code>isPartitionName</code> (default <code>^[a-z0-9]{"{1,8}"}$</code>); anything
          else, or a missing file, is a 404.
        </p>
        <p className="d-note">
          <code>/trends/&lt;slug&gt;/&lt;key&gt;</code> and its <code>/card</code> render on demand and are
          cached (<code>dynamicParams</code> + <code>revalidate</code>); only{" "}
          <code>prerender()</code> keys are built ahead. The key&rsquo;s partition comes from{" "}
          <code>rules.key</code> (<code>e8-mare-street</code> → <code>e8</code>); an unknown key is a
          404. The query&rsquo;s partition comes from <code>rules.query</code> (
          <code>POSTCODE_RULES</code>: <code>E8 1BP</code>, <code>e81bp</code>, <code>E8</code> →{" "}
          <code>e8</code>). A query with no partition (a street name) is matched against the last
          partition loaded. Picking a suggestion opens the result page. With JS off,{" "}
          <code>/find?q=</code> reads the query&rsquo;s partition on the server and answers 303.
        </p>
        <p className="d-note">
          The chart is <b>LineChart</b> with <code>band: {"{ series, lo, hi, label }"}</code> (an
          interval in the accent tint behind the lines) and <code>dashed</code> on a series (here
          England and Wales), next to the grey district and borough lines.
        </p>
      </div>
    </aside>
  )
}
