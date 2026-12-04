# /// script
# requires-python = ">=3.12"
# dependencies = ["duckdb>=1.1"]
# ///
"""Step 2: clean sales and build repeat-sale pairs.

Rules fixed in PLAN.md / AIM.md before looking at results:
- category A only (the A+B variant after Oct 2013 is built separately for the break check);
- property types D/S/T/F (O dropped); flats = F, houses = D/S/T;
- the same home = normalised PAON + SAON + street + full postcode;
- consecutive sales of the same home; drop holds under 6 months (183 days),
  type changes and tenure (freehold/leasehold) changes;
- new-build first sales kept and flagged;
- trim pairs whose log return is more than 5 MADs (scaled 1.4826) from the median of
  their cell: postcode district x group x year of first sale x year of second sale
  (cells with < 20 pairs fall back to the postcode area);
- end at the last fully registered month (see cutoff() below).

Writes work/pairs.parquet, work/pairs_ab.parquet, work/cleaning.json.
"""

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import WORK, connect  # noqa: E402

PC_RE = r"^[A-Z]{1,2}[0-9][0-9A-Z]? [0-9][A-Z]{2}$"


def cutoff(con) -> tuple[str, list]:
    """Last fully registered month.

    Rule (fixed before looking): walking back from the latest month, the first month whose
    category-A count is at least 90% of the mean count of the same calendar month in the
    two previous years. Registration lag makes recent months fall short of that.
    """
    rows = con.execute(f"""
      SELECT date_trunc('month', date) m, count(*) n FROM '{(WORK / 'ppd.parquet').as_posix()}'
      WHERE ppd_cat='A' GROUP BY 1 ORDER BY 1
    """).fetchall()
    counts = {r[0]: r[1] for r in rows}
    months = sorted(counts)
    detail = []
    for m in reversed(months):
        prev = [counts.get(m.replace(year=m.year - k)) for k in (1, 2)]
        if None in prev:
            continue
        ratio = counts[m] / (sum(prev) / 2)
        detail.append((m.strftime("%Y-%m"), counts[m], round(ratio, 3)))
        if ratio >= 0.9:
            return m.strftime("%Y-%m"), detail
    raise SystemExit("no complete month found")


def build_pairs(con, cut: str, with_b: bool, out: Path) -> dict:
    stats: dict = {}
    cat = "(ppd_cat='A' OR (ppd_cat='B' AND date >= DATE '2013-10-01'))" if with_b else "ppd_cat='A'"
    ppd = (WORK / "ppd.parquet").as_posix()
    end = f"(DATE '{cut}-01' + INTERVAL 1 MONTH)"
    con.execute(f"""
      CREATE OR REPLACE TEMP TABLE s AS
      SELECT hash(paon, saon, street, postcode) AS addr, postcode, street, locality, town, date, price,
             ptype, duration, old_new
      FROM '{ppd}'
      WHERE {cat} AND date < {end} AND ptype IN ('D','S','T','F')
        AND regexp_matches(postcode, '{PC_RE}') AND paon <> '' AND price >= 1000
    """)
    stats["sales_used"] = con.execute("SELECT count(*) FROM s").fetchone()[0]
    con.execute("""
      CREATE OR REPLACE TEMP TABLE p AS
      SELECT * FROM (
        SELECT postcode, street, locality, town,
          lag(date) OVER w d1, date d2, lag(price) OVER w p1, price p2,
          lag(ptype) OVER w t1, ptype t2, lag(duration) OVER w u1, duration u2,
          lag(old_new) OVER w nb1
        FROM s WINDOW w AS (PARTITION BY addr ORDER BY date, price)
      ) WHERE d1 IS NOT NULL
    """)
    con.execute("DROP TABLE s")
    stats["pairs_raw"] = con.execute("SELECT count(*) FROM p").fetchone()[0]
    stats["drop_type_change"] = con.execute("SELECT count(*) FROM p WHERE t1<>t2").fetchone()[0]
    con.execute("DELETE FROM p WHERE t1<>t2")
    stats["drop_tenure_change"] = con.execute("SELECT count(*) FROM p WHERE u1<>u2").fetchone()[0]
    con.execute("DELETE FROM p WHERE u1<>u2")
    stats["drop_hold_under_6m"] = con.execute("SELECT count(*) FROM p WHERE d2 - d1 < 183").fetchone()[0]
    con.execute("DELETE FROM p WHERE d2 - d1 < 183")
    con.execute("""
      CREATE OR REPLACE TEMP TABLE q AS
      SELECT *, split_part(postcode, ' ', 1) AS district,
             regexp_extract(postcode, '^[A-Z]+') AS area,
             CASE WHEN t2='F' THEN 'flats' ELSE 'houses' END AS grp,
             ln(p2::DOUBLE / p1) AS y, year(d1) y1, year(d2) y2
      FROM p
    """)
    con.execute("DROP TABLE p")
    con.execute("""
      CREATE OR REPLACE TEMP TABLE cd AS
      SELECT district, grp, y1, y2, count(*) n, median(y) med, mad(y) mad FROM q GROUP BY ALL;
      CREATE OR REPLACE TEMP TABLE ca AS
      SELECT area, grp, y1, y2, median(y) med, mad(y) mad FROM q GROUP BY ALL;
    """)
    con.execute(f"""
      COPY (
        SELECT q.postcode, q.district, q.area, q.street, q.locality, q.town, q.grp, q.t2 AS ptype,
               q.d1, q.d2, q.p1, q.p2, q.y, (q.nb1='Y') AS newbuild
        FROM q
        JOIN cd USING (district, grp, y1, y2)
        JOIN ca USING (area, grp, y1, y2)
        WHERE abs(q.y - CASE WHEN cd.n >= 20 THEN cd.med ELSE ca.med END)
              <= 5 * 1.4826 * greatest(CASE WHEN cd.n >= 20 THEN cd.mad ELSE ca.mad END, 0.02)
      ) TO '{out.as_posix()}' (FORMAT parquet, COMPRESSION zstd)
    """)
    before = con.execute("SELECT count(*) FROM q").fetchone()[0]
    stats["pairs_after_filters"] = con.execute(f"SELECT count(*) FROM '{out.as_posix()}'").fetchone()[0]
    stats["drop_outlier_mad"] = before - stats["pairs_after_filters"]
    con.execute("DROP TABLE q")
    return stats


