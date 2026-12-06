import { createElement } from "react"

import type { LookupData } from "@/kit/templates/lookup/project"
import { POSTCODE_RULES } from "@/kit/templates/lookup/partition"
import { readRemotePartition, REMOTE_TEXT, remoteLookup } from "@/kit/templates/lookup/remote"

import { DistrictResultView, StreetResultView } from "./result"
import { districtCard, districtMeta, streetCard, streetMeta } from "./share"
import { boardKeys, districtKey, streetName, VERSION, type DistrictFile, type TickerResult } from "./street"

/*
 * Lookup data for street-ticker: Street Ticker (project.json lookup.data), remote
 * mode. One gzipped file per postcode district on R2:
 *   $STREET_TICKER_DATA_URL/<VERSION>/districts/<district>.json
 * VERSION comes from analysis/common.py through summary.json (street.ts), so
 * the prefix is set in one place. With the variable unset (dev, local
 * builds) the same files are read from data/raw/r2/ (build.py writes them
 * there; gitignored). On a Vercel deployment the local folder is never used:
 * without the variable the build fails at prerender() and any page throws
 * "Set STREET_TICKER_DATA_URL…", rather than serving empty results. The local
 * folder is not in outputFileTracingIncludes, so it never enters a deployed
 * function.
 *
 * Keys: a street is "<district>-<street slug>[-<locality or postcode>]"
 * (build.py); a district's own page is "<district>-district", the overview
 * the input opens for an outward code alone or a postcode with no line.
 */

const LOCAL = "projects/street-ticker/data/raw/r2"
const ENV = "STREET_TICKER_DATA_URL"
const deployed = !!process.env.VERCEL

const remote = remoteLookup<DistrictFile, TickerResult>({
  env: ENV,
  localDir: deployed ? undefined : LOCAL,
  file: `${VERSION}/districts/{part}.json`,
  rules: POSTCODE_RULES,
  overview: "{part}-district",
  autoComplete: "postal-code",
  entries(raw) {
    const codes = new Map<string, string[]>()
    for (const [pc, keys] of Object.entries(raw.postcodes))
      for (const k of keys) codes.set(k, [...(codes.get(k) ?? []), pc])
    return raw.streets.map((s) => ({
      key: s.key,
      name: `${streetName({ street: s })}, ${raw.district}`,
      aliases: codes.get(s.key) ?? [],
    }))
  },
  result(raw, key) {
    if (key === districtKey(raw.district)) return { kind: "district", file: raw }
    const street = raw.streets.find((s) => s.key === key)
    return street ? { kind: "street", file: raw, street } : undefined
  },
  name: (r) => (r.kind === "district" ? r.file.district : `${streetName(r)}, ${r.file.district}`),
  render: (r) =>
    r.kind === "district"
      ? createElement(DistrictResultView, { result: r })
      : createElement(StreetResultView, { result: r }),
  card: (r) => (r.kind === "district" ? districtCard(r) : streetCard(r)),
  meta: (r) => (r.kind === "district" ? districtMeta(r) : streetMeta(r)),
  async prerender() {
    // Fail loudly where silence would ship an empty app: a deployment
    // without the data URL. Elsewhere (CI, a fresh clone) a missing local
    // folder just means nothing is prerendered.
    if (deployed && !process.env[ENV]?.trim())
      throw new Error(`Street Ticker: set ${ENV} (the R2 public base URL) on this deployment`)
    const keys = boardKeys()
    if (!(await readRemotePartition(remote, keys[0].split("-")[0]))) {
      if (deployed) throw new Error(`Street Ticker: no district files at ${ENV}/${VERSION}/districts/`)
      console.warn(`Street Ticker: no district files in ${LOCAL}/${VERSION}; run build.py or set ${ENV}. Nothing prerendered.`)
      return []
    }
    return keys
  },
  text: {
    ...REMOTE_TEXT,
    noPartition:
      "We have no street lines in {part}. Either it isn’t a postcode district in England or Wales (Scotland and Northern Ireland keep their own registers, so their sales aren’t in this data), or none of its streets has 10 repeat sales of the same kind of home.",
    partition: "{count} streets in {part} have a line. Type your full postcode, or start typing the street’s name.",
    noExact:
      "We don’t have a line for {q}’s street: it has fewer than 10 repeat sales of the same kind of home, or the postcode is new or retired.",
    overviewLink: "See {part} and every street in it.",
    noMatch:
      "Nothing matched that. Type a postcode in England or Wales, e.g. E8 4SH, a district like M11, or a district and a street, e.g. E8 Amhurst.",
  },
})

const data: LookupData = { remote }

export default data
