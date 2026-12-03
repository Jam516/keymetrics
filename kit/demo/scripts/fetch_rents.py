# /// script
# requires-python = ">=3.11"
# dependencies = ["openpyxl==3.1.5"]
# ///
"""
Fetch and derive the real demo data for /kit/charts.

Run from the repo root:  uv run kit/demo/scripts/fetch_rents.py

Downloads (into kit/demo/.raw/, gitignored):
  1. ONS, Price Index of Private Rents (PIPR), UK: monthly price statistics,
     release of 18 November 2026 (data to October 2026).
  2. ONS, Annual Survey of Hours and Earnings (ASHE) Table 8, place of
     residence by local authority, 2026 provisional (April 2026).
Both: Crown copyright, Open Government Licence v3.0.

Writes kit/demo/rent-index.ts and kit/demo/borough-rent-pay.ts with small,
rounded derived values only.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "kit" / "demo" / ".raw"
OUT = ROOT / "kit" / "demo"
TODAY = dt.date.today().isoformat()

PIPR_PAGE = "https://www.ons.gov.uk/economy/inflationandpriceindices/datasets/priceindexofprivaterentsukmonthlypricestatistics"
PIPR_URL = (
    "https://www.ons.gov.uk/file?uri=/economy/inflationandpriceindices/datasets/"
    "priceindexofprivaterentsukmonthlypricestatistics/18november2026/"
    "priceindexofprivaterentsukmonthlypricestatistics10.xlsx"
)
ASHE_PAGE = "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/placeofresidencebylocalauthorityashetable8"
ASHE_URL = (
    "https://www.ons.gov.uk/file?uri=/employmentandlabourmarket/peopleinwork/"
    "earningsandworkinghours/datasets/placeofresidencebylocalauthorityashetable8/"
    "2026provisional/ashetable82026provisional.zip"
)
ASHE_FILE = "PROV - Home Geography Table 8.7a   Annual pay - Gross 2026.xlsx"

REGIONS = [
    "North East",
    "North West",
    "Yorkshire and The Humber",
    "East Midlands",
    "West Midlands",
    "East of England",
    "London",
    "South East",
    "South West",
]


def fetch(url: str, dest: Path) -> Path:
    if not dest.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req) as r:
            dest.write_bytes(r.read())
    return dest


def num(v):
    return v if isinstance(v, (int, float)) else None


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------------- PIPR
    wb = openpyxl.load_workbook(fetch(PIPR_URL, RAW / "pipr.xlsx"), read_only=True)
    rows = list(wb["Table 1"].iter_rows(values_only=True))
    hdr = rows[2]
    col = {h: i for i, h in enumerate(hdr)}
    by: dict[tuple[str, str], tuple] = {}
    for r in rows[3:]:
        if not isinstance(r[0], dt.datetime):
            continue
        by[(r[0].strftime("%Y-%m"), r[col["Area name"]])] = r
    # London borough codes start E09
    boroughs = sorted({r[col["Area name"]] for r in rows[3:] if str(r[1]).startswith("E09")})
    months = sorted({k[0] for k in by})
    latest = months[-1]

    def val(month: str, area: str, field: str):
        r = by.get((month, area))
        return num(r[col[field]]) if r else None

    # Line: annual % change, monthly, Jan 2016 to latest
    line_months = [m for m in months if m >= "2016-01"]
    series = {
        a: [round(val(m, a, "Annual change"), 2) + 0.0 for m in line_months]
        for a in ["London", "England", *REGIONS]
    }

    # Columns: London's annual % change each December, 2016-2025, plus latest
    dec = [f"{y}-12" for y in range(2016, 2026)]
    london_dec = [(m[:4], round(val(m, "London", "Annual change"), 1) + 0.0) for m in dec]

    # Waterfall: London average one-bed rent, January each year 2020-2026, then latest
    wf_months = [f"{y}-01" for y in range(2020, 2027)] + [latest]
    london_1b = [(m, val(m, "London", "Rental price one bed")) for m in wf_months]

    # Dumbbell: one-bed rent by borough, five years apart
    before = f"{int(latest[:4]) - 5}{latest[4:]}"
    dumb = [
        (b, val(before, b, "Rental price one bed"), val(latest, b, "Rental price one bed"))
        for b in boroughs
    ]

    # ---------------------------------------------------------------- ASHE
    zp = fetch(ASHE_URL, RAW / "ashe8.zip")
    with zipfile.ZipFile(zp) as z:
        wb2 = openpyxl.load_workbook(io.BytesIO(z.read(ASHE_FILE)), read_only=True)
    pay: dict[str, float] = {}
    for r in wb2["Full-Time"].iter_rows(values_only=True):
        code = str(r[1] or "").lstrip("'")
        if code.startswith("E09") and isinstance(r[3], (int, float)):
            pay[str(r[0]).strip()] = r[3]
    ashe_month = "2026-04"
    scatter = [
        (b, round(pay[b]), val(ashe_month, b, "Rental price"))
        for b in boroughs
        if b in pay and val(ashe_month, b, "Rental price")
    ]

    # ---------------------------------------------------------------- write
    j = lambda o: json.dumps(o, ensure_ascii=False)
    (OUT / "rent-index.ts").write_text(
        f"""/**
 * GENERATED by kit/demo/scripts/fetch_rents.py. Do not edit by hand.
 * ONS, Price Index of Private Rents (PIPR), UK: monthly price statistics.
 * Release of 18 November 2026; data to {latest}. Official statistics in
 * development; not seasonally adjusted. Average rent for all property types
 * unless stated. Licence: Open Government Licence v3.0.
 */
