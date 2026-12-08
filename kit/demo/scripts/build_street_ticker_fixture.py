"""
Test fixture for the Lookup template's remote mode: three postcode-district
files in the street-ticker district shape, built from real public data.

    uv run --with duckdb --with numpy kit/demo/scripts/build_street_ticker_fixture.py \
        <pp-complete.csv> <ONSPD_NOV_2026_UK.csv>

Writes kit/demo/street-ticker/v1/districts/<district>.json (plain JSON; the
reader also takes gzip bytes) and kit/demo/street-ticker/v1/manifest.json.

THIS IS A FIXTURE, NOT DAY 2's INDEX. It exists to exercise the kit
(partition files, the same-origin data route, on-demand result pages, the
index-with-band chart). Every number comes from the sources below, but the
method is deliberately simple and is labelled as such wherever it is shown:

- HM Land Registry Price Paid Data, complete file (OGL v3.0), category A,
  property types D/S/T (houses) and F (flats), sales 1995-2025 (full years).
- Repeat-sale pairs: consecutive sales of the same address (SAON + PAON +
  street + town) with the same property type and tenure, held >= 182 days,
  in different years; pairs beyond 5 median absolute deviations of their
  (group, first year, second year) log return nationally are dropped.
- District, local-authority (Price Paid "district" field) and England and
  Wales indices: Bailey-Muth-Nourse annual repeat-sales regression (OLS of log
  price ratios on year dummies, 1995 = 100). No Case-Shiller weights.
- Street lines: the district index times exp(deviation), the deviation a
  ridge regression of the street's pairs on year dummies after removing the
  district's change (prior sd 0.15 on the log level; fixed, not estimated).
  The 80% band is +-1.2816 posterior sd of the deviation only.
- Only a handful of streets per district are kept (the ones with most pairs),
  so the files stay small; `postcodes` covers those streets only.
- lat/lon: mean ONSPD (Nov 2026) lat/long of the street's postcodes; the
  district's local authority code: the most common ONSPD lad26cd among its
  live postcodes.
"""

import json
import re
import sys
from pathlib import Path

import duckdb
import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "street-ticker" / "v1"
RAW = HERE.parent / ".raw"

DISTRICTS = ["E8", "LS6", "CF10"]
STREETS_PER_DISTRICT = 4
MUST = {"E8": ["MARE STREET"]}
FIRST, LAST = 1995, 2025
YEARS = list(range(FIRST, LAST + 1))
PERIODS = [str(y) for y in YEARS]
MIN_PAIRS = 10
PRIOR_SD = 0.15
Z80 = 1.2816


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def title(s: str) -> str:
    return " ".join(w.capitalize() for w in s.split())


def normal_eq(cells):
    """X'X and X'y (base year dropped) plus sum r^2 and n, from (y0, y1, n, sr, srr) cells."""
    t = len(YEARS)
    a = np.zeros((t, t))
    b = np.zeros(t)
    syy = 0.0
    n_all = 0
    for y0, y1, n, sr, srr in cells:
        i, j = y0 - FIRST, y1 - FIRST
        a[j, j] += n
        a[i, i] += n
        a[i, j] -= n
        a[j, i] -= n
        b[j] += sr
        b[i] -= sr
        syy += srr
        n_all += n
    return a[1:, 1:], b[1:], syy, n_all


def bmn(cells):
    """Annual BMN log index (len YEARS, 1995 = 0) and residual variance."""
    a, b, syy, n = normal_eq(cells)
    beta = np.linalg.solve(a, b)
    ssr = syy - 2 * beta @ b + beta @ a @ beta
    s2 = ssr / max(n - len(beta), 1)
    return np.concatenate([[0.0], beta]), s2, n


def street_fit(cells, s2):
    """Ridge deviation from the district (cells already net of the district change)."""
    a, b, _, n = normal_eq(cells)
    lam = s2 / PRIOR_SD**2
    m = a + lam * np.eye(len(b))
    dev = np.linalg.solve(m, b)
    cov = s2 * np.linalg.inv(m)
    sd = np.sqrt(np.diag(cov))
    return np.concatenate([[0.0], dev]), np.concatenate([[0.0], sd]), n


def r1(v):
    return None if v is None else round(float(v), 1)


def r4(v):
    return round(float(v), 4)


def annualised(ix, i0, i1):
    total = ix[i1] / ix[i0] - 1
    return total, (1 + total) ** (1 / (i1 - i0)) - 1


