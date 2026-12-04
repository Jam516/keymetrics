/*
 * Day 2: the v2 district file shape (build.py, analysis/common.py VERSION)
 * and everything derived from one street for its page, card and metadata.
 * Pure: imported by lookup.ts, result.tsx and story.tsx (server only).
 *
 * Every figure here is computed the way build.py computes the leaderboard
 * (common span), so a street's page and its leaderboard row agree:
 *   periods are calendar years; a period's time is its mid-year, except the
 *   last (January to the cut-off month), whose time is its own midpoint;
 *   total = index(latest) / index(first year) - 1;
 *   annualised = (1 + total) ^ (1 / years) - 1;
 *   80% interval of the annualised figure from the band at the latest year;
 *   excess = street annualised - district (or borough) annualised, same years;
 *   real = deflated by calendar-year mean CPI D7BT (cpi.json `annual`).
 */
import cpiJson from "./data/public/cpi.json"
import leaderboard from "./data/public/leaderboard.json"
import summary from "./data/public/summary.json"

export type Group = "houses" | "flats"
export const GROUPS: Group[] = ["houses", "flats"]
type Series = (number | null)[]

/** One street-type as stored (v2): delta-coded from `start`; see the file's `encoding`. */
type RawType = {
  pairs: number
  start: number
  index: number[]
  band: number[]
  total_return: number
  annualised: number
  excess_vs_district: number
  excess_vs_la: number
  span: [string, string]
}

export type RawStreet = {
  key: string
  street: string
  town: string
  locality?: string
  lat: number | null
  lon: number | null
  types: Partial<Record<Group, RawType>>
}

/** `v2/districts/<district>.json` (gzip). */
export type DistrictFile = {
  district: string
  la: { code: string; name: string }
  base: string
  encoding: string
  periods: string[]
  district_index: Record<Group, number[] | null>
  la_index: Record<Group, number[] | null>
  national_index: Record<Group, number[]>
  postcodes: Record<string, string[]>
  streets: RawStreet[]
}

export type StreetResult = { file: DistrictFile; street: RawStreet }

/** Index data release: the last period is January to this month. */
export const CUTOFF = summary.cutoff_month // "2026-04"
const CUT_MONTH = Number(CUTOFF.slice(5))
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]
/** "2026-04" → "April 2026". */
export const monthLong = (ym: string) => `${MONTHS_LONG[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`
/** "1997-03" → "Mar 1997". */
export const monthShort = (ym: string) => `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`

/** Calendar-year mean CPI, aligned to the file's periods (1995 … latest). */
export const CPI: number[] = cpiJson.annual

/** Time of period i in years (mid-year; the last, partial year at its own midpoint). */
export function periodTime(i: number, n: number) {
  return i === n - 1 && CUT_MONTH < 12 ? 1995 + i + CUT_MONTH / 24 : 1995 + i + 0.5
}

const cumsum = (a: number[]) => {
  let s = 0
  return a.map((v) => (s += v))
}

/** "MARE STREET" → "Mare Street". */
export const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s'(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/ (In|On|Upon|The|And|Of|By|Under|Le) /g, (w) => w.toLowerCase())

const ABBR: Record<string, string> = {
  STREET: "ST", ROAD: "RD", AVENUE: "AVE", LANE: "LN", CLOSE: "CL", DRIVE: "DR",
  GARDENS: "GDNS", PLACE: "PL", TERRACE: "TER", CRESCENT: "CRES", SQUARE: "SQ",
  COURT: "CT", GROVE: "GR", PARK: "PK", HILL: "HL", WALK: "WK", WAY: "WY",
}
/** Ticker symbol: "M11-BOSWORTH ST". */
export const tickerSymbol = (district: string, street: string) =>
  `${district}-${street
    .split(" ")
    .map((w) => ABBR[w] ?? w)
    .join(" ")}`

/** One property group of one street, decoded and summarised. */
export type StreetSeries = {
  group: Group
  pairs: number
  /** Index on the file's base (1995 = 100), aligned to periods; null before the street's first year. */
  index: Series
  lo: Series
  hi: Series
  /** Index of the first period with data (the street's first sale year). */
  start: number
  /** The street's own repeat sales: first sale and last resale, "YYYY-MM". */
  sales: [string, string]
}

export function decode(file: DistrictFile, street: RawStreet, group: Group): StreetSeries | undefined {
  const t = street.types[group]
  if (!t) return undefined
  const n = file.periods.length
  const values = cumsum(t.index)
  const band = cumsum(t.band)
  const index: Series = Array(n).fill(null)
  const lo: Series = Array(n).fill(null)
  const hi: Series = Array(n).fill(null)
  values.forEach((v, i) => {
    const p = t.start + i
    if (p >= n) return
    index[p] = v
    lo[p] = v * Math.exp(-band[i] / 1000)
    hi[p] = v * Math.exp(band[i] / 1000)
  })
  return { group, pairs: t.pairs, index, lo, hi, start: t.start, sales: t.span }
}

/** Returns over one span, nominal or real. Fractions (0.106 = 10.6%). */
export type Returns = {
  from: string
  to: string
  total: number
  annualised: number
  lo: number
  hi: number
  district?: number
  la?: number
  national: number
  excessDistrict?: number
  excessLa?: number
}

/** A street with a first sale before this year is measured from 1995 (the leaderboard's rule). */
const FROM_1995_BEFORE = "2002"

