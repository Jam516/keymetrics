# /// script
# requires-python = ">=3.12"
# dependencies = ["duckdb>=1.1", "numpy>=2.0", "scipy>=1.13"]
# ///
"""Day 2 (street-ticker): repeat-sales indices for every street, district, LA and E&W.

Run from the repo root: uv run projects/day-02-street-ticker/build.py

Steps (analysis/): 01_load.py (CSV -> parquet), 02_pairs.py (cleaning, pairs; both run
here if their outputs are missing), then this file: Case-Shiller indices
(analysis/model.py), street indices, the checks (UK HPI reconciliation, 2025-26
holdout, Oct 2013 category B break, new-build pairs), and the outputs:

- data/raw/r2/v1/districts/<district>.json (gzip bytes) + data/raw/r2/v1/manifest.json
  (uploaded to R2 by upload.py; shape in day 0/step6-interfaces.md);
- data/public/{cpi,leaderboard,national,summary,districts}.json (committed, each < 200 KB).
"""

from __future__ import annotations

import gzip
import json
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "analysis"))
from common import FIRST_YEAR, PUBLIC, R2DIR, RAW, VERSION, WORK, connect  # noqa: E402
from model import Z80, cs_fit, overlaps, street_fit  # noqa: E402

FILE_LIMIT = 200 * 1024
BUDGET_BYTES = 1048576  # kit/cli/budgets.mjs, template "lookup"
MIN_PAIRS_STREET = 10
MIN_PAIRS_DISTRICT = 30
SOURCE_LAST_MODIFIED = "2026-11-27"
CLUSTER_KM = 1.0
NEIGHBOUR_KM = 0.4
REDEV_MIN = 3  # new-build sales in the pair's postcode between its two sales
GROUPS = ["houses", "flats"]
REGIONS = {
    "E12000001": "North East", "E12000002": "North West", "E12000003": "Yorkshire and The Humber",
    "E12000004": "East Midlands", "E12000005": "West Midlands", "E12000006": "East of England",
    "E12000007": "London", "E12000008": "South East", "E12000009": "South West", "W99999999": "Wales",
}
SAMPLE_LAS = ["E09000012", "E09000033", "E08000035", "E08000025", "E08000003", "E06000023",
              "E06000043", "E07000178", "E06000018", "W06000015", "E06000052", "E08000021"]
ENCODING = ("streets[].types.<type>: start = index into periods of the street's first period; "
            "index[0] is the value at periods[start] (whole points, base 100) and index[i] the change from "
            "index[i-1]; band likewise (80% interval log half-width x 1000); value = cumulative sum; "
            "lo = value * exp(-band / 1000), hi = value * exp(band / 1000)")
T0 = time.time()


def log(msg: str) -> None:
    print(f"[{time.time() - T0:6.0f}s] {msg}", flush=True)


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def r1(x) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), 1)


def r4(x) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), 4)


# ---------------------------------------------------------------- inputs

def ensure_steps() -> None:
    for script, out in (("01_load.py", "ppd.parquet"), ("02_pairs.py", "pairs.parquet")):
        if not (WORK / out).exists():
            log(f"running analysis/{script}")
            subprocess.run(["uv", "run", str(HERE / "analysis" / script)], check=True)


