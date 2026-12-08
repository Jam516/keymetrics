// Downloads HM Land Registry Price Paid Data (yearly files) and keeps only
// Greater London rows, written to kit/demo/.raw/london-pp-<year>.csv.
// Source: https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads
// Licence: Open Government Licence v3.0 (Crown copyright and database right).
//
// Usage: node kit/demo/scripts/fetch-price-paid.mjs [firstYear] [lastYear]
import { createWriteStream, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { Readable } from "node:stream"
import { createInterface } from "node:readline"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const rawDir = join(here, "..", ".raw")
mkdirSync(rawDir, { recursive: true })

const first = Number(process.argv[2] ?? 2016)
const last = Number(process.argv[3] ?? 2026)
const base =
  "http://prod.publicdata.landregistry.gov.uk.s3-website-eu-west-1.amazonaws.com"

for (let year = first; year <= last; year++) {
  const url = `${base}/pp-${year}.csv`
  const res = await fetch(url, { redirect: "follow" })
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`)
  const out = createWriteStream(join(rawDir, `london-pp-${year}.csv`))
  const lines = createInterface({ input: Readable.fromWeb(res.body) })
  let kept = 0
  for await (const line of lines) {
    // field 14 (county) is the 14th quoted field; a substring test is enough
    // to pre-filter, and the derive script re-checks the parsed field.
    if (line.includes('"GREATER LONDON"')) {
      if (!out.write(line + "\n")) await new Promise((r) => out.once("drain", r))
      kept++
    }
  }
  await new Promise((r) => out.end(r))
  console.log(`pp-${year}.csv: ${kept} Greater London rows`)
}
