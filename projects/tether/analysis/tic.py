"""TIC Table 3 (US Treasury securities held by foreign residents, all countries,
monthly from 2020-01, millions of dollars) and the region checks.

Columns used: for_treas_pos (total holdings), for_st_treas_pos (short-term
holdings: Treasury bills, reported by US custodians on TIC form BL-2).

Region membership comes from the TIC country-code list (fctry-nov2022.pdf):
"Latin America" (total code 39942) and "Caribbean" (total code 34401) are
separate regions. Anguilla, Barbados, Jamaica and Trinidad and Tobago carry
30xxx/31xxx/32xxx codes but are listed under Caribbean. El Salvador (31089)
is listed under Latin America and has no row in Table 3, so its holdings are
inside "Total Latin America" minus the listed Latin American countries, the
"Latin America, unlisted" remainder computed here. (Bolivia, Honduras,
Paraguay, Nicaragua, Belize, Guyana, Suriname, French Guiana and the Falklands
are in the same remainder.)
"""

from __future__ import annotations

import csv
from pathlib import Path

LATAM_TOTAL = 39942
CARIB_TOTAL = 34401
# Table 3 rows that belong to each region, per fctry-nov2022.pdf.
LATAM_LISTED = {30104: "Argentina", 30309: "Brazil", 30406: "Chile", 30503: "Colombia",
                30589: "Costa Rica", 31003: "Ecuador", 31208: "Guatemala", 31704: "Mexico",
                31887: "Panama", 32204: "Peru", 32603: "Uruguay", 32719: "Venezuela"}
CARIB_LISTED = {30155: "Barbados", 30228: "Anguilla", 31607: "Jamaica",
                32409: "Trinidad and Tobago", 35254: "Aruba", 35319: "Bahamas",
                35602: "Bermuda", 35807: "British Virgin Islands", 36137: "Cayman Islands",
                36188: "Curacao", 37303: "Saint Kitts and Nevis"}
BVI = 35807
EL_SALVADOR_CODE = 31089

# Not holders: region totals, memo lines, international organisations, sums.
NOT_A_COUNTRY = {16713, 16721, 19992, 34401, 39942, 49999, 59994, 69906, 69995,
                 72907, 76929, 79995, 99990, 99991, 99996}


def load_table3(path: Path) -> tuple[dict[int, str], dict[tuple[int, str], tuple[int | None, int | None]]]:
    """names[code], data[(code, 'YYYY-MM')] = (total, short_term) in $ millions."""
    names: dict[int, str] = {}
    data: dict[tuple[int, str], tuple[int | None, int | None]] = {}
    with path.open(encoding="latin-1") as f:
        for row in csv.reader(f, delimiter="\t"):
            if len(row) < 9 or not row[1].strip().isdigit() or not row[2][:2] == "20":
                continue
            code = int(row[1])
            names[code] = row[0].strip()
            to_int = lambda s: None if s.strip() in ("", "n.a.") else int(s)  # noqa: E731
            data[(code, row[2])] = (to_int(row[3]), to_int(row[8]))
    return names, data


def months(data) -> list[str]:
    return sorted({m for _, m in data})


def remainder(data, total_code: int, listed: dict[int, str], month: str, col: int) -> int:
    """Region total minus its listed countries (n.a. counted as 0)."""
    total = data[(total_code, month)][col]
    listed_sum = sum((data.get((c, month)) or (None, None))[col] or 0 for c in listed)
    return total - listed_sum


def check_regions(data) -> None:
    """Both remainders must be non-negative in every month and column: the
    membership above is consistent with the region totals."""
    for m in months(data):
        for col in (0, 1):
            for tot, listed in ((LATAM_TOTAL, LATAM_LISTED), (CARIB_TOTAL, CARIB_LISTED)):
                r = remainder(data, tot, listed, m, col)
                if r < 0:
                    raise ValueError(f"TIC {m}: remainder of {tot} is negative ({r})")


def countries(names, data, month: str) -> dict[str, tuple[int | None, int | None]]:
    """Individual countries (no totals, memos or IROs) for a month."""
    return {names[c]: data[(c, month)] for c in names
            if c not in NOT_A_COUNTRY and (c, month) in data}