def load(con):
    pairs = (WORK / "pairs.parquet").as_posix()
    ons = (WORK / "onspd.parquet").as_posix()
    con.execute(f"""
      CREATE TABLE pr AS
      SELECT row_number() OVER () AS pid, p.*, o.lad, o.rgn, o.lat, o.lon
      FROM '{pairs}' p LEFT JOIN (SELECT * FROM '{ons}' WHERE lat < 90) o USING (postcode)
    """)
    # Redevelopment marker: category A new-build sales in the pair's own postcode strictly between
    # its two sales (a burst of new homes in an existing postcode usually means demolition and
    # rebuild or conversion, so the later home may not be the earlier one).
    con.execute(f"""
      CREATE TABLE nbspan AS
      SELECT pr.pid, count(*) n FROM pr JOIN (
        SELECT postcode, date FROM '{(WORK / 'ppd.parquet').as_posix()}'
        WHERE ppd_cat = 'A' AND old_new = 'Y' AND ptype IN ('D','S','T','F')) nb
      ON nb.postcode = pr.postcode AND nb.date > pr.d1 AND nb.date < pr.d2
      GROUP BY pr.pid
    """)
    con.execute("""
      CREATE TABLE dmaj AS
      SELECT district, arg_max(lad, n) lad, arg_max(rgn, n) rgn FROM (
        SELECT district, lad, rgn, count(*) n FROM pr WHERE lad IS NOT NULL GROUP BY ALL) GROUP BY district;
      UPDATE pr SET lad = dmaj.lad, rgn = dmaj.rgn FROM dmaj
        WHERE pr.lad IS NULL AND pr.district = dmaj.district;
    """)
    unmatched = con.execute("SELECT count(*) FROM pr WHERE lad IS NULL").fetchone()[0]
    con.execute("DELETE FROM pr WHERE lad IS NULL")
    nopc = con.execute("SELECT count(*) FROM pr WHERE lat IS NULL").fetchone()[0]
    con.execute("""
      CREATE TABLE dd AS SELECT district, row_number() OVER (ORDER BY district) - 1 AS di, lad, rgn FROM dmaj
        WHERE district IN (SELECT DISTINCT district FROM pr);
      CREATE TABLE ld AS SELECT lad, row_number() OVER (ORDER BY lad) - 1 AS li FROM (SELECT DISTINCT lad FROM pr
        UNION SELECT DISTINCT lad FROM dd);
      CREATE TABLE rg AS SELECT rgn, row_number() OVER (ORDER BY rgn) - 1 AS ri FROM (SELECT DISTINCT rgn FROM dd);
      CREATE TABLE pc AS SELECT postcode, row_number() OVER (ORDER BY postcode) - 1 AS pci,
        any_value(lat) lat, any_value(lon) lon FROM pr GROUP BY postcode;
      CREATE TABLE sp AS SELECT district, street, postcode, row_number() OVER () - 1 AS spi
        FROM (SELECT DISTINCT district, street, postcode FROM pr WHERE street <> '');
      CREATE TABLE lc AS SELECT locality, row_number() OVER (ORDER BY locality) - 1 AS lci FROM (SELECT DISTINCT locality FROM pr);
      CREATE TABLE tc AS SELECT town, row_number() OVER (ORDER BY town) - 1 AS tci FROM (SELECT DISTINCT town FROM pr);
    """)
    cols = con.execute("""
      SELECT dd.di, ld.li, (pr.grp = 'flats')::INT g, pr.y,
        year(d1) + (dayofyear(d1) - 0.5) / 365.25 t1, year(d2) + (dayofyear(d2) - 0.5) / 365.25 t2,
        year(d1) - 1995 y1, year(d2) - 1995 y2, pr.newbuild::INT nb, coalesce(sp.spi, -1) spi, pc.pci,
        lc.lci, tc.tci, year(d1) * 12 + month(d1) - 1 m1, year(d2) * 12 + month(d2) - 1 m2,
        coalesce(nbspan.n, 0) nbspan
      FROM pr LEFT JOIN nbspan USING (pid) JOIN dd USING (district) JOIN ld ON ld.lad = pr.lad JOIN pc USING (postcode)
        LEFT JOIN sp ON sp.district = pr.district AND sp.street = pr.street AND sp.postcode = pr.postcode
        JOIN lc USING (locality) JOIN tc USING (town)
    """).fetchnumpy()
    A = {k: np.asarray(v) for k, v in cols.items()}
    A["h"] = A["t2"] - A["t1"]
    con.execute("DROP TABLE pr")
    for k in ("di", "li", "g", "y1", "y2", "nb", "spi", "pci", "lci", "tci", "m1", "m2", "nbspan"):
        A[k] = A[k].astype(np.int64)
    D = {
        "dd": con.execute("SELECT district, di, lad, rgn FROM dd ORDER BY di").fetchall(),
        "ld": [r[0] for r in con.execute("SELECT lad FROM ld ORDER BY li").fetchall()],
        "pc": con.execute("SELECT postcode, lat, lon FROM pc ORDER BY pci").fetchall(),
        "sp": con.execute("""SELECT sp.spi, dd.di, sp.street, pc.pci FROM sp JOIN dd USING (district)
                             JOIN pc USING (postcode) ORDER BY spi""").fetchnumpy(),
        "lc": [r[0] for r in con.execute("SELECT locality FROM lc ORDER BY lci").fetchall()],
        "tc": [r[0] for r in con.execute("SELECT town FROM tc ORDER BY tci").fetchall()],
        "unmatched_postcode_pairs_dropped": unmatched,
        "pairs_without_coordinates": nopc,
    }
    return A, D


