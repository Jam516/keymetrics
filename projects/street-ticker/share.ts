/*
 * street-ticker: the sentence each result page leads with, and the same sentence on
 * its social card and in its metadata (CREW.md #7: the card never says
 * something the page doesn't). Pure; server only.
 */
import type { CardSpec } from "@/kit/project/types"

import {
  districtRank,
  districtReturns,
  groupNoun,
  groupWord,
  int,
  pct,
  pctYear,
  rankText,
  returns,
  streetName,
  streetSeries,
  versus,
  type DistrictResult,
  type Group,
  type StreetResult,
} from "./street"

/** The headline of a street page: its main property group, nominal. */
export function streetHeadline(r: StreetResult) {
  const s = streetSeries(r)[0]
  const ret = returns(r.file, s)
  const d = r.file.district
  const word = groupWord(s.group)
  const verb = ret.total >= 0 ? "rose" : "fell"
  const vs = versus(ret.vsDistrict, d) ?? versus(ret.vsLa, r.file.la.name)
  const before = `${word} on ${streetName(r)}, ${d}, ${verb}`
  const big = pct(Math.abs(ret.total))
  const after = `since ${ret.from}${vs ? `, ${vs}` : ""}`
  return { s, ret, before, big, after, sentence: `${before} ${big} ${after}` }
}

export function streetCard(r: StreetResult): CardSpec {
  const h = streetHeadline(r)
  return {
    before: h.before,
    big: h.big,
    after: h.after,
    source: `HM Land Registry · ${int(h.s.pairs)} repeat sales · ${h.ret.from}–${h.ret.to}`,
    alt: `Social card: ${h.sentence} (${pctYear(h.ret.annualised)} a year, from ${int(h.s.pairs)} repeat sales). Repeat-sales index from HM Land Registry data.`,
  }
}

export function streetMeta(r: StreetResult) {
  const h = streetHeadline(r)
  return {
    title: h.sentence,
    description: `${h.sentence}: ${pctYear(h.ret.annualised)} a year (80% range ${pctYear(h.ret.lo)} to ${pctYear(h.ret.hi)}), from ${int(h.s.pairs)} repeat sales. Most streets measured since 1995 can’t be told apart from their postcode district; see where yours sits.`,
  }
}

/** The group a district page leads with: houses when the district has a houses index. */
export const districtGroup = (r: DistrictResult): Group =>
  r.file.district_index.houses ? "houses" : "flats"

export function districtHeadline(r: DistrictResult) {
  const g = districtGroup(r)
  const d = r.file.district
  const dr = districtReturns(r.file, g)
  const rank = districtRank(d, g)
  const word = groupWord(g)
  if (!dr) {
    const before = "Too few repeat sales for a price index in"
    return { g, dr, rank, before, big: d, after: "", sentence: `${before} ${d}` }
  }
  const before = `${word} in ${d} (${r.file.la.name}) ${dr.total >= 0 ? "rose" : "fell"}`
  const big = pct(Math.abs(dr.total))
  // After a colon, so "joint first", not "Joint first"; "No. 4" keeps its capital.
  const after = `since ${r.file.periods[0]}${rank ? `: ${rankText(rank, g).replace(/^Joint/, "joint")}` : `, ${pctYear(dr.annualised)} a year`}`
  return { g, dr, rank, before, big, after, sentence: `${before} ${big} ${after}` }
}

export function districtCard(r: DistrictResult): CardSpec {
  const h = districtHeadline(r)
  const n = r.file.periods.length
  return {
    before: h.before,
    big: h.big,
    after: h.after,
    source: `HM Land Registry · ${int(r.file.district_pairs[h.g])} repeat sales of ${groupNoun(h.g)}s · ${r.file.periods[0]}–${r.file.periods[n - 1]}`,
    alt: `Social card: ${h.sentence}. Repeat-sales index from HM Land Registry data.`,
  }
}

export function districtMeta(r: DistrictResult) {
  const h = districtHeadline(r)
  return {
    title: h.sentence,
    description: `${h.sentence}. The ${int(r.file.streets.length)} streets in ${r.file.district} with a price line, and whether any clearly break away from the district.`,
  }
}
