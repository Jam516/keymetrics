# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Day 5 (tether): derive what the page needs from data/raw/ into data/public/.

Run from the repo root: uv run projects/day-05-tether/build.py
(after uv run projects/day-05-tether/fetch.py). Needs pdftotext on PATH.

Writes, all in US$ billions unless a field says otherwise:
  race_bills.json          quarter-end frames 2020-03..2026-09: every country's
                           short-term Treasury holdings (TIC Table 3) plus
                           Tether and Circle, ranked (the hero race)
  ranking_latest.json      Sep 2026 ranking on both bases (bills, total), with
                           the sensitivity runs
  rows.json                top of the Sep 2026 bills ranking ({name, value}[])
  reconciliation.json      Tether's attested bills against the TIC lines it sits in,
                           quarterly, plus the monthly host-line series and the
                           two structural breaks (Jun 2024, Mar 2025)
  stablecoin_tbills.json   the reusable dataset: Tether quarterly and Circle
                           quarter-end directly held Treasuries, per-row report
                           URL and page, with sources and notes

Fails if any data/public file is over 200 KB, or the folder over the
chart-story budget (kit/cli/budgets.mjs).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"
PUBLIC = HERE / "data" / "public"
BUDGET_BYTES = 204800  # kit/cli/budgets.mjs, template "chart-story"
FILE_LIMIT = 200 * 1024

sys.dont_write_bytecode = True  # keep analysis/ free of __pycache__
sys.path.insert(0, str(HERE / "analysis"))
import circle  # noqa: E402
import tether  # noqa: E402
import tic  # noqa: E402

LATEST = "2026-09"
QUARTERS = [f"{y}-{m:02d}" for y in range(2020, 2027) for m in (3, 6, 9, 12) if f"{y}-{m:02d}" <= LATEST]
TETHER_NAME = "Tether"
CIRCLE_NAME = "Circle (USDC)"
RACE_KEEP = 15  # keep a country in the race file if it is ever in this top-N
# Tether sat in the British Virgin Islands line from Jun 2024 to Feb 2025 (see
# reconciliation.json): that part of BVI is removed before ranking.
BVI_STEP_FROM, BVI_STEP_TO = "2024-06", "2025-02"
BVI_BASE_MONTH = "2024-05"  # BVI short-term holdings the month before the step
BAHAMAS = 35319


def bn(millions: float | None) -> float | None:
    return None if millions is None else round(millions / 1000, 3)


def write(name: str, data: object) -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC / name).write_text(text + "\n", encoding="utf-8")


def load():
    names, data = tic.load_table3(RAW / "tic" / "slt_table3.txt")
    tic.check_regions(data)
    t5 = tic.load_table5(RAW / "tic" / "slt_table5.txt")
    hist = tic.load_mfh_history(RAW / "tic" / "mfhhis01.txt")
    if tic.reconcile_table5(names, data, t5):
        raise SystemExit("build.py: Table 3 and Table 5 disagree")
    hist_diffs = tic.reconcile_table5(names, data, {k: {m: v for m, v in s.items() if m >= "2020-01"}
                                                     for k, s in hist.items()})
    tether.verify(RAW)
    teth = {d: r["tbills"] / 1e9 for d, r in tether.TETHER.items()}
    circ_rows = circle.circle_series(RAW)
    circ = {r["date"]: r["treasuries_usd"] / 1e9 for r in circ_rows if r["treasuries_usd"]}
    return names, data, teth, circ, circ_rows, hist_diffs


def bvi_tether_part(data, q: str, teth: dict[str, float], col: int) -> float:
    """$bn of the BVI line attributed to Tether at month q (0 outside the step).
    Rule: from Jun 2024 to Feb 2025, the part of BVI's short-term holdings above
    its May 2024 level, capped at Tether's attested bills. Applied to the total
    column too (Tether's Treasuries are all bills)."""
    if not (BVI_STEP_FROM <= q <= BVI_STEP_TO) or q not in teth:
        return 0.0
    st_now = data[(tic.BVI, q)][1] / 1000
    st_base = data[(tic.BVI, BVI_BASE_MONTH)][1] / 1000
    return max(0.0, min(teth[q], st_now - st_base))


