// Derives street-level house prices for London from the raw Price Paid files
// written by fetch-price-paid.mjs, and writes the compact columnar file the
// DataTable demo fetches: public/kit-data/table/london-streets.json.
//
// One row per street (street name + postcode district), for streets with at
// least MIN_SALES sales in the latest 12 months (Nov 2025 to Oct 2026):
// median price, sales, the street's median against its postcode district's
// median over the same 12 months (as a % difference; the district median uses
// every standard-price sale in the district, including streets with a single
// sale, so it is defined for every row), date of the latest sale, and ten
// 12-month medians (Nov–Oct years, 2017–2026) for the sparkline. House
// numbers and buyers never leave the raw files.
//
// Only standard-price sales (PPD category A) are used, as HM Land Registry
// recommends for price analysis.
//
// Usage: node kit/demo/scripts/build-london-streets.mjs
//        RAW_DIR=/path/to/.raw node kit/demo/scripts/build-london-streets.mjs
// (RAW_DIR lets another checkout's downloads be read without copying them.)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

const MIN_SALES = 2
const WINDOWS = 10 // 12-month windows ending October, 2017..2026
const START = 2016 * 12 + 10 // November 2016, as a month index

const here = dirname(fileURLToPath(import.meta.url))
const rawDir = process.env.RAW_DIR || join(here, "..", ".raw")
const outDir = join(here, "..", "..", "..", "public", "kit-data", "table")
const outFile = join(outDir, "london-streets.json")

const titleCase = (s) =>
  s
    .toLowerCase()
    .replace(/(^|[\s\-(/.])([a-z])/g, (_, p, c) => p + c.toUpperCase())
    .replace(/\bMc([a-z])/g, (_, c) => "Mc" + c.toUpperCase())

const borough = (s) =>
  titleCase(s)
    .replace(/\bAnd\b/g, "and")
    .replace(/\bUpon\b/g, "upon")
    .replace(/\bOf\b/g, "of")

const median = (xs) => {
  const s = Float64Array.from(xs).sort()
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** key -> { street, area, boroughs: Map, prices: number[][], last } */
const streets = new Map()
/** postcode district -> prices in the latest 12 months (all streets) */
const districts = new Map()
let used = 0
let maxDate = ""

const files = readdirSync(rawDir).filter((f) => /^london-pp-\d{4}\.csv$/.test(f))
for (const file of files) {
  const text = readFileSync(join(rawDir, file), "utf8")
  for (const line of text.split("\n")) {
    if (!line) continue
    const f = line.slice(1, -1).split('","')
    if (f.length < 16) continue
    const [, price, date, postcode, , , , , , street, , , district, county, cat, status] = f
    if (county !== "GREATER LONDON" || cat !== "A" || status !== "A") continue
    if (!street || !postcode) continue
    const day = date.slice(0, 10)
    const y = Number(day.slice(0, 4))
    const mo = Number(day.slice(5, 7))
    const w = Math.floor((y * 12 + mo - 1 - START) / 12)
    if (w < 0 || w >= WINDOWS) continue
    if (day > maxDate) maxDate = day
    const area = postcode.split(" ")[0]
    const key = `${street}|${area}`
    let s = streets.get(key)
    if (!s) {
      s = {
        street: titleCase(street),
        area,
        boroughs: new Map(),
        prices: Array.from({ length: WINDOWS }, () => []),
        last: "",
      }
      streets.set(key, s)
    }
    s.prices[w].push(Number(price))
    if (w === WINDOWS - 1) {
      let d = districts.get(area)
      if (!d) districts.set(area, (d = []))
      d.push(Number(price))
    }
    s.boroughs.set(district, (s.boroughs.get(district) ?? 0) + 1)
    if (day > s.last) s.last = day
    used++
  }
}

const districtMedian = new Map([...districts].map(([k, v]) => [k, median(v)]))

const rows = []
for (const s of streets.values()) {
  const latest = s.prices[WINDOWS - 1]
  if (latest.length < MIN_SALES) continue
  const meds = s.prices.map((p) => (p.length ? median(p) : null))
  const med = meds[WINDOWS - 1]
  const dm = districtMedian.get(s.area)
  const top = [...s.boroughs].sort((a, b) => b[1] - a[1])[0][0]
  rows.push({
    street: s.street,
    area: s.area,
    borough: borough(top),
    median: Math.round(med),
    vsArea: Math.round(((med - dm) / dm) * 1000) / 10,
    sales: latest.length,
    // £ thousands: enough for a 24px-tall sparkline, and a third of the bytes
    trend: meds.map((m) => (m === null ? null : Math.round(m / 1000))),
    last: s.last,
  })
}
rows.sort((a, b) => b.median - a.median || a.street.localeCompare(b.street))

const dict = (values) => {
  const d = [...new Set(values)].sort()
  const at = new Map(d.map((v, i) => [v, i]))
  return { dict: d, codes: values.map((v) => at.get(v)) }
}
const epochDay = (iso) => Math.round(Date.parse(iso + "T00:00:00Z") / 864e5)

const out = {
  meta: {
    source: "HM Land Registry, Price Paid Data",
    url: "https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads",
    licence: "Open Government Licence v3.0",
    retrieved: new Date().toISOString().slice(0, 10),
    period: "November 2016 to October 2026; latest 12 months: Nov 2025 to Oct 2026",
    latestSale: maxDate,
    note: `Standard-price sales (category A) in Greater London. Streets with at least ${MIN_SALES} sales in the latest 12 months, keyed by street name and postcode district. vsArea: the street's median against the median of every standard-price sale in its postcode district in the same 12 months, as a % difference.`,
    transactions: used,
  },
  rows: rows.length,
  columns: {
    street: rows.map((r) => r.street),
    area: dict(rows.map((r) => r.area)),
    borough: dict(rows.map((r) => r.borough)),
    median: rows.map((r) => r.median),
    vsArea: rows.map((r) => r.vsArea),
    sales: rows.map((r) => r.sales),
    trend: { series: WINDOWS, scale: 1000, values: rows.flatMap((r) => r.trend) },
    last: { days: rows.map((r) => epochDay(r.last)) },
  },
}

mkdirSync(outDir, { recursive: true })
const json = JSON.stringify(out)
writeFileSync(outFile, json)
const gz = gzipSync(json, { level: 9 }).length
const near = rows.filter((r) => Math.abs(r.vsArea) < 0.05).length
console.log(`${districtMedian.size} districts; ${near} streets at their district median`)
console.log(
  `${rows.length} streets from ${used} sales (latest ${maxDate}); ` +
    `${(json.length / 1024).toFixed(0)} KB raw, ${(gz / 1024).toFixed(0)} KB gzipped`
)