export const rentIndex = {{
  source: "ONS, Price Index of Private Rents, 18 Nov 2026 release",
  url: {j(PIPR_PAGE)},
  retrieved: {j(TODAY)},
  licence: "Open Government Licence v3.0",
  latest: {j(latest)},
  /** YYYY-MM, one per month. */
  months: {j(line_months)},
  /** Annual % change in average private rent, by area, aligned to months. */
  annualChange: {j(series)} as Record<string, number[]>,
  /** London annual % change each December. */
  londonDecember: {j([{"label": y, "value": v} for y, v in london_dec])},
  /** London average one-bed rent (£/month): January each year, then latest. */
  londonOneBed: {j([{"month": m, "value": v} for m, v in london_1b])},
}} as const
""",
        encoding="utf-8",
    )
    (OUT / "borough-rent-pay.ts").write_text(
        f"""/**
 * GENERATED by kit/demo/scripts/fetch_rents.py. Do not edit by hand.
 * 1. ONS, Price Index of Private Rents (PIPR), 18 November 2026 release:
 *    average monthly rent by London borough.
 * 2. ONS, Annual Survey of Hours and Earnings (ASHE) 2026 provisional,
 *    Table 8.7a (place of residence): median gross annual pay of full-time
 *    employees. City of London has no published pay estimate.
 * Licence (both): Open Government Licence v3.0.
 */
export const boroughOneBed = {{
  source: "ONS, Price Index of Private Rents, 18 Nov 2026 release",
  url: {j(PIPR_PAGE)},
  retrieved: {j(TODAY)},
  licence: "Open Government Licence v3.0",
  before: {j(before)},
  after: {j(latest)},
  /** Average one-bed rent, £/month. */
  rows: {j([{"name": b, "before": x, "after": y} for b, x, y in dumb])},
}} as const

export const boroughRentPay = {{
  source: "ONS, Price Index of Private Rents (Apr 2026); ONS, ASHE 2026 provisional, Table 8.7a",
  url: {j(ASHE_PAGE)},
  retrieved: {j(TODAY)},
  licence: "Open Government Licence v3.0",
  month: {j(ashe_month)},
  /** Median full-time gross annual pay (£, by residence) and average monthly rent (£, all homes). */
  rows: {j([{"name": b, "pay": p, "rent": r} for b, p, r in scatter])},
}} as const
""",
        encoding="utf-8",
    )
    print("latest", latest, "boroughs", len(boroughs), "scatter", len(scatter), file=sys.stderr)


if __name__ == "__main__":
    main()