def ranking(names, data, q, teth, circ, col: int, adjust_bvi: bool = True):
    """Countries' holdings at q (column col: 1 bills, 0 total), BVI adjusted,
    plus Tether and Circle. Returns rows sorted with ranks, and Tether's and
    Circle's rank among countries alone."""
    rows = []
    for name, vals in tic.countries(names, data, q).items():
        v = vals[col]
        if v is None:
            continue
        v = v / 1000
        adj = 0.0
        if adjust_bvi and name == "British Virgin Islands":
            adj = bvi_tether_part(data, q, teth, col)
            v -= adj
        rows.append({"name": name, "value": round(v, 3), "kind": "country",
                     **({"tetherRemoved": round(adj, 3)} if adj else {})})
    countries_only = sorted(rows, key=lambda r: -r["value"])
    if q in teth:
        rows.append({"name": TETHER_NAME, "value": round(teth[q], 3), "kind": "tether"})
    if q in circ:
        rows.append({"name": CIRCLE_NAME, "value": round(circ[q], 3), "kind": "circle"})
    rows.sort(key=lambda r: -r["value"])
    for i, r in enumerate(rows, 1):
        r["rank"] = i

    def rank_among_countries(v):
        return 1 + sum(1 for r in countries_only if r["value"] > v) if v is not None else None
    return rows, {
        "tether": rank_among_countries(teth.get(q)),
        "circle": rank_among_countries(circ.get(q)),
        "combined": rank_among_countries((teth[q] + circ[q]) if q in teth and q in circ else None),
        "countries": len(countries_only),
    }


def build_race(names, data, teth, circ):
    frames, keep = [], set()
    for q in QUARTERS:
        rows, ranks = ranking(names, data, q, teth, circ, col=1)
        frames.append({"label": q, "rows": rows, "ranks": ranks})
        keep |= {r["name"] for r in rows if r["kind"] == "country" and r["rank"] <= RACE_KEEP}
    for f in frames:
        # also every country ranked above Tether or Circle in that frame, so a
        # pinned entity's rank in the race is its true rank among all countries
        cut = max([r["rank"] for r in f["rows"] if r["kind"] != "country"], default=0)
        f["rows"] = [r for r in f["rows"]
                     if r["kind"] != "country" or r["name"] in keep or r["rank"] < cut]
    return {
        "basis": "short-term (bills)",
        "unit": "US$ billion",
        "note": ("TIC Table 3 short-term holdings (for_st_treas_pos) at each quarter-end month, every individual "
                 "country; region totals, memo lines and international organisations excluded. Ranks are over all "
                 f"{frames[-1]['ranks']['countries']} countries plus Tether and Circle; the file keeps countries ever in "
                 f"the top {RACE_KEEP}, and in each frame every country ranked above Tether or Circle. Tether: directly held US T-bills from its quarterly assured reserves reports, from "
                 "Q2 2021 (no earlier figure). Circle: US Treasury securities owned in the Circle Reserve Fund and "
                 "outside it, from Q3 2022 (the first itemised report). British Virgin Islands Jun 2024 to Feb 2025: "
                 "Tether's part removed (field tetherRemoved). From Mar 2025 Tether sits in the unlisted remainder "
                 "of Latin America, which is not a country and is not in the race. Circle Internet Financial and "
                 "the Circle Reserve Fund are US residents: TIC counts their Treasuries as domestic, so Circle is a "
                 "comparison entry, not a foreign holder."),
        "frames": frames,
    }