def main(pp: str, onspd: str):
    RAW.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    con.execute(f"SET temp_directory='{(RAW / 'duck_tmp').as_posix()}'")
    pairs_file = RAW / "street-ticker-pairs.parquet"
    if not pairs_file.exists():
        print("reading Price Paid and pairing sales (slow, once)")
        con.execute(
            f"""
            CREATE TEMP TABLE s AS
            SELECT price::DOUBLE AS p, CAST(date AS DATE) AS d, postcode AS pc, type, dur,
                   coalesce(saon, '') AS saon, coalesce(paon, '') AS paon,
                   coalesce(street, '') AS street, coalesce(town, '') AS town, la
            FROM read_csv('{Path(pp).as_posix()}', header = false, quote = '"',
                columns = {{'id': 'VARCHAR', 'price': 'BIGINT', 'date': 'VARCHAR', 'postcode': 'VARCHAR',
                           'type': 'VARCHAR', 'oldnew': 'VARCHAR', 'dur': 'VARCHAR', 'paon': 'VARCHAR',
                           'saon': 'VARCHAR', 'street': 'VARCHAR', 'locality': 'VARCHAR', 'town': 'VARCHAR',
                           'la': 'VARCHAR', 'county': 'VARCHAR', 'cat': 'VARCHAR', 'rec': 'VARCHAR'}})
            WHERE cat = 'A' AND type IN ('D', 'S', 'T', 'F') AND postcode IS NOT NULL AND postcode <> ''
              AND price > 0 AND year(CAST(date AS DATE)) BETWEEN {FIRST} AND {LAST}
            """
        )
        con.execute(
            f"""
            COPY (
              WITH t AS (
                SELECT *, lag(p) OVER w AS p0, lag(d) OVER w AS d0, lag(type) OVER w AS type0,
                       lag(dur) OVER w AS dur0
                FROM s WINDOW w AS (PARTITION BY saon, paon, street, town ORDER BY d)
              )
              SELECT CASE WHEN type = 'F' THEN 'flats' ELSE 'houses' END AS grp,
                     year(d0)::INT AS y0, year(d)::INT AS y1, ln(p / p0) AS r,
                     pc, split_part(pc, ' ', 1) AS district, street, la
              FROM t
              WHERE p0 IS NOT NULL AND type = type0 AND dur = dur0
                AND date_diff('day', d0, d) >= 182 AND year(d) > year(d0)
            ) TO '{pairs_file.as_posix()}' (FORMAT parquet)
            """
        )
        con.execute(
            f"""
            COPY (SELECT DISTINCT split_part(pc, ' ', 1) AS district, pc, street, la, town FROM s
                  WHERE split_part(pc, ' ', 1) IN ({','.join(f"'{d}'" for d in DISTRICTS)}))
            TO '{(RAW / 'street-ticker-postcodes.parquet').as_posix()}' (FORMAT parquet)
            """
        )
    con.execute(
        f"""
        CREATE TEMP TABLE pairs AS
        WITH p AS (SELECT * FROM '{pairs_file.as_posix()}'),
        m AS (SELECT grp, y0, y1, median(r) AS med, mad(r) AS mad FROM p GROUP BY ALL)
        SELECT p.* FROM p JOIN m USING (grp, y0, y1)
        WHERE m.mad = 0 OR abs(p.r - m.med) <= 5 * m.mad
        """
    )
    n_pairs = con.execute("SELECT count(*) FROM pairs").fetchone()[0]
    print(f"pairs after trim: {n_pairs:,}")

    def cells(where: str, grp: str):
        return con.execute(
            f"SELECT y0, y1, count(*), sum(r), sum(r * r) FROM pairs WHERE grp = ? AND {where} GROUP BY ALL",
            [grp],
        ).fetchall()

    national = {}
    for grp in ("houses", "flats"):
        ix, _, n = bmn(cells("TRUE", grp))
        national[grp] = np.exp(ix) * 100
        print(f"E&W {grp}: {n:,} pairs, {PERIODS[-1]} = {national[grp][-1]:.1f}")

    onspd_rows = con.execute(
        f"""
        SELECT pcds, lad26cd, lat, long, doterm FROM read_csv('{Path(onspd).as_posix()}', header = true, all_varchar = true)
        WHERE split_part(pcds, ' ', 1) IN ({','.join(f"'{d}'" for d in DISTRICTS)})
        """
    ).fetchall()
    geo = {r[0]: (float(r[2]), float(r[3])) for r in onspd_rows if r[2] and r[3] and float(r[2]) < 90}
    pc_rows = con.execute(f"SELECT district, pc, street, la, town FROM '{(RAW / 'street-ticker-postcodes.parquet').as_posix()}'").fetchall()

    manifest = {"version": "fixture-1", "built": None, "districts": {}}
    (OUT / "districts").mkdir(parents=True, exist_ok=True)
    for district in DISTRICTS:
        lads = [r[1] for r in onspd_rows if r[0].split(" ")[0] == district and not r[4]]
        la_code = max(set(lads), key=lads.count)
        las = [r[3] for r in pc_rows if r[0] == district]
        la_name = max(set(las), key=las.count)

        d_ix, d_s2, la_ix = {}, {}, {}
        for grp in ("houses", "flats"):
            try:
                ix, s2, _ = bmn(cells(f"district = '{district}'", grp))
                d_ix[grp], d_s2[grp] = ix, s2
            except np.linalg.LinAlgError:
                d_ix[grp] = None
            try:
                ix, _, _ = bmn(cells(f"la = '{la_name.replace(chr(39), chr(39) * 2)}'", grp))
                la_ix[grp] = np.exp(ix) * 100
            except np.linalg.LinAlgError:
                la_ix[grp] = None

        counts = con.execute(
            "SELECT street, grp, count(*) FROM pairs WHERE district = ? AND street <> '' GROUP BY ALL",
            [district],
        ).fetchall()
        by_street: dict[str, int] = {}
        for street, grp, n in counts:
            if n >= MIN_PAIRS and d_ix.get(grp) is not None:
                by_street[street] = by_street.get(street, 0) + n
        chosen = [s for s in MUST.get(district, []) if s in by_street]
        chosen += [s for s, _ in sorted(by_street.items(), key=lambda kv: (-kv[1], kv[0])) if s not in chosen]
        chosen = chosen[:STREETS_PER_DISTRICT]

        streets = []
        postcodes: dict[str, list[str]] = {}
        for street in chosen:
            key = f"{district.lower()}-{slug(street)}"
            pcs = sorted({r[1] for r in pc_rows if r[0] == district and r[2] == street})
            for pc in pcs:
                postcodes.setdefault(pc, []).append(key)
            pts = [geo[pc] for pc in pcs if pc in geo]
            tws = [r[4] for r in pc_rows if r[0] == district and r[2] == street]
            town = max(set(tws), key=tws.count) if tws else ""
            types = {}
            for grp in ("flats", "houses"):
                if d_ix.get(grp) is None:
                    continue
                dix = d_ix[grp]
                rows = con.execute(
                    "SELECT y0, y1, r FROM pairs WHERE district = ? AND street = ? AND grp = ?",
                    [district, street, grp],
                ).fetchall()
                if len(rows) < MIN_PAIRS:
                    continue
                net: dict[tuple[int, int], list[float]] = {}
                for y0, y1, r in rows:
                    net.setdefault((y0, y1), []).append(r - (dix[y1 - FIRST] - dix[y0 - FIRST]))
                c = [(y0, y1, len(v), sum(v), sum(x * x for x in v)) for (y0, y1), v in net.items()]
                dev, sd, n = street_fit(c, d_s2[grp])
                first = min(y0 for y0, _, _ in rows) - FIRST
                last = len(YEARS) - 1
                log = dix + dev
                ix = np.exp(log) * 100
                lo = np.exp(log - Z80 * sd) * 100
                hi = np.exp(log + Z80 * sd) * 100
                d100 = np.exp(dix) * 100
                total, ann = annualised(ix, first, last)
                _, d_ann = annualised(d100, first, last)
                la_series = la_ix.get(grp)
                la_ann = annualised(la_series, first, last)[1] if la_series is not None else None
                mask = lambda arr: [None if i < first else r1(v) for i, v in enumerate(arr)]  # noqa: E731
                types[grp] = {
                    "pairs": n,
                    "index": mask(ix),
                    "lo": mask(lo),
                    "hi": mask(hi),
                    "total_return": r4(total),
                    "annualised": r4(ann),
                    "excess_vs_district": r4(ann - d_ann),
                    "excess_vs_la": None if la_ann is None else r4(ann - la_ann),
                    "span": [PERIODS[first], PERIODS[last]],
                }
            if not types:
                continue
            streets.append(
                {
                    "key": key,
                    "street": street,
                    "town": town,
                    "lat": round(sum(p[0] for p in pts) / len(pts), 5) if pts else None,
                    "lon": round(sum(p[1] for p in pts) / len(pts), 5) if pts else None,
                    "types": types,
                }
            )

        doc = {
            "fixture": "Kit test fixture, not street-ticker's index: simple BMN repeat-sales indices and a ridge street deviation (kit/demo/scripts/build_street_ticker_fixture.py). Only a few streets per district.",
            "district": district,
            "la": {"code": la_code, "name": title(la_name)},
            "base": PERIODS[0],
            "periods": PERIODS,
            "district_index": {g: None if d_ix[g] is None else [r1(v) for v in np.exp(d_ix[g]) * 100] for g in ("houses", "flats")},
            "la_index": {g: None if la_ix[g] is None else [r1(v) for v in la_ix[g]] for g in ("houses", "flats")},
            "national_index": {g: [r1(v) for v in national[g]] for g in ("houses", "flats")},
            "postcodes": dict(sorted(postcodes.items())),
            "streets": streets,
        }
        text = json.dumps(doc, separators=(",", ":"))
        path = OUT / "districts" / f"{district.lower()}.json"
        path.write_text(text, encoding="utf-8")
        manifest["districts"][district.lower()] = {"streets": len(streets), "bytes": len(text)}
        print(f"{district}: {len(streets)} streets ({', '.join(s['street'] for s in streets)}), {len(text):,} bytes")
        assert len(text) < 40_000, "fixture district file too big"

    manifest["built"] = "2026-12-04"
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
