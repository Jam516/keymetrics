import type { Column } from "@/kit/table/data"

/**
 * Real demo data for /kit/table: London house prices by street.
 * Derived by kit/demo/scripts/build-london-streets.mjs from HM Land Registry
 * Price Paid Data (yearly files, fetched by fetch-price-paid.mjs) into the
 * compact file below. Standard-price sales (category A) in Greater London;
 * one row per street name + postcode district with at least 2 sales in the
 * 12 months to October 2026. No house numbers or other address detail.
 * The change on the prior year is null (shown "—") where either 12-month
 * period has fewer than 5 sales: see `changeFootnote`.
 */
export const londonStreets = {
  src: "/kit-data/table/london-streets.json",
  source: "HM Land Registry, Price Paid Data",
  url: "https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads",
  retrieved: "2026-12-03",
  licence: "Open Government Licence v3.0",
  period: "Nov 2016–Oct 2026 (latest 12 months: Nov 2025–Oct 2026)",
  attribution:
    "Contains HM Land Registry data © Crown copyright and database right 2026. This data is licensed under the Open Government Licence v3.0.",
}

/** Footnote for the Change column; the build script suppresses those changes. */
export const changeFootnote = "Change not shown where either year has fewer than 5 sales."

const years = Array.from({ length: 10 }, (_, i) => `the year to Oct ${2017 + i}`)

export const londonStreetColumns: Column[] = [
  { key: "street", label: "Street", type: "text", width: 172, priority: 1 },
  { key: "area", label: "Area", sub: "Postcode", type: "text", width: 72, priority: 1 },
  { key: "borough", label: "Borough", type: "text", width: 168, priority: 3 },
  {
    key: "median",
    label: "Median price",
    sub: "Nov 25–Oct 26",
    type: "number",
    width: 128,
    priority: 1,
    format: { style: "currency", currency: "GBP", maximumFractionDigits: 0 },
  },
  {
    key: "change",
    label: "Change",
    sub: "on prior year",
    type: "delta",
    width: 100,
    priority: 2,
    format: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    suffix: "%",
    missing: "—",
    missingLabel: "not shown: fewer than 5 sales in one of the two years",
  },
  { key: "sales", label: "Sales", sub: "12 months", type: "number", width: 76, priority: 2 },
  {
    key: "trend",
    label: "10-year median",
    sub: "Oct 2017–2026",
    type: "sparkline",
    width: 124,
    priority: 2,
    format: { style: "currency", currency: "GBP", notation: "compact", maximumFractionDigits: 2 },
    points: years,
  },
  { key: "last", label: "Last sale", type: "date", width: 116, priority: 3 },
]