def build_ranking(names, data, teth, circ):
    out = {"date": LATEST, "unit": "US$ billion"}
    for col, key in ((1, "bills"), (0, "total")):
        rows, ranks = ranking(names, data, LATEST, teth, circ, col)
        out[key] = {"ranks": ranks, "rows": rows}
    # How Tether reached 2nd: its rank and the countries ahead of it at each
    # quarter-end from Mar 2025 (no BVI adjustment applies from then).
    hist = []
    for q in QUARTERS:
        if q < "2025-03":
            continue
        rows, ranks = ranking(names, data, q, teth, circ, col=1)
        t = next(r for r in rows if r["kind"] == "tether")
        hist.append({"date": q, "tetherRank": ranks["tether"], "tetherBills": t["value"],
                     "ahead": [{"name": r["name"], "value": r["value"]} for r in rows
                               if r["kind"] == "country" and r["value"] > t["value"]]})
    out["rankHistory"] = hist
    # Sensitivity: count the Latin America remainder (which contains Tether) as
    # if it were a country. Tether is then counted twice.
    la_st = tic.remainder(data, tic.LATAM_TOTAL, tic.LATAM_LISTED, LATEST, 1) / 1000
    cs = sorted([(v[1] or 0) / 1000 for v in tic.countries(names, data, LATEST).values()] + [la_st], reverse=True)
    out["sensitivity"] = {
        "latamUnlistedBills": round(la_st, 3),
        "tetherRankBillsIfLatamRemainderRankedAsCountry": 1 + sum(1 for v in cs if v > teth[LATEST]),
        "latamRemainderMinusTetherBills": round(la_st - teth[LATEST], 3),
        "note": ("The unlisted Latin America remainder is not a country and is not ranked. Ranking it as one "
                 "would count Tether twice; even so Tether's rank on bills is unchanged. Subtracting Tether's bills "
                 "from it leaves a negative number, so not all of Tether's bills are recorded there."),
    }
    return out


def build_reconciliation(names, data, teth):
    months = tic.months(data)
    monthly = []
    for m in months:
        monthly.append({
            "date": m,
            "bviBills": bn(data[(tic.BVI, m)][1]),
            "latamUnlistedBills": bn(tic.remainder(data, tic.LATAM_TOTAL, tic.LATAM_LISTED, m, 1)),
            "latamTotalBills": bn(data[(tic.LATAM_TOTAL, m)][1]),
        })
    quarterly = []
    for q, r in tether.TETHER.items():
        b = data[(tic.BVI, q)][1] / 1000
        bah = data[(BAHAMAS, q)][1] / 1000
        la = tic.remainder(data, tic.LATAM_TOTAL, tic.LATAM_LISTED, q, 1) / 1000
        host = "British Virgin Islands" if q < "2025-03" else "Latin America, unlisted"
        host_v = b if q < "2025-03" else la
        quarterly.append({
            "date": q, "tetherBills": round(r["tbills"] / 1e9, 3), "bviBills": round(b, 3),
            "bahamasBills": round(bah, 3), "latamUnlistedBills": round(la, 3), "hostLine": host, "hostBills": round(host_v, 3),
            "hostToTether": round(host_v / (r["tbills"] / 1e9), 3),
        })

    def step(a, b, code=None, la=False):
        f = (lambda m: tic.remainder(data, tic.LATAM_TOTAL, tic.LATAM_LISTED, m, 1)) if la else \
            (lambda m: data[(code, m)][1])
        return round((f(b) - f(a)) / 1000, 3)
    breaks = {
        "2024-06": {
            "bviBillsChange": step("2024-05", "2024-06", tic.BVI),
            "bahamasBillsChange": step("2024-05", "2024-06", BAHAMAS),
            "allCountriesBillsChange": step("2024-05", "2024-06", 69995),
            "tetherBillsChangeQ1toQ2": round((tether.TETHER["2024-06"]["tbills"] - tether.TETHER["2024-03"]["tbills"]) / 1e9, 3),
            "note": ("BVI short-term holdings rose by about $49.5bn in one month with no matching fall in any other "
                     "country line (foreign short-term holdings as a whole rose by about $84bn); Tether's bills rose "
                     "about $6.9bn over the whole quarter. This looks like holdings entering the foreign data (a change "
                     "in what a US custodian reports as foreign-held, or a new reporter), not new buying. The June "
                     "2024 annual survey (SHL, Table A7, see benchmark) counts only $22bn of BVI short-term "
                     "Treasuries against the monthly line's $70.9bn, so the survey does not confirm the step. Before "
                     "Jun 2024 the BVI line held $4.5-22bn of bills while Tether reported $15-74bn; in 2021-22 the "
                     "Bahamas line moved with Tether's bills instead (see bahamasSteps)."),
        },
        "2025-03": {
            "bviBillsChange": step("2025-02", "2025-03", tic.BVI),
            "latamTotalBillsChange": step("2025-02", "2025-03", tic.LATAM_TOTAL),
            "latamUnlistedBillsChange": step("2025-02", "2025-03", la=True),
            "note": ("The month after Tether announced its move to El Salvador, BVI short-term holdings fell and the "
                     "unlisted Latin America remainder (which contains El Salvador, TIC code 31089) rose by almost the "
                     "same amount. Tether's reserves reports name Tether International Limited (BVI) up to Dec 2024 "
                     "and Tether International, S.A. de C.V. (El Salvador) from Mar 2025."),
        },
    }
    # The Bahamas line, 2021-2023: quarter-on-quarter changes against Tether's.
    tq = list(tether.TETHER)
    bahamas_steps = []
    for a, b in zip(tq, tq[1:]):
        if b > "2023-06":
            break
        bahamas_steps.append({
            "date": b,
            "bahamasBillsChange": step(a, b, BAHAMAS),
            "tetherBillsChange": round((tether.TETHER[b]["tbills"] - tether.TETHER[a]["tbills"]) / 1e9, 3),
        })
    # The annual benchmark survey (SHL, Table A7) against the monthly lines at the same month.
    benchmark = {}
    for d, f in tic.SHL_FILES.items():
        a7 = tic.shl_table_a7(RAW / "tic" / f, ["El Salvador", "British Virgin Islands", "Bahamas"])
        benchmark[d] = {
            "surveyDate": tic.SHL_DATES[d],
            "file": f,
            "shortTermBn": {k: v["shortTerm"] for k, v in a7.items()},
            "shortTermUnderHalfBn": [k for k, v in a7.items() if v["shortTermUnderHalf"]],
            "monthly": {"British Virgin Islands": bn(data[(tic.BVI, d)][1]),
                        "Bahamas": bn(data[(BAHAMAS, d)][1]),
                        "Latin America, unlisted": bn(tic.remainder(data, tic.LATAM_TOTAL, tic.LATAM_LISTED, d, 1))},
            "tetherBills": round(tether.TETHER[d]["tbills"] / 1e9, 3),
        }
    return {"unit": "US$ billion", "quarterly": quarterly, "monthly": monthly, "breaks": breaks,
            "bahamasSteps": bahamas_steps, "benchmark": benchmark,
            "benchmarkNote": ("Annual survey of foreign portfolio holdings (SHL), Appendix Table A7, Treasury ST "
                              "debt, $ billions rounded by the Treasury; '*' (more than zero, under $0.5bn) is null "
                              "and listed in shortTermUnderHalfBn. The survey reports by country, El Salvador "
                              "included; the monthly lines are TIC Table 3 at the same month-end."),
            "rule": ("Host line: British Virgin Islands until Feb 2025, then Total Latin America minus the 12 Latin "
                     "American countries TIC lists separately (El Salvador is not one of them). Before ranking, "
                     "Tether's part is removed from BVI only for Jun 2024 to Feb 2025, as a sensitivity: the "
                     "monthly BVI step is not confirmed by the June 2024 survey, and the removal changes no Sep 2026 "
                     "rank; from Mar 2025 the remainder is not ranked; before Jun 2024 nothing is removed.")}