type BoardEntry = (typeof leaderboard.national.houses.best)[number]
/** Every leaderboard row by "key group" (national, regional and neighbour lists). */
const BOARD = new Map<string, BoardEntry>()
{
  const add = (e: BoardEntry) => BOARD.set(`${e.key} ${e.type}`, e)
  for (const g of Object.values(leaderboard.national)) [...g.best, ...g.worst].forEach(add)
  for (const r of Object.values(leaderboard.regions))
    for (const g of Object.values(r)) [...g.best, ...g.worst].forEach(add)
  for (const g of Object.values(leaderboard.neighbours)) for (const p of g.top) [p.higher, p.lower].forEach(add)
}

/** Every street key on the leaderboard (prerendered at build). */
export const boardKeys = () => [...new Set([...BOARD.values()].map((e) => e.key))]

/** A comparison series' annualised change over [a, b]. */
function annOf(s: number[] | null | undefined, a: number, b: number, years: number) {
  const x = s?.[a]
  const y = s?.[b]
  return x && y ? Math.pow(y / x, 1 / years) - 1 : undefined
}

/**
 * The street's returns to the latest year, with its 80% interval and the
 * same span for its district, borough and E&W. The span starts in 1995 (the
 * index base, 100 for every series) when the street has a sale before 2002,
 * as on the leaderboard; otherwise in the year of its first sale, since
 * before then its line would only be its district's.
 * `real`: every series deflated by the same CPI, so ratios scale by
 * cpi[a] / cpi[b] and annualised figures by g = (cpi[a] / cpi[b]) ^ (1 / years).
 */
export function returns(file: DistrictFile, s: StreetSeries, key: string, real = false): Returns {
  const n = file.periods.length
  const a = s.start < file.periods.indexOf(FROM_1995_BEFORE) ? 0 : s.start
  const b = n - 1
  const years = periodTime(b, n) - periodTime(a, n)
  const g = real ? Math.pow(CPI[a] / CPI[b], 1 / years) : 1
  const deflate = (v: number | undefined) => (v === undefined ? undefined : (1 + v) * g - 1)
  const national = annOf(file.national_index[s.group], a, b, years)!
  // A leaderboard street: build.py's unrounded figures (the file's index is
  // in whole points, which moves a small total by up to half a point).
  const lb = a === 0 ? BOARD.get(`${key} ${s.group}`) : undefined
  let total: number, ann: number, lo: number, hi: number
  let district: number | undefined, la: number | undefined
  if (lb) {
    ;({ total_return: total, annualised: ann, lo, hi } = lb)
    district = ann - lb.excess_vs_district
    la = ann - lb.excess_vs_la
  } else {
    const ratio = (s.index[b] as number) / (a === s.start ? (s.index[a] as number) : 100)
    const halfLog = Math.log((s.hi[b] as number) / (s.index[b] as number))
    total = ratio - 1
    ann = Math.pow(ratio, 1 / years) - 1
    lo = Math.exp((Math.log(ratio) - halfLog) / years) - 1
    hi = Math.exp((Math.log(ratio) + halfLog) / years) - 1
    district = annOf(file.district_index[s.group], a, b, years)
    la = annOf(file.la_index[s.group], a, b, years)
  }
  return {
    from: file.periods[a],
    to: file.periods[b],
    total: (1 + total) * (real ? CPI[a] / CPI[b] : 1) - 1,
    annualised: deflate(ann)!,
    lo: deflate(lo)!,
    hi: deflate(hi)!,
    district: deflate(district),
    la: deflate(la),
    national: deflate(national)!,
    excessDistrict: district === undefined ? undefined : (ann - district) * g,
    excessLa: la === undefined ? undefined : (ann - la) * g,
  }
}

/** A series deflated by CPI to the base year's prices (1995 = 100 in real terms). */
export function deflateSeries(values: Series | null | undefined): Series {
  return (values ?? []).map((v, i) => (v == null ? null : (v * CPI[0]) / CPI[i]))
}

/** Every group the street has, the one with more repeat sales first. */
export function streetSeries(r: StreetResult): StreetSeries[] {
  return GROUPS.map((g) => decode(r.file, r.street, g))
    .filter((s): s is StreetSeries => !!s)
    .sort((x, y) => y.pairs - x.pairs)
}

export const streetName = (r: StreetResult) => titleCase(r.street.street)
export const groupWord = (g: Group) => (g === "houses" ? "Houses" : "Flats")

/** 21.1 → "2,110%"; 0.0246 → "2.5%". */
export function pct(v: number, decimals?: number) {
  const x = v * 100
  const d = decimals ?? (Math.abs(x) >= 100 ? 0 : 1)
  return `${x.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })}%`
}
/** Annualised, always one decimal: "10.6%". */
export const pctYear = (v: number) => pct(v, 1)
/** Percentage points a year: 0.0377 → "3.8". */
export const pts = (v: number) => Math.abs(v * 100).toFixed(1)
export const int = (v: number) => Math.round(v).toLocaleString("en-GB")

/** "3.8 points a year ahead of Manchester" / "in line with M11". */
export function versus(excess: number | undefined, place: string) {
  if (excess === undefined) return undefined
  if (Math.abs(excess * 100) < 0.05) return `in line with ${place}`
  return `${pts(excess)} points a year ${excess > 0 ? "ahead of" : "behind"} ${place}`
}