def load_table5(path: Path) -> dict[str, dict[str, float]]:
    """Table 5 (major foreign holders, $ billions): {country: {month: value}}."""
    out: dict[str, dict[str, float]] = {}
    with path.open(encoding="latin-1") as f:
        rows = list(csv.reader(f, delimiter="\t"))
    head = next(r for r in rows if r and r[0] == "Country")
    for r in rows:
        if r and r[0] and r[0] != "Country" and len(r) > 2 and r[1].replace(".", "").isdigit():
            out[r[0].strip()] = {head[i]: float(r[i]) for i in range(1, len(head)) if head[i] and r[i]}
    return out


def reconcile_table5(names, data, t5) -> list[dict]:
    """Table 3 total holdings ($m) against Table 5 ($bn, one decimal) for the
    major holders, every month the two share. Differences above 0.05 bn plus
    rounding are reported."""
    by_name = {v: k for k, v in names.items()}
    out = []
    for country, series in t5.items():
        code = by_name.get(country)
        if code is None:
            continue
        for m, v in series.items():
            if (code, m) in data and data[(code, m)][0] is not None:
                diff = data[(code, m)][0] / 1000 - v
                if abs(diff) > 0.051:
                    out.append({"country": country, "month": m, "table3_bn": data[(code, m)][0] / 1000,
                                "table5_bn": v})
    return out


MON = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}


def load_mfh_history(path: Path) -> dict[str, dict[str, float]]:
    """mfhhis01.txt (MFH history, $ billions): yearly blocks of 12 months."""
    out: dict[str, dict[str, float]] = {}
    mons: list[str] = []
    cols: list[str] = []
    with path.open(encoding="latin-1") as f:
        for row in csv.reader(f, delimiter="\t"):
            cells = [c.strip() for c in row]
            if len(cells) > 2 and cells[1] in MON:
                mons = cells[1:]
            elif cells and cells[0] == "Country" and mons:
                cols = [f"{y}-{MON[m]:02d}" if m in MON and y.isdigit() else ""
                        for m, y in zip(mons, cells[1:])]
            elif cols and cells and cells[0] and len(cells) > 2:
                for key, v in zip(cols, cells[1:]):
                    try:
                        out.setdefault(cells[0], {})[key] = float(v)
                    except ValueError:
                        pass
    return {k: {m: v for m, v in s.items() if m} for k, s in out.items()}


# ---- the annual benchmark survey (SHL), June 2024 and June 2025 ----------
# Foreign Portfolio Holdings of U.S. Securities, Appendix Table A7: "Foreign
# Holdings of U.S. Treasury Securities, by Country and Type of Treasury
# Security", billions of dollars. Columns: Total, Total LT, Nominal, TIPS, FRN,
# Treasury ST Debt; empty cells are blank, so the last field is ST debt and
# the first is the total. "*" = more than zero but under $500 million.

SHL_FILES = {"2024-06": "shl2024r.pdf", "2025-06": "shl2025r.pdf"}
SHL_DATES = {"2024-06": "28 June 2024", "2025-06": "30 June 2025"}


def _shl_value(tok: str) -> float | None:
    """$bn; '*' (under $0.5bn) is returned as None with the flag kept by the caller."""
    tok = tok.replace(",", "")
    return None if tok == "*" else float(tok)


def shl_table_a7(pdf: Path, countries: list[str]) -> dict[str, dict]:
    """{country: {total, shortTerm, shortTermUnderHalf}} from Table A7 ($bn)."""
    import re
    import subprocess

    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True,
                          check=True).stdout.decode("utf-8", "replace")
    lines = text.splitlines()
    start = next(i for i, l in enumerate(lines) if "Table A7: Foreign Holdings of U.S. Treasury Securities" in l)
    end = next(i for i, l in enumerate(lines) if i > start and re.search(r"Table A8\b", l))
    out: dict[str, dict] = {}
    for line in lines[start:end]:
        for c in countries:
            m = re.match(rf"^{re.escape(c)}\s{{2,}}(\S.*)$", line)
            if m and c not in out:
                toks = m.group(1).split()
                st = _shl_value(toks[-1])
                out[c] = {"total": _shl_value(toks[0]), "shortTerm": st,
                          "shortTermUnderHalf": toks[-1] == "*"}
    missing = [c for c in countries if c not in out]
    if missing:
        raise ValueError(f"{pdf.name}: Table A7 has no row for {missing}")
    return out
