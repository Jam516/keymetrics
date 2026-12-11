/*
 * street-ticker: the district file shape (build.py; the R2 prefix is
 * analysis/common.py VERSION, which build.py copies into summary.json) and
 * everything derived from one street, or one district, for its page, card
 * and metadata. Pure: imported by lookup.ts, result.tsx and story.tsx
 * (server only).
 *
 * A street's figures are build.py's, stored in its district file over the
 * street's page span (1995 to the last period when the street's own first
 * sale is before 2002, otherwise from that first-sale year):
 *   total, annualised, 80% interval, and the excess a year over its district
 *   and local authority with their 80% intervals.
 * Real terms deflate every series by calendar-year mean CPI D7BT (cpi.json
 * `annual`): ratios scale by cpi[a] / cpi[b], annualised figures by
 * g = (cpi[a] / cpi[b]) ^ (1 / years).
 * A district's rank and 80% interval come from district-ranks.json (build.py:
 * a pairs bootstrap of the whole E&W → LA → district chain).
 */
import cpiJson from "./data/public/cpi.json"
import ranksJson from "./data/public/district-ranks.json"
import leaderboard from "./data/public/leaderboard.json"
import summary from "./data/public/summary.json"

export type Group = "houses" | "flats"
export const GROUPS: Group[] = ["houses", "flats"]
type Series = (number | null)[]

/** The R2 prefix of the district files (analysis/common.py VERSION via build.py). */
export const VERSION: string = summary.version

/** One street-type as stored (v3): delta-coded from `start`; see the file's `encoding`. */
type RawType = {
  pairs: number
  start: number
  first: number
  index: number[]
  band: number[]
  total_return: number
  annualised: number
  lo: number
  hi: number
  excess_vs_district: number
  excess_vs_district_lo: number
  excess_vs_district_hi: number
  excess_vs_la: number
  excess_vs_la_lo: number
  excess_vs_la_hi: number
  span: [string, string]
  rebuilt?: 1
}

export type RawStreet = {
  key: string
  street: string
  town: string
  locality?: string
  /** Set when the name repeats in the district: the locality, town or first postcode that tells them apart. */
  disambig?: string
  /** "Locality, Local authority", or the local authority alone. */
  place: string
  /** The street's own LA when it differs from the district's main one. */
  la?: { code: string; name: string }
  lat: number | null
  lon: number | null
  types: Partial<Record<Group, RawType>>
}

/** `<VERSION>/districts/<district>.json` (gzip). */
export type DistrictFile = {
  district: string
  la: { code: string; name: string }
  base: string
  encoding: string
  periods: string[]
  district_index: Record<Group, number[] | null>
  district_pairs: Record<Group, number>
  la_index: Record<Group, number[] | null>
  national_index: Record<Group, number[]>
  postcodes: Record<string, string[]>
  streets: RawStreet[]
}

export type StreetResult = { kind: "street"; file: DistrictFile; street: RawStreet }
export type DistrictResult = { kind: "district"; file: DistrictFile }
export type TickerResult = StreetResult | DistrictResult

/** Key of a district's own page: "m11-district". */
export const districtKey = (district: string) => `${district.toLowerCase()}-district`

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

