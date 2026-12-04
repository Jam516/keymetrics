import { createElement } from "react"

import type { LookupData } from "@/kit/templates/lookup/project"
import { POSTCODE_RULES } from "@/kit/templates/lookup/partition"
import { readRemotePartition, REMOTE_TEXT, remoteLookup } from "@/kit/templates/lookup/remote"

import { StreetResultView } from "./result"
import {
  boardKeys,
  groupWord,
  pct,
  pctYear,
  returns,
  streetName,
  streetSeries,
  versus,
  type DistrictFile,
  type StreetResult,
} from "./street"

/*
 * Lookup data for Day 2: Street Ticker (project.json lookup.data), remote
 * mode. One gzipped file per postcode district on R2:
 *   $STREET_TICKER_DATA_URL/v2/districts/<district>.json
 * (v2 = analysis/common.py VERSION; decoding in ./street.ts). In dev and in
 * local builds, with the variable unset, the same files are read from
 * data/raw/r2/ (build.py writes them there; gitignored, about 33 MB). On a
 * Vercel deployment the local folder is never used: without the variable
 * the build fails at prerender() and any page throws "Set
 * STREET_TICKER_DATA_URL…", rather than serving empty results. The local
 * folder is not in outputFileTracingIncludes, so it never enters a deployed
 * function.
 */

const VERSION = "v2"
const LOCAL = "projects/day-02-street-ticker/data/raw/r2"
const ENV = "STREET_TICKER_DATA_URL"
const deployed = !!process.env.VERCEL

const remote = remoteLookup<DistrictFile, StreetResult>({
  env: ENV,
  localDir: deployed ? undefined : LOCAL,
  file: `${VERSION}/districts/{part}.json`,
  rules: POSTCODE_RULES,
  entries(raw) {
    const codes = new Map<string, string[]>()
    for (const [pc, keys] of Object.entries(raw.postcodes))
      for (const k of keys) codes.set(k, [...(codes.get(k) ?? []), pc])
    return raw.streets.map((s) => ({
      key: s.key,
      name: `${streetName({ file: raw, street: s })}, ${raw.district}`,
      aliases: codes.get(s.key) ?? [],
    }))
  },
  result(raw, key) {
    const street = raw.streets.find((s) => s.key === key)
    return street ? { file: raw, street } : undefined
  },
  name: (r) => `${streetName(r)}, ${r.file.district}`,
  render: (r) => createElement(StreetResultView, { result: r }),
  card(r) {
    const s = streetSeries(r)[0]
    const ret = returns(r.file, s, r.street.key)
    const ahead = versus(ret.excessLa, r.file.la.name)
    const word = groupWord(s.group)
    const verb = ret.total >= 0 ? "are up" : "are down"
    return {
      before: `${word} on ${streetName(r)}, ${r.file.district}, ${verb}`,
      big: pct(Math.abs(ret.total)),
      after: `since ${ret.from}${ahead ? `, ${ahead}` : ""}`,
      source: `HM Land Registry · ${ret.from}–${ret.to}`,
      alt: `Social card: ${word.toLowerCase()} on ${streetName(r)}, ${r.file.district}, ${verb} ${pct(Math.abs(ret.total))} since ${ret.from} (${pctYear(ret.annualised)} a year)${ahead ? `, ${ahead}` : ""}. Repeat-sales index from HM Land Registry data.`,
    }
  },
  meta(r) {
    const s = streetSeries(r)[0]
    const ret = returns(r.file, s, r.street.key)
    const ahead = versus(ret.excessLa, r.file.la.name)
    const word = groupWord(s.group)
    const verb = ret.total >= 0 ? "up" : "down"
    return {
      title: `${streetName(r)}, ${r.file.district}: ${word.toLowerCase()} ${verb} ${pct(Math.abs(ret.total))} since ${ret.from}`,
      description: `${word} on ${streetName(r)} (${r.file.la.name}) ${ret.total >= 0 ? "rose" : "fell"} ${pct(Math.abs(ret.total))} from ${ret.from} to ${ret.to}, ${pctYear(ret.annualised)} a year${ahead ? `, ${ahead}` : ""}. Repeat-sales index with an 80% range, from ${s.pairs} repeat sales.`,
    }
  },
  async prerender() {
    // Fail loudly where silence would ship an empty app: a deployment
    // without the data URL. Elsewhere (CI, a fresh clone) a missing local
    // folder just means nothing is prerendered.
    if (deployed && !process.env[ENV]?.trim())
      throw new Error(`Street Ticker: set ${ENV} (the R2 public base URL) on this deployment`)
    const keys = boardKeys()
    const first = keys[0]
    if (!(await readRemotePartition(remote, first.split("-")[0]))) {
      if (deployed) throw new Error(`Street Ticker: no district files at ${ENV}/${VERSION}/districts/`)
      console.warn(`Street Ticker: no district files in ${LOCAL}/${VERSION}; run build.py or set ${ENV}. Nothing prerendered.`)
      return []
    }
    return keys
  },
  text: {
    ...REMOTE_TEXT,
    noPartition:
      "No street in {part} has 10 repeat sales of the same kind of home, or {part} is not a postcode district in England and Wales.",
    partition: "{count} streets in {part}. Type your full postcode, or start typing the street's name.",
    noMatch: "Nothing matched that. Type a postcode in England or Wales, e.g. M7 4AX, or a district like E8.",
  },
})

const data: LookupData = { remote }

export default data
