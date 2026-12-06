/**
 * Test fixture for the Lookup template's remote mode: three postcode-district
 * files (E8, LS6, CF10) in the street-ticker district shape
 * (day 0/step6-interfaces.md), under kit/demo/street-ticker/v1/districts/.
 * Read with the template's local `file://` mode (`localDir`), exactly as
 * street-ticker reads its files from R2.
 *
 * Built by kit/demo/scripts/build_street_ticker_fixture.py from HM Land
 * Registry Price Paid Data (complete file) and the ONS Postcode Directory.
 * A FIXTURE, NOT DAY 2's INDEX: plain Bailey-Muth-Nourse annual repeat-sales
 * indices, a ridge street deviation with a fixed prior, and only four
 * streets per district. Every number is computed from the sources; the
 * method is simpler than street-ticker's and the page says so.
 */

export const streetFixture = {
  localDir: "kit/demo/street-ticker",
  file: "v1/districts/{part}.json",
  districts: ["e8", "ls6", "cf10"],
  source: "HM Land Registry, Price Paid Data; ONS Postcode Directory",
  url: "https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads",
  retrieved: "2026-12-04",
  licence: "Open Government Licence v3.0",
  period: "1995–2025",
  attribution:
    "Contains HM Land Registry data © Crown copyright and database right 2026. This data is licensed under the Open Government Licence v3.0. Contains OS data © Crown copyright and database right 2026; Contains Royal Mail data © Royal Mail copyright and database right 2026; Source: Office for National Statistics licensed under the Open Government Licence v.3.0.",
}

export type StreetGroup = "houses" | "flats"
type Series = (number | null)[]

/** One street's index for one property group (present only with >= 10 repeat sales). */
export type StreetType = {
  pairs: number
  index: Series
  lo: Series
  hi: Series
  total_return: number
  annualised: number
  excess_vs_district: number
  excess_vs_la: number | null
  span: [string, string]
}

/** The district file shape (street-ticker contract, `v1/districts/<district>.json`). */
export type DistrictFile = {
  district: string
  la: { code: string; name: string }
  base: string
  periods: string[]
  district_index: Record<StreetGroup, Series | null>
  la_index: Record<StreetGroup, Series | null>
  national_index: Record<StreetGroup, Series>
  postcodes: Record<string, string[]>
  streets: {
    key: string
    street: string
    town: string
    lat: number | null
    lon: number | null
    types: Partial<Record<StreetGroup, StreetType>>
  }[]
}

/** "MARE STREET" → "Mare Street". */
export const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