def build_dataset(teth, circ_rows, hist_diffs):
    manifest = json.loads((RAW / "manifest.json").read_text(encoding="utf-8"))
    url = lambda rel: manifest[rel]["url"]  # noqa: E731
    nm = circle.nmfp3_series(RAW)
    t_rows = []
    for q, r in tether.TETHER.items():
        t_rows.append({
            "date": q, "tbills": r["tbills"], "overnightReverseRepo": r["on_rrp"],
            "termReverseRepo": r["term_rrp"], "moneyMarketFunds": r["mmf"],
            "tbillsPlusOvernightRepo": r["tbills"] + (r["on_rrp"] or 0),
            "report": url("tether/" + r["file"]), "page": r["page"],
            **({"totalReserves": r["total_reserves"]} if r.get("total_reserves") else {}),
        })
    c_rows = []
    for r in circ_rows:
        row = {"date": r["date"], "treasuries": r["treasuries_usd"],
               "report": url(f"circle/usdc-{r['date']}.pdf")}
        if r["treasuries_usd"]:
            row |= {"reportDate": r["report_date"], "firstPage": r["page"],
                    "inCircleReserveFund": r["treasuries_sections_usd"][0],
                    "outsideFund": sum(r["treasuries_sections_usd"][1:])}
            if r["date"] in nm:
                row["nmfp3FundTreasuries"] = nm[r["date"]]["fund_treasuries_usd"]
                row["nmfp3"] = url("sec/" + nm[r["date"]]["file"])
        else:
            row["note"] = r["note"]
        c_rows.append(row)
    return {
        "title": "Stablecoin issuers' directly held US Treasuries, quarter-ends 2020-2026",
        "unit": "US$ (whole dollars)",
        "retrieved": manifest["tic/slt_table3.txt"]["retrieved"],
        "tether": t_rows,
        "circle": c_rows,
        "notes": [
            "Tether: 'U.S. Treasury Bills' line of each quarterly reserves report with the independent "
            "accountant's assurance opinion (Moore Cayman Jun-Sep 2021, MHA Cayman Dec 2021-Mar 2022, BDO from "
            "Jun 2022; all reasonable-assurance opinions under ISAE 3000 (Revised) on one day's figures, not audits), "
            "https://tether.to/en/transparency/. Figures read by hand and checked: each appears on the stated "
            "PDF page, and the cash-and-equivalents components add to the report's subtotal to the dollar.",
            "Tether's Feb and Mar 2021 reports give no Treasury bill figure in their text; no 2020 report is "
            "published. The series starts 30 Jun 2021.",
            "totalReserves (Sep 2026 only): 'Total Assets', the reserves backing the tokens, same page.",
            "Reverse repos and money market fund shares are not Treasuries owned: they are listed separately and "
            "never added to tbills. tbillsPlusOvernightRepo is Tether's own 'direct and indirect' measure.",
            "Circle: 'TOTAL U.S. TREASURY SECURITIES' in the Circle Reserve Fund section plus the same line for "
            "Treasuries held outside the fund, at the report date closest to month-end, from Circle's monthly "
            "USDC examination reports, https://www.circle.com/transparency. CUSIP rows add to the totals (to "
            "within $5 of rounding). Treasury repurchase agreements and cash are excluded.",
            "Circle reports before Sep 2022 do not itemise Treasuries (Sep 2021 to Jun 2022 give one total of cash "
            "and short-dated US government obligations; Jun 2021 gives rounded categories, with bills under 90 "
            "days inside 'cash & cash equivalents').",
            "nmfp3FundTreasuries: 'U.S. Treasury Debt' in the Circle Reserve Fund's SEC Form N-MFP3 for the same "
            "month-end (BlackRock Funds, series S000077205), an independent check on the in-fund figure; filings "
            "start Jun 2024.",
            f"TIC Table 3 against the Major Foreign Holders history (mfhhis01.txt), 2020-2025: "
            f"{len(hist_diffs)} of the country-months differ by more than $0.05bn, all from later revisions "
            "(largest $1.5bn).",
        ],
    }


