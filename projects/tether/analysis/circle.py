"""Circle (USDC): US Treasury securities owned outright, at quarter-end report dates.

Source: Circle's monthly USDC examination reports (Grant Thornton, then
Deloitte), circle.com/transparency, one PDF per month in data/raw/circle/.
Cross-check: the Circle Reserve Fund's Form N-MFP3 filings (data/raw/sec/).

What counts: "TOTAL U.S. TREASURY SECURITIES" in the Circle Reserve Fund
section plus the same line in the "Other USDC reserve assets" section (Treasuries
Circle holds outside the fund), for the report date closest to month-end.
U.S. Treasury repurchase agreements, cash and money market fund cash are
excluded (repo collateral belongs to the counterparty).

Coverage: the first report that itemises Treasuries is September 2022. From
September 2021 to June 2022 the reports state only a total ("cash and
short-dated US government obligations"), and the June 2021 report gives a
rounded category table ("US Treasuries 3.3" billion, maturities over 90 days;
shorter bills sat in "cash & cash equivalents"). Those dates are recorded as
not itemised and Circle is absent from the race before Q3 2022.

Parsing: `pdftotext -raw` keeps each CUSIP row's value on its own line (the
-layout mode shifts the value column; see AIM.md). Every section is checked:
the CUSIP rows must add up to the stated total, to the dollar.
"""

from __future__ import annotations

import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY",
          "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"]
NUM = r"\(?[\d,]+\)?"
CUSIP_ROW = re.compile(r"^(912[0-9A-Z]{6})\s+(\d\d/\d\d/\d\d)\s+([\d,]+)\s*$")
TOTAL_UST = re.compile(r"^TOTAL U\.S\.? TREASURY SECURITIES(?: OWNED)?\s+([\d,]+)\s*$")
FIRST_ITEMISED = "2022-09"


def raw_text(pdf: Path) -> str:
    out = subprocess.run(["pdftotext", "-raw", str(pdf), "-"], capture_output=True, check=True)
    return out.stdout.decode("utf-8", "replace")


def num(s: str) -> int:
    neg = s.startswith("(")
    v = int(s.strip("()").replace(",", ""))
    return -v if neg else v


def report_dates(text: str, ym: str) -> list[str]:
    """Report dates named in section headings, e.g. 'SEPTEMBER 30, 2026'."""
    month = MONTHS[int(ym[5:]) - 1]
    found = re.findall(rf"AS OF ({month} \d{{1,2}}, {ym[:4]})", text)
    return sorted(set(found), key=lambda d: int(d.split()[1].rstrip(",")))


def parse_report(pdf: Path, ym: str) -> dict:
    """Treasuries owned at the last report date of the month, with checks."""
    text = raw_text(pdf)
    lines = [l.strip() for l in text.splitlines()]
    dates = report_dates(text, ym)
    if dates:
        last = dates[-1]
        start = next(i for i, l in enumerate(lines) if l.startswith("CIRCLE RESERVE FUND ASSETS AS OF " + last))
        end = next(i for i, l in enumerate(lines) if l.startswith("TOTAL USDC RESERVE ASSETS AS OF " + last))
        section = lines[start:end + 1]
        page = text[: text.find("CIRCLE RESERVE FUND ASSETS AS OF " + last)].count("\f") + 1
        report_date = last
    else:  # single-date reports (2022-09 to 2023-02): the whole document
        start = next(i for i, l in enumerate(lines) if re.match(r"U\.S\.? TREASURY SECURITIES", l))
        end = next(i for i, l in enumerate(lines) if l.startswith("TOTAL USDC RESERVE ASSETS"))
        section = lines[start:end + 1]
        page = text[: text.find(lines[start])].count("\f") + 1
        m = re.search(r"as of (\w+ \d{1,2}, \d{4}) at 11:59", text)
        report_date = m.group(1).upper() if m else ym
    rows = [num(m.group(3)) for l in section if (m := CUSIP_ROW.match(l))]
    totals = [num(m.group(1)) for l in section if (m := TOTAL_UST.match(l))]
    if not totals:
        raise ValueError(f"{pdf.name}: no TOTAL U.S. TREASURY SECURITIES line for {report_date}")
    # Rows are rounded to the dollar, so allow a rounding gap of a few dollars.
    if abs(sum(rows) - sum(totals)) > 5:
        raise ValueError(f"{pdf.name}: CUSIP rows {sum(rows):,} != totals {sum(totals):,}")
    return {
        "date": ym,
        "report_date": report_date.title(),
        "treasuries_usd": sum(totals),
        "treasuries_sections_usd": totals,
        "cusip_rows": len(rows),
        "rows_minus_total_usd": sum(rows) - sum(totals),
        "page": page,  # first page of the report date's section
    }


def nmfp3_treasury_debt(xml_path: Path) -> dict:
    """Circle Reserve Fund 'U.S. Treasury Debt' at value incl. sponsor support."""
    root = ET.parse(xml_path).getroot()
    loc = lambda e: e.tag.split("}")[-1]  # noqa: E731
    head = {loc(e): e.text for e in root.iter() if loc(e) in ("nameOfSeries", "reportDate")}
    ust = 0.0
    for s in root.iter():
        if loc(s) == "scheduleOfPortfolioSecuritiesInfo":
            d = {loc(e): e.text for e in s.iter()}
            if d.get("investmentCategory") == "U.S. Treasury Debt":
                ust += float(d.get("includingValueOfAnySponsorSupport") or 0)
    if head.get("nameOfSeries") != "Circle Reserve Fund":
        raise ValueError(f"{xml_path.name}: series is {head.get('nameOfSeries')}")
    return {"report_date": head["reportDate"], "fund_treasuries_usd": round(ust)}


def circle_series(raw: Path) -> list[dict]:
    out = []
    for pdf in sorted((raw / "circle").glob("usdc-*.pdf")):
        ym = pdf.stem[5:]
        if ym < FIRST_ITEMISED:
            out.append({"date": ym, "treasuries_usd": None,
                        "note": "report does not itemise Treasuries held directly"})
            continue
        out.append(parse_report(pdf, ym))
    return out


def nmfp3_series(raw: Path) -> dict[str, dict]:
    return {p.name[6:13]: nmfp3_treasury_debt(p) | {"file": p.name}
            for p in sorted((raw / "sec").glob("nmfp3-*.xml"))}