def onspd(con) -> None:
    from common import RAW
    src = next((RAW / "onspd").glob("ONSPD_*_UK.csv")).as_posix()
    con.execute(f"""
      COPY (SELECT pcds AS postcode, doterm, lad26cd AS lad, rgn26cd AS rgn, ctry26cd AS ctry,
                   CAST(lat AS DOUBLE) lat, CAST(long AS DOUBLE) lon
            FROM read_csv('{src}', header=true, all_varchar=true)
            WHERE ctry26cd IN ('E92000001','W92000004'))
      TO '{(WORK / 'onspd.parquet').as_posix()}' (FORMAT parquet)
    """)


def main() -> None:
    t0 = time.time()
    con = connect()
    onspd(con)
    ppd = (WORK / "ppd.parquet").as_posix()
    info: dict = {}
    r = con.execute(f"""
      SELECT count(*) total,
        count(*) FILTER (WHERE ppd_cat='A') cat_a,
        count(*) FILTER (WHERE ppd_cat='A' AND ptype='O') cat_a_type_o,
        count(*) FILTER (WHERE ppd_cat='A' AND ptype<>'O' AND NOT regexp_matches(postcode, '{PC_RE}')) bad_postcode,
        count(*) FILTER (WHERE ppd_cat='A' AND ptype<>'O' AND paon='') no_paon,
        count(*) FILTER (WHERE ppd_cat='B') cat_b,
        min(date), max(date)
      FROM '{ppd}'
    """).fetchone()
    info["rows_total"], info["rows_cat_a"], info["cat_a_type_o"], info["cat_a_bad_postcode"], \
        info["cat_a_no_paon"], info["rows_cat_b"] = r[:6]
    info["first_date"], info["last_date"] = str(r[6]), str(r[7])
    cut, detail = cutoff(con)
    info["cutoff_month"] = cut
    info["cutoff_detail"] = detail
    info["rows_after_cutoff_cat_a"] = con.execute(
        f"SELECT count(*) FROM '{ppd}' WHERE ppd_cat='A' AND date >= DATE '{cut}-01' + INTERVAL 1 MONTH").fetchone()[0]
    print("cutoff", cut, detail[:8])
    # Postcode recoding diagnostic (AIM: unverified whether old sales carry current postcodes).
    r = con.execute(f"""
      WITH a AS (SELECT paon, saon, street, town, count(DISTINCT postcode) npc
                 FROM '{ppd}' WHERE ppd_cat='A' AND paon<>'' AND street<>'' GROUP BY ALL)
      SELECT count(*), count(*) FILTER (WHERE npc > 1) FROM a
    """).fetchone()
    info["addresses_town_key"], info["addresses_with_more_than_one_postcode"] = r
    info["pairs_a"] = build_pairs(con, cut, False, WORK / "pairs.parquet")
    print(json.dumps(info["pairs_a"]))
    info["pairs_ab"] = build_pairs(con, cut, True, WORK / "pairs_ab.parquet")
    info["runtime_s"] = round(time.time() - t0)
    (WORK / "cleaning.json").write_text(json.dumps(info, indent=1, default=str))
    print(json.dumps(info, indent=1, default=str))


if __name__ == "__main__":
    main()