def cluster_streets(D):
    """Split (district, street name) into geographic clusters: postcodes within 1 km chain together."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree

    sp = D["sp"]
    spi = np.asarray(sp["spi"]).astype(np.int64)
    names = np.asarray(sp["street"]).astype(object)
    di = np.asarray(sp["di"]).astype(np.int64)
    pci = np.asarray(sp["pci"]).astype(np.int64)
    # (district, street) group id
    _, sg = np.unique(np.array([f"{d}|{n}" for d, n in zip(di, names)], dtype=object), return_inverse=True)
    lat = np.array([D["pc"][i][1] if D["pc"][i][1] is not None else np.nan for i in pci], dtype=float)
    lon = np.array([D["pc"][i][2] if D["pc"][i][2] is not None else np.nan for i in pci], dtype=float)
    ok = np.isfinite(lat)
    x = np.where(ok, lon * 111.32 * np.cos(np.radians(np.where(ok, lat, 52.5))), 0.0)
    y = np.where(ok, lat * 110.57, 0.0)
    z = sg.astype(float) * 1e4 + np.where(ok, 0.0, 5e3)  # coordinate-less postcodes join their own pool
    tree = cKDTree(np.c_[x, y, z])
    pairs = tree.query_pairs(CLUSTER_KM, output_type="ndarray")
    n = len(spi)
    g = coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(n, n))
    _, comp = connected_components(g, directed=False)
    # Coordinate-less postcodes: merge into the largest cluster of their street group.
    sizes = np.bincount(comp)
    order = np.lexsort((-sizes[comp], sg))
    largest = {}
    for i in order:
        if ok[i] and sg[i] not in largest:
            largest[sg[i]] = comp[i]
    comp = np.array([comp[i] if ok[i] or sg[i] not in largest else largest[sg[i]] for i in range(n)])
    _, cid = np.unique(comp, return_inverse=True)
    out = np.empty(n, dtype=np.int64)
    out[spi] = cid
    return out, {"street_groups": int(sg.max() + 1), "street_clusters": int(cid.max() + 1)}


# ---------------------------------------------------------------- the index chain

def period_centres(P: int, last_partial_months: int | None) -> np.ndarray:
    tc = FIRST_YEAR + np.arange(P) + 0.5
    if last_partial_months:
        tc[-1] = FIRST_YEAR + P - 1 + last_partial_months / 24
    return tc


def fit_chain(A, sel, P, tc, dist_lad, dist_rgn_i, n_rgn, cluster_of_spi, n_lad, n_dist):
    """Fit E&W -> LA -> district -> street on pairs `sel` with periods 0..P-1."""
    a = {k: v[sel] for k, v in A.items()}
    g, y1, y2, y, h = a["g"], a["y1"], a["y2"], a["y"], a["h"]
    out: dict = {"P": P, "tc": tc}
    nat = cs_fit(g, y1, y2, y, h, 2, P)
    nat_all = cs_fit(np.zeros_like(g), y1, y2, y, h, 1, P)
    la_unit = a["li"] * 2 + g
    la = cs_fit(la_unit, y1, y2, y, h, n_lad * 2, P,
                parent=nat["logidx"][np.arange(n_lad * 2) % 2], parent_var=nat["var"][np.arange(n_lad * 2) % 2],
                s2_default=None)
    la_all = cs_fit(a["li"], y1, y2, y, h, n_lad, P,
                    parent=np.repeat(nat_all["logidx"], n_lad, 0), parent_var=np.repeat(nat_all["var"], n_lad, 0))
    du = a["di"] * 2 + g
    parent_units = dist_lad[np.arange(n_dist * 2) // 2] * 2 + np.arange(n_dist * 2) % 2
    dist = cs_fit(du, y1, y2, y, h, n_dist * 2, P,
                  parent=la["logidx"][parent_units], parent_var=la["var"][parent_units])
    out.update(nat=nat, nat_all=nat_all, la=la, la_all=la_all, dist=dist)
    # Streets: cluster x group with >= MIN_PAIRS_STREET pairs.
    has = a["spi"] >= 0
    skey = np.where(has, cluster_of_spi[np.where(has, a["spi"], 0)] * 2 + g, -1)
    n_keys = int(cluster_of_spi.max() + 1) * 2
    cnt = np.bincount(skey[has], minlength=n_keys)
    keep = cnt >= MIN_PAIRS_STREET
    compact = np.full(n_keys, -1, dtype=np.int64)
    compact[keep] = np.arange(keep.sum())
    sid = np.where(has, compact[np.where(has, skey, 0)], -1)
    m = sid >= 0
    D = dist["logidx"]
    r = y - (D[du, y2] - D[du, y1])
    n_s = int(keep.sum())
    # street -> district unit, region-group
    s_du = np.zeros(n_s, dtype=np.int64)
    s_du[sid[m]] = du[m]
    s_grp = s_du % 2
    s_rg = dist_rgn_i[s_du // 2] * 2 + s_grp
    gamma, Sigma, tau2, npairs = street_fit(sid[m], n_s, a["t1"][m], a["t2"][m], dist["w"][m], r[m],
                                            s_rg, n_rgn * 2, FIRST_YEAR + P)
    B = overlaps(np.full(P, FIRST_YEAR + 0.5), tc, FIRST_YEAR + P)  # (P, 4)
    S = D[s_du] + gamma @ B.T
    Svar = dist["var"][s_du] + np.einsum("pk,nkl,pl->np", B, Sigma, B)
    # per-street spans and coverage
    first_m = np.full(n_s, 10**9)
    last_m = np.zeros(n_s, dtype=np.int64)
    np.minimum.at(first_m, sid[m], a["m1"][m])
    np.maximum.at(last_m, sid[m], a["m2"][m])
    early = np.bincount(sid[m], (a["t1"][m] < 2002.0).astype(float), n_s) > 0
    late = np.bincount(sid[m], (a["t2"][m] >= 2016.0).astype(float), n_s) > 0
    out["streets"] = dict(compact=compact, n=n_s, du=s_du, grp=s_grp, S=S, Svar=Svar, pairs=npairs,
                          first_m=first_m, last_m=last_m, eligible=early & late, tau2=tau2, gamma=gamma)
    out["sid_of_pair_sel"] = sid
    return out


# ---------------------------------------------------------------- checks

def holdout(A, D_meta, full, fit_args):
    """Refit on pairs with the second sale before 2025; predict 2025-26 resales."""
    P_tr = 2024 - FIRST_YEAR + 1
    tc_tr = period_centres(P_tr, None)
    train = A["t2"] < 2025.0
    test = (A["t2"] >= 2025.0) & (A["t1"] < 2025.0)
    tr = fit_chain(A, train, P_tr, tc_tr, *fit_args)
    a = {k: v[test] for k, v in A.items()}
    g, y1, y2, y = a["g"], a["y1"], a["y2"], a["y"]
    last = P_tr - 1
    drift = full["nat"]["logidx"][g, y2] - full["nat"]["logidx"][g, last]  # common to all methods
    du = a["di"] * 2 + g
    p_ew = tr["nat"]["logidx"][g, last] - tr["nat"]["logidx"][g, y1] + drift
    p_d = tr["dist"]["logidx"][du, last] - tr["dist"]["logidx"][du, y1] + drift
    cluster_of_spi = fit_args[3]
    has = a["spi"] >= 0
    skey = np.where(has, cluster_of_spi[np.where(has, a["spi"], 0)] * 2 + g, -1)
    sid = np.where(has, tr["streets"]["compact"][np.where(has, skey, 0)], -1)
    ms = sid >= 0
    S = tr["streets"]["S"]
    p_s = np.full(len(y), np.nan)
    p_s[ms] = S[sid[ms], last] - S[sid[ms], y1[ms]] + drift[ms]
    e = lambda p, mk: float(np.median(np.abs(y[mk] - p[mk])) * 100)  # noqa: E731
    rm = lambda p, mk: float(np.sqrt(np.mean((y[mk] - p[mk]) ** 2)) * 100)  # noqa: E731
    allm = np.ones(len(y), bool)
    res = {
        "test_pairs": int(len(y)),
        "test_pairs_on_indexed_streets": int(ms.sum()),
        "all_pairs": {"mdae_ew": e(p_ew, allm), "mdae_district": e(p_d, allm),
                      "rmse_ew": rm(p_ew, allm), "rmse_district": rm(p_d, allm)},
        "street_subset": {"mdae_ew": e(p_ew, ms), "mdae_district": e(p_d, ms), "mdae_street": e(p_s, ms),
                          "rmse_ew": rm(p_ew, ms), "rmse_district": rm(p_d, ms), "rmse_street": rm(p_s, ms),
                          "street_closer_share": float(np.mean(np.abs(y[ms] - p_s[ms]) < np.abs(y[ms] - p_d[ms])))},
        "by_group": {},
        "note": "Index ratio from the first sale's year to 2024 (refit on pairs sold again before 2025), plus "
                "the full-sample E&W move from 2024 to the resale year, identical for every method. Errors are "
                "absolute log errors x 100.",
    }
    for gi, gname in enumerate(GROUPS):
        mk = ms & (g == gi)
        res["by_group"][gname] = {"pairs": int(mk.sum()), "mdae_ew": e(p_ew, mk), "mdae_district": e(p_d, mk),
                                  "mdae_street": e(p_s, mk)}
    return res


def reconcile(con, full, D_meta, la_names):
    """Our LA indices vs UK HPI (hedonic), annual means: all types vs Index, flats vs FlatIndex,
    houses vs the equal-weighted mean of DetachedIndex, SemiDetachedIndex and TerracedIndex
    (UK HPI publishes no single houses index)."""
    src = (RAW / "uk-hpi.csv").as_posix()
    rows = con.execute(f"""
      SELECT AreaCode, year(strptime(Date, '%d/%m/%Y')) yr, avg(TRY_CAST("Index" AS DOUBLE)) idx,
             avg(TRY_CAST(FlatIndex AS DOUBLE)) fidx,
             (avg(TRY_CAST(DetachedIndex AS DOUBLE)) + avg(TRY_CAST(SemiDetachedIndex AS DOUBLE))
              + avg(TRY_CAST(TerracedIndex AS DOUBLE))) / 3 hidx, count(*) nmonths
      FROM read_csv('{src}', header=true, all_varchar=true) GROUP BY ALL
    """).fetchall()
    hpi: dict = {}
    for code, yr, idx, fidx, hidx, months in rows:
        if months == 12:
            hpi.setdefault(code, {})[yr] = {"all": idx, "flats": fidx, "houses": hidx}
    li = {c: i for i, c in enumerate(D_meta["ld"])}
    yi = lambda yr: yr - FIRST_YEAR  # noqa: E731
    ours_log = {"all": lambda i: full["la_all"]["logidx"][i],
                "houses": lambda i: full["la"]["logidx"][i * 2],
                "flats": lambda i: full["la"]["logidx"][i * 2 + 1]}
    nat_log = {"all": full["nat_all"]["logidx"][0], "houses": full["nat"]["logidx"][0],
               "flats": full["nat"]["logidx"][1]}
    res: dict = {"las_ours": len(li)}
    for kind in ("all", "houses", "flats"):
        o, t = [], []
        for code, i in li.items():
            hv = hpi.get(code, {})
            if hv.get(2005, {}).get(kind) and hv.get(2025, {}).get(kind):
                L = ours_log[kind](i)
                o.append(np.exp(L[yi(2025)] - L[yi(2005)]))
                t.append(hv[2025][kind] / hv[2005][kind])
        o, t = np.array(o), np.array(t)
        gap = (o - t) * 100
        res[f"{kind}_2005_2025"] = {"las": len(o), "pearson_r": round(float(np.corrcoef(o, t)[0, 1]), 4),
                                    "median_gap_pp": round(float(np.median(gap)), 2),
                                    "median_abs_gap_pp": round(float(np.median(np.abs(gap))), 2),
                                    "ours_median_growth_pct": round(float(np.median(o - 1) * 100), 2),
                                    "hpi_median_growth_pct": round(float(np.median(t - 1) * 100), 2)}
    res["las_matched"] = res["all_2005_2025"]["las"]

    def series_check(name, code, kind, ours):
        hv = hpi.get(code, {})
        yrs = [y for y in range(1995, 2026) if hv.get(y, {}).get(kind)]
        if len(yrs) < 10:
            return None
        h = np.log([hv[y][kind] for y in yrs])
        o = np.array([ours[yi(y)] for y in yrs])
        return {"name": name, "code": code, "type": kind, "from": yrs[0], "to": yrs[-1],
                "ours_growth_pct": round(float(np.exp(o[-1] - o[0]) - 1) * 100, 1),
                "hpi_growth_pct": round(float(np.exp(h[-1] - h[0]) - 1) * 100, 1),
                "annual_change_corr": round(float(np.corrcoef(np.diff(o), np.diff(h))[0, 1]), 3)}

    res["england_and_wales"] = [series_check("England and Wales", "K04000001", k, nat_log[k])
                                for k in ("all", "houses", "flats")]
    res["samples"] = []
    for code in SAMPLE_LAS:
        if code in li:
            for kind in ("all", "flats"):
                sc = series_check(la_names.get(code, code), code, kind, ours_log[kind](li[code]))
                if sc:
                    res["samples"].append(sc)
    return res


# ---------------------------------------------------------------- outputs

def cpi_series():
    rows = []
    for line in (RAW / "cpi-d7bt.csv").read_text(encoding="utf-8").splitlines():
        m = re.match(r'"(\d{4}) ([A-Z]{3})","([\d.]+)"', line)
        if m:
            mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"].index(m[2]) + 1
            rows.append((f"{m[1]}-{mon:02d}", float(m[3])))
    return dict(rows)


def write_json(path: Path, data) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text + "\n", encoding="utf-8")
    return path.stat().st_size


def write_gz(path: Path, data) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz = gzip.compress(raw, compresslevel=9, mtime=0)  # deterministic bytes: upload.py skips unchanged
    path.write_bytes(gz)
    return len(gz)


def main() -> None:
    ensure_steps()
    con = connect()
    cleaning = json.loads((WORK / "cleaning.json").read_text())
    cut = cleaning["cutoff_month"]
    cut_y, cut_m = int(cut[:4]), int(cut[5:])
    P = cut_y - FIRST_YEAR + 1
    partial = cut_m if cut_m < 12 else None
    tc = period_centres(P, partial)
    periods = [str(FIRST_YEAR + p) for p in range(P)]
    log(f"loading pairs (cutoff {cut}, {P} annual periods)")
    A, Dm = load(con)
    log(f"{len(A['y']):,} pairs loaded")
    # Pairs whose first sale was a new build are excluded (new-build premium: the first price
    # includes a premium the resale does not, which understates growth). Standard practice.
    nb_drop = {g: int(((A["nb"] == 1) & (A["g"] == i)).sum()) for i, g in enumerate(GROUPS)}
    A_with_new = A
    keep_mask = A["nb"] == 0
    A = {k: v[keep_mask] for k, v in A.items()}
    log(f"dropped new-build first-sale pairs {nb_drop}; {len(A['y']):,} pairs remain")
    # Redevelopment rule: drop pairs spanning >= REDEV_MIN new-build sales in their own postcode.
    redev = A["nbspan"] >= REDEV_MIN
    redev_drop = {g: int((redev & (A["g"] == i)).sum()) for i, g in enumerate(GROUPS)}
    A = {k: v[~redev] for k, v in A.items()}
    log(f"dropped redevelopment-spanning pairs {redev_drop}; {len(A['y']):,} pairs remain")
    cluster_of_spi, cl_stats = cluster_streets(Dm)
    log(f"street clusters: {cl_stats}")
    dd = Dm["dd"]
    n_dist, n_lad = len(dd), len(Dm["ld"])
    li_of = {c: i for i, c in enumerate(Dm["ld"])}
    dist_lad = np.array([li_of[r[2]] for r in dd])
    rg_codes = sorted({r[3] for r in dd})
    dist_rgn_i = np.array([rg_codes.index(r[3]) for r in dd])
    fit_args = (dist_lad, dist_rgn_i, len(rg_codes), cluster_of_spi, n_lad, n_dist)

    full = fit_chain(A, np.ones(len(A["y"]), bool), P, tc, *fit_args)
    st = full["streets"]
    log(f"full chain fitted: {st['n']:,} street series; district tau2 {full['dist']['tau2']:.2e}, "
        f"LA tau2 {full['la']['tau2']:.2e}")

    # Names
    la_names = {}
    lad_file = next((RAW / "onspd").glob("LAD*names*.csv"))
    for line in lad_file.read_text(encoding="utf-8-sig").splitlines()[1:]:
        parts = line.split(",")
        la_names[parts[0]] = parts[1].strip('"')
    for code, name in con.execute(f"""SELECT DISTINCT AreaCode, RegionName FROM
            read_csv('{(RAW / 'uk-hpi.csv').as_posix()}', header=true, all_varchar=true)""").fetchall():
        la_names.setdefault(code, name)

    # ---- checks
    log("checks: HPI reconciliation")
    recon = reconcile(con, full, Dm, la_names)
    log(json.dumps({k: recon[f"{k}_2005_2025"] for k in ("all", "houses", "flats")}))
    log("checks: holdout refit")
    hold = holdout(A, Dm, full, fit_args)
    log(json.dumps(hold["street_subset"]))
    log("checks: Oct 2013 category B break and new-build pairs")
    ab = con.execute(f"""SELECT (grp='flats')::INT g, year(d1)-1995 y1, year(d2)-1995 y2, y,
        (d2 - d1) / 365.25 h FROM '{(WORK / 'pairs_ab.parquet').as_posix()}' WHERE NOT newbuild""").fetchnumpy()
    nat_ab = cs_fit(np.asarray(ab["g"]).astype(np.int64), np.asarray(ab["y1"]).astype(np.int64),
                    np.asarray(ab["y2"]).astype(np.int64), np.asarray(ab["y"]), np.asarray(ab["h"]).astype(float), 2, P)
    Aw = A_with_new
    nat_withnew = cs_fit(Aw["g"], Aw["y1"], Aw["y2"], Aw["y"], Aw["h"], 2, P)
    del Aw, A_with_new
    i13 = 2013 - FIRST_YEAR
    chk_break, chk_new = {}, {}
    for gi, gname in enumerate(GROUPS):
        base = full["nat"]["logidx"][gi]
        chk_break[gname] = {
            "a_only_growth_2013_to_last_pct": round(float(np.exp(base[-1] - base[i13]) - 1) * 100, 2),
            "a_plus_b_growth_2013_to_last_pct": round(float(np.exp(nat_ab["logidx"][gi][-1] - nat_ab["logidx"][gi][i13]) - 1) * 100, 2),
            "max_abs_index_gap_pct": round(float(np.max(np.abs(np.exp(nat_ab["logidx"][gi] - base) - 1))) * 100, 2)}
        chk_new[gname] = {
            "excluded_growth_1995_to_last_pct": round(float(np.exp(base[-1]) - 1) * 100, 1),
            "with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct": round(float(np.exp(nat_withnew["logidx"][gi][-1]) - 1) * 100, 1),
            "newbuild_first_sale_pairs_dropped": nb_drop[gname]}

    # ---- CPI
    cpi_m = cpi_series()
    months_last = cut_m if partial else 12
    cpi_a = []
    for p in range(P):
        yr = FIRST_YEAR + p
        n_m = months_last if p == P - 1 else 12
        vals = [cpi_m[f"{yr}-{m:02d}"] for m in range(1, n_m + 1)]
        cpi_a.append(sum(vals) / len(vals))
    cpi_a = np.array(cpi_a)
    lcpi = np.log(cpi_a)

    # ---- per-street derived values
    S, Svar = st["S"], st["Svar"]
    Dl, Dvar = full["dist"]["logidx"], full["dist"]["var"]
    Ll = full["la"]["logidx"]
    s_du = st["du"]
    s_la_unit = dist_lad[s_du // 2] * 2 + st["grp"]
    pa = (st["first_m"] // 12) - FIRST_YEAR
    pb = np.minimum((st["last_m"] // 12) - FIRST_YEAR, P - 1)
    idx = np.arange(st["n"])
    yrs = tc[pb] - tc[pa]
    span_log = S[idx, pb] - S[idx, pa]
    with np.errstate(divide="ignore", invalid="ignore"):
        ann = np.where(yrs > 0, np.exp(span_log / yrs) - 1, np.nan)
        ann_d = np.where(yrs > 0, np.exp((Dl[s_du, pb] - Dl[s_du, pa]) / yrs) - 1, np.nan)
        ann_l = np.where(yrs > 0, np.exp((Ll[s_la_unit, pb] - Ll[s_la_unit, pa]) / yrs) - 1, np.nan)
    real_span = span_log - (lcpi[pb] - lcpi[pa])
    below_cpi = real_span < 0
    # common span (leaderboard): 1995 -> last period
    Ycs = tc[-1] - tc[0]
    cs_log = S[:, -1]
    cs_sd = np.sqrt(Svar[:, -1])
    cs_ann = np.exp(cs_log / Ycs) - 1
    cs_lo = np.exp((cs_log - Z80 * cs_sd) / Ycs) - 1
    cs_hi = np.exp((cs_log + Z80 * cs_sd) / Ycs) - 1
    cs_la_ann = np.exp(Ll[s_la_unit, -1] / Ycs) - 1
    cs_d_ann = np.exp(Dl[s_du, -1] / Ycs) - 1

    # Street labels: cluster -> name, locality, town, coords
    sp = Dm["sp"]
    sp_spi = np.asarray(sp["spi"]).astype(np.int64)
    sp_name = np.asarray(sp["street"]).astype(object)
    sp_pci = np.asarray(sp["pci"]).astype(np.int64)
    n_cl = int(cluster_of_spi.max() + 1)
    cl_name = np.empty(n_cl, dtype=object)
    cl_name[cluster_of_spi[sp_spi]] = sp_name
    pc_lat = np.array([r[1] if r[1] is not None else np.nan for r in Dm["pc"]])
    pc_lon = np.array([r[2] if r[2] is not None else np.nan for r in Dm["pc"]])
    okc = np.isfinite(pc_lat[sp_pci])
    cl_cnt = np.bincount(cluster_of_spi[sp_spi][okc], minlength=n_cl)
    with np.errstate(invalid="ignore"):
        cl_lat = np.bincount(cluster_of_spi[sp_spi][okc], pc_lat[sp_pci][okc], n_cl) / cl_cnt
        cl_lon = np.bincount(cluster_of_spi[sp_spi][okc], pc_lon[sp_pci][okc], n_cl) / cl_cnt
    # modal locality and town per cluster (from pairs)
    has = A["spi"] >= 0
    pcl = cluster_of_spi[A["spi"][has]]

    def modal(codes):
        k = pcl * 1000000 + codes[has]
        u, c = np.unique(k, return_counts=True)
        cl, cd = u // 1000000, u % 1000000
        order = np.lexsort((-c, cl))
        out = np.full(n_cl, -1, dtype=np.int64)
        first = np.r_[True, cl[order][1:] != cl[order][:-1]]
        out[cl[order][first]] = cd[order][first]
        return out

    cl_loc, cl_town = modal(A["lci"]), modal(A["tci"])
    # postcodes of each cluster
    cl_pcs: dict[int, list[int]] = {}
    for s_, p_ in zip(cluster_of_spi[sp_spi], sp_pci):
        cl_pcs.setdefault(int(s_), []).append(int(p_))
    # cluster id for each street series
    inv = np.full(st["n"], -1, dtype=np.int64)
    keys_kept = np.nonzero(st["compact"] >= 0)[0]
    inv[st["compact"][keys_kept]] = keys_kept
    s_cl = inv // 2

    # Street keys: district-street, disambiguated by locality / town / number when a name repeats.
    district_code = [r[0] for r in dd]
    cl_dist = np.full(n_cl, -1, dtype=np.int64)
    sp_di = np.asarray(sp["di"]).astype(np.int64)
    cl_dist[cluster_of_spi[sp_spi]] = sp_di
    used_clusters = sorted(set(s_cl.tolist()))
    by_name: dict[tuple, list[int]] = {}
    for c in used_clusters:
        by_name.setdefault((cl_dist[c], cl_name[c]), []).append(c)
    cl_key: dict[int, str] = {}
    taken: set[str] = set()
    for (di_, name), cls in by_name.items():
        base = f"{district_code[di_].lower()}-{slug(name)}"
        cls = sorted(cls, key=lambda c: -cl_cnt[c])
        for j, c in enumerate(cls):
            k = base
            if j > 0:
                loc = Dm["lc"][cl_loc[c]] if cl_loc[c] >= 0 else ""
                town = Dm["tc"][cl_town[c]] if cl_town[c] >= 0 else ""
                for cand in (loc, town):
                    if cand and f"{base}-{slug(cand)}" not in taken:
                        k = f"{base}-{slug(cand)}"
                        break
                n_ = 2
                while k in taken:
                    k = f"{base}-{n_}"
                    n_ += 1
            taken.add(k)
            cl_key[c] = k

    def place(c):
        loc = Dm["lc"][cl_loc[c]] if cl_loc[c] >= 0 else ""
        town = Dm["tc"][cl_town[c]] if cl_town[c] >= 0 else ""
        return loc, town

    # ---- district files
    log("writing district files")
    r2d = R2DIR / "districts"
    if r2d.exists():
        for f in r2d.glob("*.json"):
            f.unlink()
    nat_idx = {GROUPS[g]: [r1(v) for v in 100 * np.exp(full["nat"]["logidx"][g])] for g in range(2)}
    series_by_dist: dict[int, list[int]] = {}
    for s in range(st["n"]):
        series_by_dist.setdefault(int(s_du[s] // 2), []).append(s)
    dist_pairs = full["dist"]["n"]
    manifest = {"version": VERSION, "built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "source_last_modified": SOURCE_LAST_MODIFIED, "districts": {}}
    sizes = []
    for di_ in range(n_dist):
        code = district_code[di_]
        lad = dd[di_][2]
        li_ = li_of[lad]

        def series(arr):
            return [r1(v) for v in 100 * np.exp(arr)]

        d_idx = {GROUPS[g]: (series(Dl[di_ * 2 + g]) if dist_pairs[di_ * 2 + g] >= MIN_PAIRS_DISTRICT else None)
                 for g in range(2)}
        l_idx = {GROUPS[g]: series(Ll[li_ * 2 + g]) for g in range(2)}
        streets: dict[int, dict] = {}
        postcodes: dict[str, set] = {}
        for s in series_by_dist.get(di_, []):
            c = int(s_cl[s])
            gname = GROUPS[st["grp"][s]]
            if c not in streets:
                loc, town = place(c)
                streets[c] = {"key": cl_key[c], "street": cl_name[c], "town": town,
                              **({"locality": loc} if loc and loc != town else {}),
                              "lat": r4(cl_lat[c]), "lon": r4(cl_lon[c]), "types": {}}
                for p_ in cl_pcs.get(c, []):
                    postcodes.setdefault(Dm["pc"][p_][0], set()).add(cl_key[c])
            a0 = int(pa[s])
            # v2 compact encoding (see ENCODING): from the street's first period only; index in whole
            # points (base 100), band = 80% log half-width x 1000; both delta-coded.
            ix = np.rint(100 * np.exp(S[s][a0:])).astype(np.int64)
            bd = np.rint(1000 * Z80 * np.sqrt(Svar[s][a0:])).astype(np.int64)
            fm, lm = int(st["first_m"][s]), int(st["last_m"][s])
            streets[c]["types"][gname] = {
                "pairs": int(st["pairs"][s]),
                "start": a0,
                "index": np.r_[ix[:1], np.diff(ix)].tolist(),
                "band": np.r_[bd[:1], np.diff(bd)].tolist(),
                "total_return": r4(np.exp(span_log[s]) - 1),
                "annualised": r4(ann[s]),
                "excess_vs_district": r4(ann[s] - ann_d[s]),
                "excess_vs_la": r4(ann[s] - ann_l[s]),
                "span": [f"{fm // 12}-{fm % 12 + 1:02d}", f"{lm // 12}-{lm % 12 + 1:02d}"],
            }
        doc = {
            "district": code,
            "la": {"code": lad, "name": la_names.get(lad, lad)},
            "base": str(FIRST_YEAR),
            "encoding": ENCODING,
            "periods": periods,
            "district_index": d_idx,
            "la_index": l_idx,
            "national_index": nat_idx,
            "postcodes": {k: sorted(v) for k, v in sorted(postcodes.items())},
            "streets": sorted(streets.values(), key=lambda x: x["key"]),
        }
        b = write_gz(r2d / f"{code.lower()}.json", doc)
        sizes.append(b)
        manifest["districts"][code.lower()] = {"streets": len(streets), "bytes": b}
    write_json(R2DIR / "manifest.json", manifest)
    sizes = np.array(sizes)
    log(f"{len(sizes)} district files, total {sizes.sum() / 1e6:.1f} MB gz, median {np.median(sizes) / 1024:.1f} KB, "
        f"max {sizes.max() / 1024:.1f} KB")

    # ---- leaderboard
    def entry(s):
        c = int(s_cl[s])
        loc, town = place(c)
        lad = dd[s_du[s] // 2][2]
        return {"key": cl_key[c], "street": cl_name[c], "place": loc or town, "town": town,
                "district": district_code[s_du[s] // 2], "la": la_names.get(lad, lad),
                "region": REGIONS.get(dd[s_du[s] // 2][3], dd[s_du[s] // 2][3]),
                "type": GROUPS[st["grp"][s]], "pairs": int(st["pairs"][s]),
                "total_return": r4(np.exp(cs_log[s]) - 1), "annualised": r4(cs_ann[s]),
                "lo": r4(cs_lo[s]), "hi": r4(cs_hi[s]), "excess_vs_la": r4(cs_ann[s] - cs_la_ann[s]),
                "excess_vs_district": r4(cs_ann[s] - cs_d_ann[s])}

    elig = st["eligible"]
    lb = {"span": [periods[0], periods[-1]], "rule": f">= {MIN_PAIRS_STREET} repeat sales, at least one pair "
          "with a first sale before 2002 and one with a resale in 2016 or later; ranked by the shrunk "
          "annualised return over the common span", "national": {}, "regions": {}, "neighbours": {}}
    for gi, gname in enumerate(GROUPS):
        ids = np.nonzero(elig & (st["grp"] == gi))[0]
        order = ids[np.argsort(-cs_ann[ids])]
        lb["national"][gname] = {"eligible": int(len(ids)), "best": [entry(s) for s in order[:10]],
                                 "worst": [entry(s) for s in order[::-1][:10]]}
        for rc, rname in REGIONS.items():
            if rc not in rg_codes:
                continue
            rids = ids[dist_rgn_i[s_du[ids] // 2] == rg_codes.index(rc)]
            if len(rids) == 0:
                continue
            ro = rids[np.argsort(-cs_ann[rids])]
            lb["regions"].setdefault(rname, {})[gname] = {"eligible": int(len(rids)),
                                                          "best": [entry(s) for s in ro[:3]],
                                                          "worst": [entry(s) for s in ro[::-1][:3]]}
    # neighbours
    from scipy.spatial import cKDTree

    neigh_all = {}
    for gi, gname in enumerate(GROUPS):
        ids = np.nonzero(elig & (st["grp"] == gi) & np.isfinite(cl_lat[s_cl]))[0]
        la_, lo_ = cl_lat[s_cl[ids]], cl_lon[s_cl[ids]]
        xy = np.c_[lo_ * 111.32 * np.cos(np.radians(la_)), la_ * 110.57]
        pr = cKDTree(xy).query_pairs(NEIGHBOUR_KM, output_type="ndarray")
        i, j = ids[pr[:, 0]], ids[pr[:, 1]]
        sep = (cs_lo[i] > cs_hi[j]) | (cs_lo[j] > cs_hi[i])
        i, j = i[sep], j[sep]
        gap = np.abs(cs_ann[i] - cs_ann[j])
        dist_m = np.hypot(*(xy[np.searchsorted(ids, i)] - xy[np.searchsorted(ids, j)]).T) * 1000
        order = np.argsort(-gap)
        used: set = set()
        top = []
        for k in order:
            if i[k] in used or j[k] in used:
                continue
            hi_, lo2 = (i[k], j[k]) if cs_ann[i[k]] > cs_ann[j[k]] else (j[k], i[k])
            top.append({"gap": r4(gap[k]), "metres": int(round(dist_m[k])), "higher": entry(hi_), "lower": entry(lo2)})
            used.update((i[k], j[k]))
            if len(top) == 10:
                break
        neigh_all[gname] = {"pairs_within_400m": int(len(pr)), "separated_pairs": int(sep.sum()), "top": top}
    lb["neighbours"] = neigh_all

    # ---- national.json, cpi.json, districts.json
    def nat_series(fit, row):
        sd = np.sqrt(fit["var"][row])
        return {"index": [r1(v) for v in 100 * np.exp(fit["logidx"][row])],
                "lo": [r1(v) for v in 100 * np.exp(fit["logidx"][row] - Z80 * sd)],
                "hi": [r1(v) for v in 100 * np.exp(fit["logidx"][row] + Z80 * sd)]}

    national = {"area": "England and Wales", "base": str(FIRST_YEAR), "periods": periods,
                "last_period_months": f"{periods[-1]}-01 to {cut}",
                "houses": nat_series(full["nat"], 0), "flats": nat_series(full["nat"], 1),
                "all": nat_series(full["nat_all"], 0)}
    cpi_json = {"series": "D7BT", "base": "2015=100",
                "monthly": {k: v for k, v in cpi_m.items() if k >= f"{FIRST_YEAR}-01"},
                "periods": periods, "annual": [round(float(v), 2) for v in cpi_a],
                "annual_note": f"calendar-year means; {periods[-1]} is January to {cut}"}

    # ---- summary
    ew_all = full["nat_all"]["logidx"][0]
    n_series = {g: int((st["grp"] == i).sum()) for i, g in enumerate(GROUPS)}
    best_h = lb["national"]["houses"]["best"][0]
    best_f = lb["national"]["flats"]["best"][0]
    best = max((best_h, best_f), key=lambda e: e["annualised"])
    topn = max((neigh_all[g]["top"][0] for g in GROUPS if neigh_all[g]["top"]), key=lambda e: e["gap"])
    summary = {
        "built": manifest["built"], "cutoff_month": cut, "periods": [periods[0], periods[-1]],
        "cleaning": {k: v for k, v in cleaning.items() if k not in ("cutoff_detail", "pairs_ab")},
        "cutoff_detail": cleaning["cutoff_detail"][:8],
        "pairs_used": int(len(A["y"])),
        "pairs_by_type": {g: int((A["g"] == i).sum()) for i, g in enumerate(GROUPS)},
        "pairs_dropped_no_onspd_la": int(Dm["unmatched_postcode_pairs_dropped"]),
        "pairs_dropped_newbuild_first_sale": nb_drop,
        "pairs_dropped_redevelopment": redev_drop,
        "redevelopment_rule": f"pairs with >= {REDEV_MIN} category A new-build sales in their own postcode between the two sales",
        "districts": int(n_dist), "districts_with_streets": int(sum(1 for v in manifest["districts"].values() if v["streets"])),
        "local_authorities": int(n_lad),
        "street_clusters": cl_stats,
        "street_series": n_series, "street_series_total": int(st["n"]),
        "streets_with_a_series": int(len(set(s_cl.tolist()))),
        "leaderboard_eligible": {g: lb["national"][g]["eligible"] for g in GROUPS},
        "ew_all_growth_pct": round(float(np.exp(ew_all[-1]) - 1) * 100, 1),
        "ew_houses_growth_pct": round(float(np.exp(full["nat"]["logidx"][0][-1]) - 1) * 100, 1),
        "ew_flats_growth_pct": round(float(np.exp(full["nat"]["logidx"][1][-1]) - 1) * 100, 1),
        "cpi_growth_pct": round(float(cpi_a[-1] / cpi_a[0] - 1) * 100, 1),
        "best_street": best, "best_house_street": best_h, "best_flat_street": best_f,
        "worst_house_street": lb["national"]["houses"]["worst"][0],
        "worst_flat_street": lb["national"]["flats"]["worst"][0],
        "neighbour_gap": topn,
        "below_cpi": {"series": int(below_cpi.sum()), "share_pct": round(float(below_cpi.mean()) * 100, 1),
                      "by_type": {g: int((below_cpi & (st["grp"] == i)).sum()) for i, g in enumerate(GROUPS)}},
        "eb": {"la_tau2": full["la"]["tau2"], "district_tau2": full["dist"]["tau2"],
               "street_tau2_median_by_period": np.nanmedian(st["tau2"], axis=0).round(6).tolist()},
        "checks": {"hpi_reconciliation": recon, "holdout": hold, "category_b_2013": chk_break,
                   "newbuild_first_sales": chk_new},
        "district_files": {"count": int(len(sizes)), "total_gz_bytes": int(sizes.sum()),
                           "median_gz_bytes": int(np.median(sizes)), "max_gz_bytes": int(sizes.max()),
                           "max_district": max(manifest["districts"].items(), key=lambda kv: kv[1]["bytes"])[0]},
        "runtime_s": round(time.time() - T0),
    }
    PUBLIC.mkdir(parents=True, exist_ok=True)
    written = {
        "cpi.json": write_json(PUBLIC / "cpi.json", cpi_json),
        "leaderboard.json": write_json(PUBLIC / "leaderboard.json", lb),
        "national.json": write_json(PUBLIC / "national.json", national),
        "summary.json": write_json(PUBLIC / "summary.json", summary),
        "districts.json": write_json(PUBLIC / "districts.json",
                                     sorted(k.upper() for k in manifest["districts"])),
    }
    for name, b in written.items():
        log(f"data/public/{name}: {b / 1024:.1f} KB")
        if b > FILE_LIMIT:
            raise SystemExit(f"build.py: data/public/{name} is over 200 KB ({b} bytes)")
    total = sum(f.stat().st_size for f in PUBLIC.rglob("*") if f.is_file())
    if total > BUDGET_BYTES:
        raise SystemExit(f"build.py: data/public/ is over budget ({total} > {BUDGET_BYTES} bytes)")
    log(f"done; data/public/ {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