/** "MARE STREET" → "Mare Street"; "ST JAMES'S STREET" → "St James's Street". */
export const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/ (In|On|Upon|The|And|Of|By|Under|Le) /g, (w) => w.toLowerCase())
    .replace(/['’]/g, "’")

/** Labels build.py title-cased ("St John'S Wood") → "St John’s Wood". */
export const fixApos = (s: string) => s.replace(/['’]([A-Z])(?![a-z])/g, (_, c: string) => `’${c.toLowerCase()}`)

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

/** One property group of one street, decoded. */
export type StreetSeries = {
  group: Group
  pairs: number
  /** Index on the file's base (1995 = 100), aligned to periods; null before the stored start. */
  index: Series
  lo: Series
  hi: Series
  /** First stored period (0 = 1995). */
  start: number
  /** The street's own repeat sales: first sale and last resale, "YYYY-MM". */
  sales: [string, string]
  rebuilt: boolean
  raw: RawType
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
  return { group, pairs: t.pairs, index, lo, hi, start: t.start, sales: t.span, rebuilt: !!t.rebuilt, raw: t }
}

/** An excess a year with its 80% interval; `clear` when the interval excludes zero. */
export type Excess = { value: number; lo: number; hi: number; clear: boolean }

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
  vsDistrict?: Excess
  vsLa?: Excess
}

/** A comparison series' annualised change over [a, b]. */
function annOf(s: number[] | null | undefined, a: number, b: number, years: number) {
  const x = s?.[a]
  const y = s?.[b]
  return x && y ? Math.pow(y / x, 1 / years) - 1 : undefined
}

/** The street's returns over its page span (build.py's figures), nominal or after CPI. */
export function returns(file: DistrictFile, s: StreetSeries, real = false): Returns {
  const t = s.raw
  const n = file.periods.length
  const a = t.start
  const b = n - 1
  const years = periodTime(b, n) - periodTime(a, n)
  const g = real ? Math.pow(CPI[a] / CPI[b], 1 / years) : 1
  const deflate = (v: number | undefined) => (v === undefined ? undefined : (1 + v) * g - 1)
  const district = file.district_index[s.group] ? t.annualised - t.excess_vs_district : undefined
  const la = t.annualised - t.excess_vs_la
  const ex = (v: number, lo: number, hi: number): Excess => ({
    value: v * g,
    lo: lo * g,
    hi: hi * g,
    clear: lo > 0 || hi < 0,
  })
  return {
    from: file.periods[a],
    to: file.periods[b],
    total: (1 + t.total_return) * (real ? CPI[a] / CPI[b] : 1) - 1,
    annualised: deflate(t.annualised)!,
    lo: deflate(t.lo)!,
    hi: deflate(t.hi)!,
    district: deflate(district),
    la: deflate(la),
    national: deflate(annOf(file.national_index[s.group], a, b, years))!,
    vsDistrict:
      district === undefined
        ? undefined
        : ex(t.excess_vs_district, t.excess_vs_district_lo, t.excess_vs_district_hi),
    vsLa: ex(t.excess_vs_la, t.excess_vs_la_lo, t.excess_vs_la_hi),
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

/** "Glyn Road", or "High Street (Redbourn)" when the name repeats in its district. */
export const streetName = (r: Pick<StreetResult, "street">) =>
  `${titleCase(r.street.street)}${r.street.disambig ? ` (${fixApos(titleCase(r.street.disambig))})` : ""}`
export const groupWord = (g: Group) => (g === "houses" ? "Houses" : "Flats")
export const groupNoun = (g: Group) => (g === "houses" ? "house" : "flat")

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
/** 512345 → "£512,000"; rounded to the nearest thousand. */
export const pounds = (v: number) => `£${(Math.round(v / 1000) * 1000).toLocaleString("en-GB")}`
/**
 * A bound of an 80% range in points: one decimal, two when it is under 0.05 in size (so a range that
 * excludes zero never prints as reaching it), a real minus sign, and never "−0.0": 0.0003 → "0.03".
 */
export function bound(v: number, decimals?: number) {
  // rounded to 1e-9 first, so float noise (e.g. (1 + 0.0935) * 1 - 1) does not flip a printed digit
  const x = Math.round(v * 1e11) / 1e9
  const a = Math.abs(x)
  const d = decimals ?? (a < 0.05 ? 2 : 1)
  // toLocaleString, as pctYear: it rounds the decimal value (0.0355 → "3.6"), where toFixed sees 3.5499…
  const s = a.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })
  return Number(s.replace(/,/g, "")) === 0 ? s : `${x < 0 ? "−" : ""}${s}`
}
/** An 80% range, short: "9.2–9.8%", or "−0.8% to 1.0%" when it crosses zero. */
export const range = (lo: number, hi: number, decimals?: number) =>
  lo < 0
    ? `${bound(lo, decimals)}% to ${bound(hi, decimals)}%`
    : `${bound(lo, decimals)}–${bound(hi, decimals)}%`

/**
 * Joint first / last are decided on unrounded bounds. When a bound that is not joint would print the
 * same as the end's bound (E9's 9.3504% and E5's 9.3532% both print "9.35"), add decimals (up to 4)
 * until they print apart, so no range seems to meet the end's when it does not.
 */
export function sepDecimals(v: number, edge: number, base?: number) {
  let d = base ?? (Math.abs(v * 100) < 0.05 ? 2 : 1)
  while (d < 4 && v !== edge && bound(v, d) === bound(edge, d)) d++
  return d
}

/**
 * Decimals for each row's range on a district board: `base`, more for a row whose facing bound would
 * print as touching the end's bound (edge: the highest lower bound for "best", the lowest upper bound
 * for "worst"), and as many for the row that holds the edge, so the two can be compared.
 */
export function boardDecimals(
  rows: { lo: number; hi: number; joint_rank: number }[],
  side: "best" | "worst",
  edge: number,
  base = 2,
) {
  const facing = (r: { lo: number; hi: number }) => (side === "best" ? r.hi : r.lo)
  const own = (r: { lo: number; hi: number }) => (side === "best" ? r.lo : r.hi)
  const d = rows.map((r) => (r.joint_rank === 1 ? base : sepDecimals(facing(r), edge, base)))
  const most = Math.max(base, ...d)
  return rows.map((r, i) => (own(r) === edge ? Math.max(d[i], most) : d[i]))
}

/**
 * "no clear gap with E5" when the 80% interval of the excess includes zero (no clear evidence of a
 * difference, not an identical path);
 * otherwise "2.0 points a year ahead of E5" / "… behind E5".
 */
export function versus(x: Excess | undefined, place: string) {
  if (!x) return undefined
  if (!x.clear) return `no clear gap with ${place}`
  return `${pts(x.value)} points a year ${x.value > 0 ? "ahead of" : "behind"} ${place}`
}

/** One district's place on the national board: rank and 80% interval (district-ranks.json). */
export type DistrictRank = {
  annualised: number
  lo: number
  hi: number
  rank: number
  of: number
  /** 1 joint first, -1 joint last, 0 neither. */
  joint: number
  /** The highest lower bound and the lowest upper bound among ranked districts (joint first / last). */
  firstLo: number
  lastHi: number
}

export function districtRank(district: string, g: Group): DistrictRank | undefined {
  const row = (ranksJson[g] as Record<string, number[]>)[district]
  if (!row) return undefined
  const [ann, lo, hi, rank, joint] = row
  const ends = ranksJson.ends[g]
  return {
    annualised: ann / 1e4,
    lo: lo / 1e4,
    hi: hi / 1e4,
    rank,
    of: ranksJson.eligible[g],
    joint,
    firstLo: ends.first_lo_bp / 1e4,
    lastHi: ends.last_hi_bp / 1e4,
  }
}

/** "Joint first of 2,136 house postcodes in England and Wales" */
export function rankText(r: DistrictRank, g: Group) {
  const where = `${groupNoun(g)} postcodes in England and Wales`
  const fromEnd = r.rank <= r.of / 2 ? r.rank : r.of - r.rank + 1
  // Joint: the 80% range overlaps the leader's (or the last place's), so the
  // order inside the tie is not known; the central estimate's place is noted.
  if (r.joint === 1 || r.joint === -1) {
    const end = r.joint === 1 ? "first" : "last"
    const note = fromEnd > 1 ? ` (No. ${int(fromEnd)} ${r.joint === 1 ? "" : "from the bottom "}on its central estimate)` : ""
    return `Joint ${end} of ${int(r.of)} ${where}${note}`
  }
  const pos = r.rank <= r.of / 2 ? `No. ${int(r.rank)} of ${int(r.of)}` : `No. ${int(r.of - r.rank + 1)} from the bottom of ${int(r.of)}`
  return `${pos} ${where}`
}

/** A district's annualised change and total over 1995 to the last period, from its own file. */
export function districtReturns(file: DistrictFile, g: Group, real = false) {
  const s = file.district_index[g]
  if (!s) return undefined
  const n = file.periods.length
  const years = periodTime(n - 1, n) - periodTime(0, n)
  const ratio = (s[n - 1] / s[0]) * (real ? CPI[0] / CPI[n - 1] : 1)
  return { total: ratio - 1, annualised: Math.pow(ratio, 1 / years) - 1 }
}

type Breakaway = (typeof leaderboard.breakaway.houses.best)[number]
/** Every breakaway street on the board (prerendered at build), by key. */
const BREAKAWAY = new Map<string, Breakaway>()
for (const g of GROUPS) for (const e of [...leaderboard.breakaway[g].best, ...leaderboard.breakaway[g].worst]) BREAKAWAY.set(e.key, e)

/** Keys prerendered at build: the breakaway streets and every board district's own page. */
export function boardKeys(): string[] {
  const d = new Set<string>()
  const add = (e: { district: string }) => d.add(districtKey(e.district))
  for (const g of GROUPS) {
    leaderboard.districts.national[g].best.forEach(add)
    leaderboard.districts.national[g].worst.forEach(add)
  }
  return [...BREAKAWAY.keys(), ...d]
}
