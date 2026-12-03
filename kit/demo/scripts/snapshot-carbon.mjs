#!/usr/bin/env node
/**
 * Live snapshot job: GB grid carbon intensity.
 *
 *   node kit/demo/scripts/snapshot-carbon.mjs [outFile]
 *
 * Fetches the National Energy System Operator (NESO, formerly National Grid
 * ESO) Carbon Intensity API (keyless, CC BY 4.0) and writes one small JSON
 * snapshot in the kit's live-snapshot shape (see kit/live/types.ts):
 * { generatedAt, source, licence, region, current, mix, history }.
 *
 * Default output: public/kit-data/live/carbon.json (served statically and
 * baked into the page at build time). Later a scheduled job (Vercel Cron or
 * a GitHub Actions `schedule:` workflow, every 30 min, a few minutes after
 * :00 and :30) runs this same script and uploads the file to R2 with
 * `Cache-Control: public, max-age=60`; the page then polls the R2 URL. No
 * server runs between jobs: if the job stops, readers see the last snapshot
 * plus the stale banner.
 */
import { mkdir, rename, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"

const API = "https://api.carbonintensity.org.uk"
const out = resolve(process.argv[2] ?? "public/kit-data/live/carbon.json")

const FUELS = {
  gas: { label: "Gas", better: "lower" },
  coal: { label: "Coal", better: "lower" },
  wind: { label: "Wind", better: "higher" },
  solar: { label: "Solar", better: "higher" },
  nuclear: { label: "Nuclear", better: null },
  hydro: { label: "Hydro", better: "higher" },
  biomass: { label: "Biomass", better: null },
  imports: { label: "Imports", better: null },
  other: { label: "Other", better: null },
}

async function get(path) {
  const res = await fetch(API + path, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return (await res.json()).data
}

// Half-hour boundary at or after now, as the API's "YYYY-MM-DDTHH:mmZ".
const now = new Date()
const end = new Date(Math.ceil(now.getTime() / 1_800_000) * 1_800_000)
const iso = (d) => d.toISOString().slice(0, 16) + "Z"

const [intensity, generation] = await Promise.all([
  get(`/intensity/${iso(end)}/pt24h`),
  get(`/generation/${iso(end)}/pt24h`),
])

const value = (p) => p.intensity.actual ?? p.intensity.forecast
const points = intensity.filter((p) => value(p) != null)
if (points.length < 2) throw new Error("API returned too little history")

// The latest half-hour with any reading is "now"; its predecessor is the delta base.
const cur = points.at(-1)
const prev = points.at(-2)
const mixNow = generation.at(-1)
const mixPrev = generation.at(-2)
const prevShare = Object.fromEntries(
  (mixPrev?.generationmix ?? []).map((m) => [m.fuel, m.perc])
)

const snapshot = {
  generatedAt: now.toISOString(),
  source: {
    name: "NESO Carbon Intensity API",
    url: "https://carbonintensity.org.uk",
    note: "National Energy System Operator (formerly National Grid ESO), with the University of Oxford and WWF. Half-hourly estimates for Great Britain's grid.",
  },
  licence: {
    name: "CC BY 4.0",
    url: "https://creativecommons.org/licenses/by/4.0/",
  },
  region: "Great Britain",
  current: {
    label: "Carbon intensity",
    unit: "gCO₂/kWh",
    value: value(cur),
    prev: value(prev),
    from: cur.from,
    to: cur.to,
    index: cur.intensity.index,
    estimate: cur.intensity.actual == null,
    better: "lower",
  },
  mix: {
    from: mixNow.from,
    to: mixNow.to,
    unit: "%",
    items: mixNow.generationmix
      .map((m) => ({
        key: m.fuel,
        label: FUELS[m.fuel]?.label ?? m.fuel,
        value: m.perc,
        prev: prevShare[m.fuel] ?? null,
        better: FUELS[m.fuel]?.better ?? null,
      }))
      .sort((a, b) => b.value - a.value),
  },
  // Start time of each half-hour; v is the actual reading, or the forecast
  // (e: true) where the actual hasn't been published yet.
  history: points.map((p) => ({
    t: p.from,
    v: value(p),
    ...(p.intensity.actual == null ? { e: true } : {}),
  })),
}

await mkdir(dirname(out), { recursive: true })
// Write then rename, so a poll never reads a half-written file.
await writeFile(out + ".tmp", JSON.stringify(snapshot, null, 1) + "\n")
await rename(out + ".tmp", out)
console.log(
  `wrote ${out}: ${snapshot.current.value} ${snapshot.current.unit} at ${cur.from}, ${snapshot.history.length} points`
)