def build() -> None:
    if not RAW.exists() or not any(RAW.iterdir()):
        raise SystemExit("build.py: data/raw/ is empty; run fetch.py first.")
    names, data, teth, circ, circ_rows, hist_diffs = load()
    race = build_race(names, data, teth, circ)
    rank = build_ranking(names, data, teth, circ)
    write("race_bills.json", race)
    write("ranking_latest.json", rank)
    write("rows.json", [{"name": r["name"], "value": round(r["value"], 1)}
                        for r in rank["bills"]["rows"][:12]])
    write("reconciliation.json", build_reconciliation(names, data, teth))
    write("stablecoin_tbills.json", build_dataset(teth, circ_rows, hist_diffs))
    r = rank["bills"]["ranks"], rank["total"]["ranks"]
    print(f"build.py: Tether {LATEST}: bills rank {r[0]['tether']}, total rank {r[1]['tether']}; "
          f"Tether+Circle bills rank {r[0]['combined']}, total rank {r[1]['combined']}")


def check_budget() -> None:
    files = [f for f in PUBLIC.rglob("*") if f.is_file()]
    for f in files:
        print(f"build.py: {f.name} {f.stat().st_size / 1024:.1f} KB")
        if f.stat().st_size > FILE_LIMIT:
            raise SystemExit(f"build.py: {f.name} is over {FILE_LIMIT} bytes")
    total = sum(f.stat().st_size for f in files)
    print(f"build.py: data/public/ is {total / 1024:.1f} KB of {BUDGET_BYTES / 1024:.0f} KB")
    if total > BUDGET_BYTES:
        raise SystemExit(f"build.py: data/public/ is over budget ({total} > {BUDGET_BYTES} bytes)")


if __name__ == "__main__":
    build()
    check_budget()
