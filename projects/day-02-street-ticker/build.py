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

- data/raw/r2/<VERSION>/districts/<district>.json (gzip bytes) + data/raw/r2/<VERSION>/manifest.json
  (uploaded to R2 by upload.py; shape in day 0/step6-interfaces.md);
- data/public/{cpi,leaderboard,national,summary,districts,district-ranks}.json (committed, each < 200 KB):
  leaderboard.json holds the district boards (pairs bootstrap, analysis/districts.py) and the
  streets that clearly break away from their district.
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
from districts import (BOOT_REPS, MIN_EARLY, MIN_LATE, MIN_PAIRS, bootstrap, chain_on,  # noqa: E402
                       spearman)
from model import (DROP_Q, NU0, QEDGES, Z80, calibrate, coverage, cs_fit, fit_streets,  # noqa: E402
                   overlaps, rel_price, split_half)
import street_model  # noqa: E402

FILE_LIMIT = 200 * 1024
BUDGET_BYTES = 1048576  # kit/cli/budgets.mjs, template "lookup"
MIN_PAIRS_STREET = 10
MIN_PAIRS_DISTRICT = 30
SOURCE_LAST_MODIFIED = "2026-11-27"
CLUSTER_KM = 1.0
NEIGHBOUR_KM = 0.4
REDEV_MIN = 3  # new-build sales in the pair's postcode between its two sales
# Stock-continuity rule (CREW.md #3): a street series is "rebuilt" when none of its pairs with a resale in
# STOCK_LATE or later is in a postcode that also has one of its pairs with a first sale before STOCK_EARLY.
# Its early and late sales are then different homes (demolition and new estate, e.g. King Street M7).
# Rebuilt series keep their line (flagged) but leave the leaderboard and the neighbour lists.
STOCK_EARLY = 2008.0
STOCK_LATE = 2016.0
FROM_1995_BEFORE = 2002  # a street whose own first sale is before this year is measured (and stored) from 1995
CAL_MIN_NB = 25  # held-out pairs a street needs to enter the band calibration
CAL_SEEDS = (7, 11)  # split-half seeds: calibrate the band scale on the first, check it on the second
GROUPS = ["houses", "flats"]
REGIONS = {
    "E12000001": "North East", "E12000002": "North West", "E12000003": "Yorkshire and The Humber",
    "E12000004": "East Midlands", "E12000005": "West Midlands", "E12000006": "East of England",
    "E12000007": "London", "E12000008": "South East", "E12000009": "South West", "W99999999": "Wales",
}
SAMPLE_LAS = ["E09000012", "E09000033", "E08000035", "E08000025", "E08000003", "E06000023",
              "E06000043", "E07000178", "E06000018", "W06000015", "E06000052", "E08000021"]
ENCODING = ("streets[].types.<type>: start = index into periods where the stored series begins (0, i.e. 1995 = 100, "
            "when the street's own first sale is before 2002; otherwise its first-sale period); first = period of "
            "the street's own first repeat sale; index[0] is the value at periods[start] (whole points, base 100) "
            "and index[i] the change from index[i-1]; band likewise (80% interval log half-width x 1000); "
            "value = cumulative sum; lo = value * exp(-band / 1000), hi = value * exp(band / 1000). "
            "total_return, annualised, lo, hi, excess_* are over the page span: periods[start] to the last period "
            "(annualised over period midpoints; the last period at its own midpoint); lo/hi = 80% interval of "
            "annualised (variance of the change over the span); excess_vs_x = street annualised - x annualised, "
            "excess_vs_x_lo/hi its 80% interval (street deviation uncertainty; vs la also the district's). "
            "rebuilt = 1 when the series fails the stock-continuity rule (early and late sales are different homes).")
T0 = time.time()


def log(msg: str) -> None:
    print(f"[{time.time() - T0:6.0f}s] {msg}", flush=True)


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def r1(x) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), 1)


def title_case(s: str) -> str:
    """Python twin of street.ts titleCase: 'MARTON IN CLEVELAND' -> 'Marton in Cleveland'."""
    # Keeps v3's bytes (a letter after an apostrophe is capitalised: "John'S"); street.ts fixApos repairs it.
    t = re.sub(r"(^|[\s'(-])([a-z])", lambda m: m[1] + m[2].upper(), s.lower())
    return re.sub(r" (In|On|Upon|The|And|Of|By|Under|Le) ", lambda m: m[0].lower(), t)


def r4(x) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), 4)


def r6(x) -> float | None:
    """District 80% bounds: kept to 4 decimals of a percent, so the page can show a third (or fourth)
    decimal where two would make a range seem to meet the leader's (story.tsx sepDecimals)."""
    return None if x is None or not np.isfinite(x) else round(float(x), 6)


# ---------------------------------------------------------------- inputs

def ensure_steps() -> None:
    for script, out in (("01_load.py", "ppd.parquet"), ("02_pairs.py", "pairs.parquet")):
        if not (WORK / out).exists():
            log(f"running analysis/{script}")
            subprocess.run(["uv", "run", str(HERE / "analysis" / script)], check=True)


def load(con):
    """Pairs and lookup tables. Every row order is fixed by an ORDER BY (pairs by postcode, street, dates and
    prices), so the seeded split-half and bootstrap draws, and so every published number, are reproducible.
    (v3 used an unordered row_number(): its band scale varied slightly between runs; v4 fixes that.)"""
    pairs = (WORK / "pairs.parquet").as_posix()
    ons = (WORK / "onspd.parquet").as_posix()
    con.execute(f"""
      CREATE TABLE pr AS
      SELECT row_number() OVER (ORDER BY p.postcode, p.street, p.d1, p.d2, p.p1, p.p2, p.ptype, p.locality, p.town,
                                p.newbuild, p.y) AS pid, p.*, o.lad, o.rgn, o.lat, o.lon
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
      CREATE TABLE sp AS SELECT district, street, postcode, row_number() OVER (ORDER BY district, street, postcode) - 1 AS spi
        FROM (SELECT DISTINCT district, street, postcode FROM pr WHERE street <> '');
      CREATE TABLE lc AS SELECT locality, row_number() OVER (ORDER BY locality) - 1 AS lci FROM (SELECT DISTINCT locality FROM pr);
      CREATE TABLE tc AS SELECT town, row_number() OVER (ORDER BY town) - 1 AS tci FROM (SELECT DISTINCT town FROM pr);
    """)
    cols = con.execute("""
      SELECT dd.di, ld.li, (pr.grp = 'flats')::INT g, pr.y,
        year(d1) + (dayofyear(d1) - 0.5) / 365.25 t1, year(d2) + (dayofyear(d2) - 0.5) / 365.25 t2,
        year(d1) - 1995 y1, year(d2) - 1995 y2, pr.newbuild::INT nb, pr.p1::DOUBLE p1, coalesce(sp.spi, -1) spi, pc.pci,
        lc.lci, tc.tci, year(d1) * 12 + month(d1) - 1 m1, year(d2) * 12 + month(d2) - 1 m2,
        coalesce(nbspan.n, 0) nbspan
      FROM pr LEFT JOIN nbspan USING (pid) JOIN dd USING (district) JOIN ld ON ld.lad = pr.lad JOIN pc USING (postcode)
        LEFT JOIN sp ON sp.district = pr.district AND sp.street = pr.street AND sp.postcode = pr.postcode
        JOIN lc USING (locality) JOIN tc USING (town)
      ORDER BY pr.pid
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
    # Streets: cluster x group with >= MIN_PAIRS_STREET pairs, counted after the low-price rule:
    # pairs whose first price is under DROP_Q x the median first price of their district x group x
    # first-sale year are left out of street fits (clearance-era, derelict and non-market sales).
    q = rel_price(a["p1"], du, y1)
    named = a["spi"] >= 0
    has = named & (q >= DROP_Q)
    out["low_price_dropped"] = {GROUPS[gi]: int((named & (q < DROP_Q) & (g == gi)).sum()) for gi in (0, 1)}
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
    X = overlaps(a["t1"][m], a["t2"][m], FIRST_YEAR + P)
    f = fit_streets(sid[m], n_s, X, dist["w"][m], r[m], s_rg, n_rgn * 2, q=q[m], robust=True)
    gamma, Sigma, tau2, npairs = f["gamma"], f["Sigma"], f["tau2"], f["npairs"]
    B = overlaps(np.full(P, FIRST_YEAR + 0.5), tc, FIRST_YEAR + P)  # (P, 4)
    S = D[s_du] + gamma @ B.T
    # per-street spans and coverage
    first_m = np.full(n_s, 10**9)
    last_m = np.zeros(n_s, dtype=np.int64)
    np.minimum.at(first_m, sid[m], a["m1"][m])
    np.maximum.at(last_m, sid[m], a["m2"][m])
    early = np.bincount(sid[m], (a["t1"][m] < 2002.0).astype(float), n_s) > 0
    late = np.bincount(sid[m], (a["t2"][m] >= 2016.0).astype(float), n_s) > 0
    # stock continuity (see STOCK_EARLY): late pairs must share a postcode with an early pair
    sm, pcm = sid[m], a["pci"][m]
    NPC = int(pcm.max()) + 1
    pre = np.unique(sm[a["t1"][m] < STOCK_EARLY] * NPC + pcm[a["t1"][m] < STOCK_EARLY])
    lt = a["t2"][m] >= STOCK_LATE
    hit = np.isin(sm[lt] * NPC + pcm[lt], pre)
    continuous = np.bincount(sm[lt], hit.astype(float), n_s) > 0
    rebuilt = late & ~continuous
    out["streets"] = dict(compact=compact, n=n_s, du=s_du, grp=s_grp, S=S, Sigma=Sigma, B=B, pairs=npairs,
                          first_m=first_m, last_m=last_m, eligible=early & late & ~rebuilt,
                          eligible_before_rebuilt_rule=early & late, rebuilt=rebuilt, tau2=tau2, gamma=gamma,
                          phi=f["phi"], qmult=f["qmult"], s_rg=s_rg, history=f["history"])
    out["street_pairs"] = dict(sid=sid[m], X=X, w=dist["w"][m], r=r[m], q=q[m])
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
    # for street_model.json: the training fit's national quantities and every test pair's predictions
    ctx = {"tr_hist": tr["streets"]["history"], "tr_nat": tr["nat"]["logidx"],
           "tr_dist": {k: tr["dist"][k] for k in ("logidx", "a", "b", "n")},
           "du": du, "g": g, "y": y, "p_s": p_s, "p_d": p_d, "p_ew": p_ew, "ms": ms}
    return res, ctx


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
    # Per district x group, for the district board's redevelopment check: pairs before and dropped by the rule.
    _du = A["di"] * 2 + A["g"]
    nd2 = len(Dm["dd"]) * 2
    redev_by_du = np.bincount(_du[redev], minlength=nd2)
    pre_redev_by_du = np.bincount(_du, minlength=nd2)
    del _du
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

    # ---- band calibration: split-half on held-out pairs (CREW.md #1)
    log("split-half band calibration")
    spp = full["street_pairs"]
    Bl = overlaps(np.array([FIRST_YEAR + 0.5]), np.array([tc[-1]]), FIRST_YEAR + P)[0]
    sh_args = (spp["sid"], st["n"], spp["X"], spp["w"], spp["r"], spp["q"], st["s_rg"], len(rg_codes) * 2, Bl,
               st["eligible_before_rebuilt_rule"], st["grp"])
    sh_cal = split_half(*sh_args, seed=CAL_SEEDS[0])
    sh_chk = split_half(*sh_args, seed=CAL_SEEDS[1])
    sh_plain = split_half(*sh_args, seed=CAL_SEEDS[1], robust=False)
    def sub(t, min_nb=0):
        k = t[3] >= min_nb
        return t[0][k], t[1][k], t[2][k]

    # Calibrate on streets with >= CAL_MIN_NB pairs in the held-out half: below that the sandwich variance of
    # the held-out estimate is itself too noisy (few degrees of freedom), which would inflate the scale.
    band_cal = np.array([calibrate(*sub(sh_cal[gi], CAL_MIN_NB)) for gi in (0, 1)])
    calib = {"method": "split-half: fit streets on a random half of their pairs (robust model), compare the "
                       "1995-to-latest deviation with the unshrunk weighted-least-squares estimate from the held-out "
                       "half (sandwich variance); band scale k solves 80% coverage of |cB - cA| < 1.2816 "
                       f"sqrt(k^2 vA + vB) on seed {CAL_SEEDS[0]} among streets with >= {CAL_MIN_NB} held-out pairs, "
                       f"checked on seed {CAL_SEEDS[1]}; streets with >= 10 pairs in half A (leaderboard rule); "
                       "k multiplies the street-deviation sd only (district, LA and E&W variance unchanged)",
             "min_heldout_pairs": CAL_MIN_NB,
             "v1_published_coverage_statistician": {"houses": 0.687, "flats": 0.704}}
    for gi, gname in enumerate(GROUPS):
        k = band_cal[gi]
        calib[gname] = {"band_scale": round(float(k), 4),
                        "streets_checked": int((sh_chk[gi][3] >= CAL_MIN_NB).sum()),
                        "coverage_nonrobust_same_pairs": round(coverage(*sub(sh_plain[gi], CAL_MIN_NB)), 4),
                        "coverage_robust_uncalibrated": round(coverage(*sub(sh_chk[gi], CAL_MIN_NB)), 4),
                        "coverage_robust_calibrated": round(coverage(*sub(sh_chk[gi], CAL_MIN_NB), k=k), 4),
                        "coverage_calibration_split": round(coverage(*sub(sh_cal[gi], CAL_MIN_NB), k=k), 4),
                        "all_streets_8plus_heldout": {
                            "streets": int(len(sh_chk[gi][0])),
                            "coverage_nonrobust": round(coverage(*sub(sh_plain[gi])), 4),
                            "coverage_robust_uncalibrated": round(coverage(*sub(sh_chk[gi])), 4),
                            "coverage_robust_calibrated": round(coverage(*sub(sh_chk[gi]), k=k), 4)}}
    log(json.dumps(calib))
    cal_ctx = {"history": sh_chk["history"], "chk": {gi: sh_chk[gi] for gi in (0, 1)},
               "pair_district": st["du"][spp["sid"]] // 2}
    del sh_cal, sh_chk, sh_plain, spp
    full.pop("street_pairs")
    st["Sigma"] = st["Sigma"] * (band_cal[st["grp"]] ** 2)[:, None, None]
    B = st["B"]
    st["Svar"] = full["dist"]["var"][st["du"]] + np.einsum("pk,nkl,pl->np", B, st["Sigma"], B)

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
    hold, hold_ctx = holdout(A, Dm, full, fit_args)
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
    S, Svar, Sigma = st["S"], st["Svar"], st["Sigma"]
    Dl, Dvar = full["dist"]["logidx"], full["dist"]["var"]
    Ll = full["la"]["logidx"]
    s_du = st["du"]
    s_la_unit = dist_lad[s_du // 2] * 2 + st["grp"]
    pa = (st["first_m"] // 12) - FIRST_YEAR
    pb = np.minimum((st["last_m"] // 12) - FIRST_YEAR, P - 1)
    idx = np.arange(st["n"])
    yrs = tc[pb] - tc[pa]
    span_log = S[idx, pb] - S[idx, pa]
    real_span = span_log - (lcpi[pb] - lcpi[pa])
    below_cpi = real_span < 0
    # Page span (what the street page shows): from 1995 when the street's own first sale is before 2002,
    # otherwise from its first-sale year; to the last period. Interval from the variance of the change.
    a_pg = np.where(pa < FROM_1995_BEFORE - FIRST_YEAR, 0, pa)
    b_pg = P - 1
    y_pg = tc[b_pg] - tc[a_pg]

    def cov_diff(C, u, a, b):
        """Var(x_b - x_a) from a level's own period covariance C (n, P-1, P-1); period 0 is fixed at 0."""
        v = C[u, b - 1, b - 1].copy()
        nz = a > 0
        ai = np.maximum(a - 1, 0)
        v[nz] += C[u[nz], ai[nz], ai[nz]] - 2 * C[u[nz], ai[nz], b - 1]
        return v

    Bd = B[b_pg][None, :] - B[a_pg]  # (n, 4)
    v_dev = np.einsum("nk,nkl,nl->n", Bd, Sigma, Bd)
    v_dist_own = cov_diff(full["dist"]["cov"], s_du, a_pg, b_pg)
    v_la_own = cov_diff(full["la"]["cov"], s_la_unit, a_pg, b_pg)
    v_nat = cov_diff(full["nat"]["cov"], st["grp"], a_pg, b_pg)
    pg_log = S[idx, b_pg] - S[idx, a_pg]
    pg_sd = np.sqrt(v_dev + v_dist_own + v_la_own + v_nat)
    d_log = Dl[s_du, b_pg] - Dl[s_du, a_pg]
    l_log = Ll[s_la_unit, b_pg] - Ll[s_la_unit, a_pg]
    pg_ann = np.exp(pg_log / y_pg) - 1
    pg_lo = np.exp((pg_log - Z80 * pg_sd) / y_pg) - 1
    pg_hi = np.exp((pg_log + Z80 * pg_sd) / y_pg) - 1
    pg_d = np.exp(d_log / y_pg) - 1
    pg_l = np.exp(l_log / y_pg) - 1
    sd_xd = np.sqrt(v_dev)
    sd_xl = np.sqrt(v_dev + v_dist_own)
    xd_lo = np.exp((pg_log - Z80 * sd_xd) / y_pg) - 1 - pg_d
    xd_hi = np.exp((pg_log + Z80 * sd_xd) / y_pg) - 1 - pg_d
    xl_lo = np.exp((pg_log - Z80 * sd_xl) / y_pg) - 1 - pg_l
    xl_hi = np.exp((pg_log + Z80 * sd_xl) / y_pg) - 1 - pg_l
    # common span (leaderboard): 1995 -> last period (= the page span for every eligible street)
    Ycs = tc[-1] - tc[0]
    cs_log = S[:, -1]
    cs_sd = np.sqrt(Svar[:, -1])
    cs_ann = np.exp(cs_log / Ycs) - 1
    cs_lo = np.exp((cs_log - Z80 * cs_sd) / Ycs) - 1
    cs_hi = np.exp((cs_log + Z80 * cs_sd) / Ycs) - 1
    cs_la_ann = np.exp(Ll[s_la_unit, -1] / Ycs) - 1
    cs_d_ann = np.exp(Dl[s_du, -1] / Ycs) - 1
    assert np.all(a_pg[st["eligible"]] == 0)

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

    cl_loc, cl_town, cl_li = modal(A["lci"]), modal(A["tci"]), modal(A["li"])
    # postcodes of each cluster
    cl_pcs: dict[int, list[int]] = {}
    for s_, p_ in zip(cluster_of_spi[sp_spi], sp_pci):
        cl_pcs.setdefault(int(s_), []).append(int(p_))
    # cluster id for each street series
    inv = np.full(st["n"], -1, dtype=np.int64)
    keys_kept = np.nonzero(st["compact"] >= 0)[0]
    inv[st["compact"][keys_kept]] = keys_kept
    s_cl = inv // 2

    # Street keys (stable, unique): "{district}-{street slug}" when the street name occurs once among the
    # district's indexed streets. When it occurs more than once (a name split by the 1 km rule, e.g. two
    # High Streets in AL3), every one of them gets a suffix: the slug of its modal Price Paid locality (else
    # its town) when that is unique among them, otherwise the slug of the cluster's alphabetically first
    # postcode (a postcode belongs to one cluster, so this is always unique). The key depends only on the
    # street's own data, not on build order; it changes only if a same-named street gains or loses a line.
    district_code = [r[0] for r in dd]
    cl_dist = np.full(n_cl, -1, dtype=np.int64)
    sp_di = np.asarray(sp["di"]).astype(np.int64)
    cl_dist[cluster_of_spi[sp_spi]] = sp_di
    used_clusters = sorted(set(s_cl.tolist()))
    by_name: dict[tuple, list[int]] = {}
    for c in used_clusters:
        by_name.setdefault((cl_dist[c], cl_name[c]), []).append(c)

    def loc_or_town(c):
        loc = Dm["lc"][cl_loc[c]] if cl_loc[c] >= 0 else ""
        return loc or (Dm["tc"][cl_town[c]] if cl_town[c] >= 0 else "")

    cl_key: dict[int, str] = {}
    cl_dis: dict[int, str] = {}
    for (di_, name), cls in by_name.items():
        base = f"{district_code[di_].lower()}-{slug(name)}"
        if len(cls) == 1:
            cl_key[cls[0]] = base
            continue
        places = [loc_or_town(c) for c in cls]
        for c, pl in zip(cls, places):
            if pl and places.count(pl) == 1:
                cl_key[c], cl_dis[c] = f"{base}-{slug(pl)}", title_case(pl)
            else:
                first_pc = min(Dm["pc"][p_][0] for p_ in cl_pcs[c])
                cl_key[c], cl_dis[c] = f"{base}-{slug(first_pc)}", first_pc
    assert len(set(cl_key.values())) == len(cl_key), "street keys not unique"
    dup_names = sum(1 for v in by_name.values() if len(v) > 1)
    dup_streets = sum(len(v) for v in by_name.values() if len(v) > 1)

    def place(c):
        loc = Dm["lc"][cl_loc[c]] if cl_loc[c] >= 0 else ""
        town = Dm["tc"][cl_town[c]] if cl_town[c] >= 0 else ""
        return loc, town

    def street_la(c):
        code = Dm["ld"][cl_li[c]]
        return code, la_names.get(code, code)

    def label(c):
        """Place label (CREW.md #24): '{Locality}, {LA}' (ONSPD LA of the street's sales), or the LA alone
        when there is no locality or it equals the LA name or the postal town, ignoring case."""
        loc, town = place(c)
        la = street_la(c)[1]
        if loc and loc.lower() != la.lower() and loc.lower() != town.lower():
            return title_case(loc), f"{title_case(loc)}, {la}"
        return la, la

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
                own_la = street_la(c)
                streets[c] = {"key": cl_key[c], "street": cl_name[c], "town": town,
                              **({"locality": loc} if loc and loc != town else {}),
                              **({"disambig": cl_dis[c]} if c in cl_dis else {}),
                              "place": label(c)[1],
                              **({"la": {"code": own_la[0], "name": own_la[1]}} if own_la[0] != lad else {}),
                              "lat": r4(cl_lat[c]), "lon": r4(cl_lon[c]), "types": {}}
                for p_ in cl_pcs.get(c, []):
                    postcodes.setdefault(Dm["pc"][p_][0], set()).add(cl_key[c])
            a0 = int(a_pg[s])
            # v3 compact encoding (see ENCODING): from 1995 when the street's own first sale is before 2002,
            # else from its first period; index in whole points (base 100), band = 80% log half-width x 1000;
            # both delta-coded.
            ix = np.rint(100 * np.exp(S[s][a0:])).astype(np.int64)
            bd = np.rint(1000 * Z80 * np.sqrt(Svar[s][a0:])).astype(np.int64)
            fm, lm = int(st["first_m"][s]), int(st["last_m"][s])
            streets[c]["types"][gname] = {
                "pairs": int(st["pairs"][s]),
                "start": a0,
                "first": int(pa[s]),
                "index": np.r_[ix[:1], np.diff(ix)].tolist(),
                "band": np.r_[bd[:1], np.diff(bd)].tolist(),
                "total_return": r4(np.exp(pg_log[s]) - 1),
                "annualised": r4(pg_ann[s]),
                "lo": r4(pg_lo[s]), "hi": r4(pg_hi[s]),
                "excess_vs_district": r4(pg_ann[s] - pg_d[s]),
                "excess_vs_district_lo": r4(xd_lo[s]), "excess_vs_district_hi": r4(xd_hi[s]),
                "excess_vs_la": r4(pg_ann[s] - pg_l[s]),
                "excess_vs_la_lo": r4(xl_lo[s]), "excess_vs_la_hi": r4(xl_hi[s]),
                "span": [f"{fm // 12}-{fm % 12 + 1:02d}", f"{lm // 12}-{lm % 12 + 1:02d}"],
                **({"rebuilt": 1} if st["rebuilt"][s] else {}),
            }
        doc = {
            "district": code,
            "la": {"code": lad, "name": la_names.get(lad, lad)},
            "base": str(FIRST_YEAR),
            "encoding": ENCODING,
            "periods": periods,
            "district_index": d_idx,
            "district_pairs": {GROUPS[g]: int(dist_pairs[di_ * 2 + g]) for g in range(2)},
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
    def entry(s, rank=None, joint=None):
        c = int(s_cl[s])
        loc, town = place(c)
        lad = dd[s_du[s] // 2][2]
        pl, lab = label(c)
        own = street_la(c)
        fm = int(st["first_m"][s])
        e = {"key": cl_key[c], "street": cl_name[c], "place": pl, "label": lab, "town": town,
             **({"disambig": cl_dis[c]} if c in cl_dis else {}),
             "district": district_code[s_du[s] // 2], "la": la_names.get(lad, lad),
             **({"street_la": own[1]} if own[0] != lad else {}),
             "region": REGIONS.get(dd[s_du[s] // 2][3], dd[s_du[s] // 2][3]),
             "type": GROUPS[st["grp"][s]], "pairs": int(st["pairs"][s]),
             "first_sale": f"{fm // 12}-{fm % 12 + 1:02d}",
             "total_return": r4(np.exp(cs_log[s]) - 1), "annualised": r4(cs_ann[s]),
             "lo": r4(cs_lo[s]), "hi": r4(cs_hi[s]),
             "excess_vs_la": r4(cs_ann[s] - cs_la_ann[s]),
             "excess_vs_la_lo": r4(xl_lo[s]), "excess_vs_la_hi": r4(xl_hi[s]),
             "excess_vs_district": r4(cs_ann[s] - cs_d_ann[s]),
             "excess_vs_district_lo": r4(xd_lo[s]), "excess_vs_district_hi": r4(xd_hi[s])}
        if rank is not None:
            e["rank"] = rank
            e["joint_rank"] = 1 if joint else rank
        return e

    def board(ids, n):
        """Best and worst n of `ids`, ranked on the posterior mean. Joint first: every street whose 80% interval
        reaches the highest lower bound among them (it overlaps the interval of the street that is most surely
        high, so the data cannot say it is lower); joint last: every street whose interval reaches the lowest
        upper bound. joint_rank 1 for those; joint_first/joint_last count them among all of `ids`."""
        order = ids[np.argsort(-cs_ann[ids], kind="stable")]
        jf = cs_hi[ids] >= cs_lo[ids].max()
        jl = cs_lo[ids] <= cs_hi[ids].min()
        jf_set, jl_set = set(ids[jf].tolist()), set(ids[jl].tolist())
        return {"eligible": int(len(ids)), "joint_first": int(jf.sum()), "joint_last": int(jl.sum()),
                "best": [entry(s, k + 1, s in jf_set) for k, s in enumerate(order[:n])],
                "worst": [entry(s, k + 1, s in jl_set) for k, s in enumerate(order[::-1][:n])]}

    elig = st["eligible"]
    lb = {"span": [periods[0], periods[-1]],
          "rule": f">= {MIN_PAIRS_STREET} repeat sales (first price at least {DROP_Q} x its district-year median), "
                  "at least one pair with a first sale before 2002 and one with a resale in 2016 or later, and "
                  "stock continuity (a 2016+ resale in a postcode that also has a pre-2008 first sale); ranked "
                  "by the shrunk annualised change 1995 to the last period; rank = position on that estimate, "
                  "joint_rank = 1 (joint first) for every street whose 80% interval reaches the highest lower bound "
                  "among eligible streets (it overlaps the most surely high street's interval), and likewise joint "
                  "last for the lowest upper bound; joint_first / joint_last count them",
          "national": {}, "regions": {}, "neighbours": {}}
    for gi, gname in enumerate(GROUPS):
        ids = np.nonzero(elig & (st["grp"] == gi))[0]
        lb["national"][gname] = board(ids, 10)
        for rc, rname in REGIONS.items():
            if rc not in rg_codes:
                continue
            rids = ids[dist_rgn_i[s_du[ids] // 2] == rg_codes.index(rc)]
            if len(rids) == 0:
                continue
            lb["regions"].setdefault(rname, {})[gname] = board(rids, 3)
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
        neigh_all[gname] = {"pairs_within_400m": int(len(pr)), "separated_pairs": int(sep.sum()),
                            "separated_share": r4(sep.sum() / max(len(pr), 1)), "top": top}
    lb["neighbours"] = neigh_all

    # ---- districts (Kofi's reframe, 2026-12-05): best and worst postcode districts, with a pairs bootstrap
    log("district board: pairs bootstrap")
    nd2 = n_dist * 2
    du_all = A["di"] * 2 + A["g"]
    d_n = np.bincount(du_all, minlength=nd2)
    d_early = np.bincount(du_all, (A["t1"] < 2002.0).astype(float), nd2).astype(np.int64)
    d_late = np.bincount(du_all, (A["t2"] >= 2016.0).astype(float), nd2).astype(np.int64)
    q_all = rel_price(A["p1"], du_all, A["y1"])
    d_lowq = np.bincount(du_all, (q_all < DROP_Q).astype(float), nd2)
    d_elig = (d_n >= MIN_PAIRS) & (d_early >= MIN_EARLY) & (d_late >= MIN_LATE)
    paths = bootstrap(A, P, dist_lad, n_lad, n_dist, WORK / "district_boot.npz", log=log)
    Ycs = tc[-1] - tc[0]
    d_ann = np.exp(Dl[:, -1] / Ycs) - 1
    b_ann = np.exp(paths[:, :, -1].astype(float) / Ycs) - 1  # (reps, nd2)
    d_lo, d_hi = np.percentile(b_ann, 10, axis=0), np.percentile(b_ann, 90, axis=0)
    boot_sd = paths[:, :, -1].astype(float).std(axis=0)
    post_sd = np.sqrt(full["dist"]["var"][:, -1])
    # robustness refits of the chain alone
    log("district board: robustness refits")
    dl_noq = chain_on(A, q_all >= DROP_Q, P, dist_lad, n_lad, n_dist)[0]
    dl_strict = chain_on(A, A["nbspan"] == 0, P, dist_lad, n_lad, n_dist)[0]
    del q_all
    s_rebuilt_by_du = np.bincount(st["du"], st["rebuilt"].astype(float), nd2)
    s_by_du = np.bincount(st["du"], minlength=nd2)
    # typical 1995 home: median category A price of existing homes sold in 1995, by district and group
    typ = {}
    for code_, grp_, med_, cnt_ in con.execute(f"""
        SELECT split_part(postcode, ' ', 1) d, CASE WHEN ptype = 'F' THEN 1 ELSE 0 END g, median(price), count(*)
        FROM '{(WORK / 'ppd.parquet').as_posix()}'
        WHERE ppd_cat = 'A' AND old_new = 'N' AND year(date) = 1995 AND ptype IN ('D','S','T','F') GROUP BY ALL
    """).fetchall():
        typ[(code_, grp_)] = (float(med_), int(cnt_))
    di_of_code = {r[0]: i for i, r in enumerate(dd)}

    def dentry(u, rank=None, joint=None):
        di_, gi = int(u // 2), int(u % 2)
        code_ = district_code[di_]
        lad_ = dd[di_][2]
        mult = float(np.exp(Dl[u, -1] - Dl[u, 0]))
        t95 = typ.get((code_, gi))
        e = {"district": code_, "la": la_names.get(lad_, lad_), "region": REGIONS.get(dd[di_][3], dd[di_][3]),
             "type": GROUPS[gi], "pairs": int(d_n[u]), "pairs_early": int(d_early[u]), "pairs_late": int(d_late[u]),
             "annualised": r4(d_ann[u]), "lo": r6(d_lo[u]), "hi": r6(d_hi[u]), "total_return": r4(mult - 1),
             "streets": int(s_by_du[u]),
             "low_price_share": r4(d_lowq[u] / max(d_n[u], 1)),
             "redevelopment_dropped_share": r4(redev_by_du[u] / max(pre_redev_by_du[u], 1)),
             "rebuilt_street_share": r4(s_rebuilt_by_du[u] / max(s_by_du[u], 1)),
             "annualised_without_low_price": r4(np.exp(dl_noq[u, -1] / Ycs) - 1),
             "annualised_strict_redevelopment": r4(np.exp(dl_strict[u, -1] / Ycs) - 1)}
        if t95 and t95[1] >= 20:
            e["typical_1995"] = int(round(t95[0]))
            e["typical_1995_sales"] = t95[1]
            e["typical_now"] = int(round(t95[0] * mult, -3))
        if rank is not None:
            e["rank"] = rank
            e["joint_rank"] = 1 if joint else rank
        return e

    def dboard(ids, n):
        order = ids[np.argsort(-d_ann[ids], kind="stable")]
        jf = d_hi[ids] >= d_lo[ids].max()
        jl = d_lo[ids] <= d_hi[ids].min()
        jf_set, jl_set = set(ids[jf].tolist()), set(ids[jl].tolist())
        return {"eligible": int(len(ids)), "joint_first": int(jf.sum()), "joint_last": int(jl.sum()),
                "first_lo": r6(d_lo[ids].max()), "last_hi": r6(d_hi[ids].min()),
                "best": [dentry(u, k + 1, u in jf_set) for k, u in enumerate(order[:n])],
                "worst": [dentry(u, k + 1, u in jl_set) for k, u in enumerate(order[::-1][:n])]}

    dlb = {"span": [periods[0], periods[-1]],
           "rule": f"postcode district x group with >= {MIN_PAIRS} repeat-sale pairs in its index, >= {MIN_EARLY} with a "
                   f"first sale before 2002 and >= {MIN_LATE} with a resale in 2016 or later; ranked by the district "
                   "index's annualised change 1995 to the last period (period midpoints); 80% interval = 10th to 90th "
                   f"percentile of {BOOT_REPS} pairs-bootstrap refits of the whole E&W -> LA -> district chain; "
                   "joint_rank 1 (joint first) for every district whose interval reaches the highest lower bound among "
                   "eligible districts, joint last likewise for the lowest upper bound (compared before rounding); "
                   "first_lo / last_hi are those two bounds, lo / hi kept to 6 decimals",
           "national": {}, "regions": {}, "series": {}}
    ranks_out: dict = {"span": dlb["span"], "fields": ["annualised_bp", "lo_bp", "hi_bp", "rank", "joint"],
                       "note": "lo_bp / hi_bp to 0.01 bp; ends = the highest lower bound (first_lo_bp) and lowest "
                               "upper bound (last_hi_bp) among eligible districts, which define joint first / last",
                       "eligible": {}, "ends": {}}
    rob: dict = {}
    for gi, gname in enumerate(GROUPS):
        ids = np.arange(gi, nd2, 2)
        ids = ids[d_elig[ids]]
        dlb["national"][gname] = dboard(ids, 10)
        for rc, rname in REGIONS.items():
            if rc not in rg_codes:
                continue
            rids = ids[dist_rgn_i[ids // 2] == rg_codes.index(rc)]
            if len(rids):
                dlb["regions"].setdefault(rname, {})[gname] = dboard(rids, 5)
        order = ids[np.argsort(-d_ann[ids], kind="stable")]
        jf = d_hi[ids] >= d_lo[ids].max()
        jl = d_lo[ids] <= d_hi[ids].min()
        jflag = {int(u): (1 if f else (-1 if l_ else 0)) for u, f, l_ in zip(ids, jf, jl)}
        ranks_out["eligible"][gname] = int(len(ids))
        ranks_out["ends"][gname] = {"first_lo_bp": round(float(d_lo[ids].max()) * 1e4, 2),
                                    "last_hi_bp": round(float(d_hi[ids].min()) * 1e4, 2)}
        ranks_out[gname] = {district_code[int(u) // 2]: [int(round(d_ann[u] * 1e4)), round(float(d_lo[u]) * 1e4, 2),
                                                         round(float(d_hi[u]) * 1e4, 2), k + 1, jflag[int(u)]]
                            for k, u in enumerate(order)}
        # chart: the top and bottom district's index with its bootstrap band per year
        ser = {}
        for side, u in (("best", order[0]), ("worst", order[-1])):
            bp = paths[:, u, :].astype(float)
            ser[side] = {"district": district_code[int(u) // 2],
                         "index": [r1(v) for v in 100 * np.exp(Dl[u])],
                         "lo": [r1(v) for v in 100 * np.exp(np.percentile(bp, 10, axis=0))],
                         "hi": [r1(v) for v in 100 * np.exp(np.percentile(bp, 90, axis=0))]}
        dlb["series"][gname] = ser
        # robustness: rank agreement and whether the ends survive
        top = set(order[:10].tolist())
        bot = set(order[-10:].tolist())
        def ends(alt):
            a_ann = np.exp(alt[ids, -1] / Ycs) - 1
            o2 = ids[np.argsort(-a_ann, kind="stable")]
            return {"spearman": round(spearman(d_ann[ids], a_ann), 4),
                    "top10_kept": len(top & set(o2[:10].tolist())), "bottom10_kept": len(bot & set(o2[-10:].tolist())),
                    "first": district_code[int(o2[0]) // 2], "last": district_code[int(o2[-1]) // 2]}
        rob[gname] = {
            "without_low_price_pairs": ends(dl_noq),
            "strict_redevelopment_rule": ends(dl_strict),
            "min_pairs_1000": {"eligible": int((d_n[ids] >= 1000).sum()),
                               "first": district_code[int(order[d_n[order] >= 1000][0]) // 2],
                               "last": district_code[int(order[d_n[order] >= 1000][-1]) // 2]},
            "boot_sd_over_model_sd_median": round(float(np.median(boot_sd[ids] / post_sd[ids])), 3),
            "max_low_price_share_top_bottom10": round(float(max(d_lowq[u] / d_n[u] for u in top | bot)), 4),
            "max_redevelopment_dropped_share_top_bottom10": round(float(max(
                redev_by_du[u] / max(pre_redev_by_du[u], 1) for u in top | bot)), 4),
        }
    # UK HPI spot checks: LAs where one postcode district holds >= 60% of the LA's pairs
    ldc = np.bincount(A["li"] * n_dist + A["di"], minlength=n_lad * n_dist).reshape(n_lad, n_dist)
    cnt_ld = {li_: [(int(ldc[li_, d_]), int(d_)) for d_ in np.nonzero(ldc[li_])[0]] for li_ in range(n_lad)
              if ldc[li_].sum()}
    spot_las = []
    for li_, lst in cnt_ld.items():
        tot_ = sum(c for c, _ in lst)
        c_, di_ = max(lst)
        if c_ / tot_ >= 0.6 and dd[di_][2] == Dm["ld"][li_]:
            spot_las.append((Dm["ld"][li_], di_, round(c_ / tot_, 3)))
    hpi_rows = con.execute(f"""
      SELECT AreaCode, year(strptime(Date, '%d/%m/%Y')) yr,
             (avg(TRY_CAST(DetachedIndex AS DOUBLE)) + avg(TRY_CAST(SemiDetachedIndex AS DOUBLE))
              + avg(TRY_CAST(TerracedIndex AS DOUBLE))) / 3 hidx, count(*) m
      FROM read_csv('{(RAW / 'uk-hpi.csv').as_posix()}', header=true, all_varchar=true)
      WHERE AreaCode IN ({",".join(f"'{c}'" for c, _, _ in spot_las) or "''"}) GROUP BY ALL""").fetchall()
    hv = {(c, y): v for c, y, v, m in hpi_rows if m == 12 and v}
    spot = []
    for code_, di_, share in sorted(spot_las, key=lambda x: -x[2]):
        u = di_ * 2
        if (code_, 1995) in hv and (code_, 2025) in hv:
            ours = float(np.exp(Dl[u, 2025 - FIRST_YEAR] - Dl[u, 0]) - 1) * 100
            hpi_g = (hv[(code_, 2025)] / hv[(code_, 1995)] - 1) * 100
            spot.append({"la": la_names.get(code_, code_), "la_code": code_, "district": district_code[di_],
                         "district_share_of_la_pairs": share, "type": "houses", "pairs": int(d_n[u]),
                         "ours_growth_1995_2025_pct": round(ours, 1), "hpi_growth_1995_2025_pct": round(hpi_g, 1),
                         "ours_annualised_pct": round(((1 + ours / 100) ** (1 / 30) - 1) * 100, 2),
                         "hpi_annualised_pct": round(((1 + hpi_g / 100) ** (1 / 30) - 1) * 100, 2)})

    # ---- streets that clearly break away from their own district (80% interval of the excess excludes zero)
    xd_ann = pg_ann - pg_d
    above = elig & (xd_lo > 0)
    below = elig & (xd_hi < 0)
    brk = {"rule": "leaderboard-eligible streets (as the street rule) whose 80% interval of annualised excess over "
                   "their own postcode district, 1995 to the last period, excludes zero", "houses": {}, "flats": {}}
    for gi, gname in enumerate(GROUPS):
        gm = st["grp"] == gi
        ab_ = np.nonzero(above & gm)[0]
        be_ = np.nonzero(below & gm)[0]
        brk[gname] = {"eligible": int((elig & gm).sum()), "above": int(len(ab_)), "below": int(len(be_)),
                      "moves_with_district_share": r4(1 - (len(ab_) + len(be_)) / max((elig & gm).sum(), 1)),
                      "best": [entry(s) for s in ab_[np.argsort(-xd_ann[ab_])][:10]],
                      "worst": [entry(s) for s in be_[np.argsort(xd_ann[be_])][:10]]}
    for side in ("best", "worst"):
        for gname in GROUPS:
            for e in brk[gname][side]:
                u = di_of_code[e["district"]] * 2 + GROUPS.index(gname)
                e["district_annualised"] = r4(d_ann[u])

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
    dhead = {}
    for gname in GROUPS:
        b_, w_ = dlb["national"][gname]["best"][0], dlb["national"][gname]["worst"][0]
        dhead[gname] = {"best": b_["district"], "worst": w_["district"],
                        "best_multiple": round(1 + b_["total_return"], 2), "worst_multiple": round(1 + w_["total_return"], 2),
                        "multiple_ratio": round((1 + b_["total_return"]) / (1 + w_["total_return"]), 2),
                        "annualised_gap_pp": round((b_["annualised"] - w_["annualised"]) * 100, 2),
                        "joint_first": dlb["national"][gname]["joint_first"],
                        "joint_last": dlb["national"][gname]["joint_last"],
                        "eligible": dlb["national"][gname]["eligible"]}
        if "typical_now" in b_ and "typical_now" in w_:
            dhead[gname].update(best_typical_1995=b_["typical_1995"], best_typical_now=b_["typical_now"],
                                worst_typical_1995=w_["typical_1995"], worst_typical_now=w_["typical_now"],
                                gain_gap_pounds=int((b_["typical_now"] - b_["typical_1995"])
                                                    - (w_["typical_now"] - w_["typical_1995"])))

    # Case facts (CREW.md #25): what Price Paid shows for the end streets, by building/house name (PAON).
    def case_facts(e):
        c = next(int(s_cl[s_]) for s_ in range(st["n"]) if cl_key[int(s_cl[s_])] == e["key"])
        pcs = sorted({Dm["pc"][p_][0] for p_ in cl_pcs[c]})
        types = "('F')" if e["type"] == "flats" else "('D','S','T')"
        inlist = ",".join(f"'{x}'" for x in pcs)
        name = e["street"].replace("'", "''")
        rows = con.execute(f"""
          SELECT paon, count(DISTINCT saon || '|' || paon) homes, count(*) sales, min(date)::VARCHAR first_sale,
                 max(date)::VARCHAR last_sale,
                 count(*) FILTER (WHERE old_new='Y') newbuild_sales,
                 min(year(date)) FILTER (WHERE old_new='Y') nb_from, max(year(date)) FILTER (WHERE old_new='Y') nb_to,
                 min(price) FILTER (WHERE old_new='Y') nb_min, max(price) FILTER (WHERE old_new='Y') nb_max,
                 list_distinct(list(duration)) tenure,
                 median(price) FILTER (WHERE year(date) = {cut_y - 1}) median_last_full_year,
                 count(*) FILTER (WHERE year(date) = {cut_y - 1}) sales_last_full_year
          FROM '{(WORK / 'ppd.parquet').as_posix()}'
          WHERE ppd_cat='A' AND street='{name}' AND postcode IN ({inlist}) AND ptype IN {types}
          GROUP BY paon ORDER BY sales DESC LIMIT 6""").fetchall()
        cols = ["paon", "homes", "sales", "first_sale", "last_sale", "newbuild_sales", "newbuild_from",
                "newbuild_to", "newbuild_min_price", "newbuild_max_price", "tenure", "median_price_last_full_year",
                "sales_last_full_year"]
        return {"key": e["key"], "type": e["type"], "postcodes": pcs, "category": "A",
                "by_paon": [dict(zip(cols, [float(v) if isinstance(v, float) else v for v in r])) for r in rows]}

    cases = {k: case_facts(brk[g][side][0]) for k, g, side in
             (("breakaway_below_flat", "flats", "worst"), ("breakaway_below_house", "houses", "worst"),
              ("breakaway_above_flat", "flats", "best"), ("breakaway_above_house", "houses", "best"))}
    Ycs_ = tc[-1] - tc[0]
    summary = {
        "version": VERSION, "built": manifest["built"], "cutoff_month": cut, "periods": [periods[0], periods[-1]],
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
        "district_board": {"headline": dhead, "rule": dlb["rule"], "robustness": rob, "hpi_spot_checks": spot,
                           "bootstrap_reps": BOOT_REPS,
                           "min_pairs": {"pairs": MIN_PAIRS, "early": MIN_EARLY, "late": MIN_LATE},
                           "districts_with_index": {g: int((d_n[np.arange(i, nd2, 2)] >= MIN_PAIRS_DISTRICT).sum())
                                                    for i, g in enumerate(GROUPS)}},
        "breakaway": {g: {k: brk[g][k] for k in ("eligible", "above", "below", "moves_with_district_share")}
                      for g in GROUPS},
        "neighbour_separation": {g: {"pairs_within_400m": neigh_all[g]["pairs_within_400m"],
                                     "separated_pairs": neigh_all[g]["separated_pairs"],
                                     "separated_share": neigh_all[g]["separated_share"]} for g in GROUPS},
        "joint": {g: {"joint_first": lb["national"][g]["joint_first"], "joint_last": lb["national"][g]["joint_last"]}
                  for g in GROUPS},
        "ew_annualised_pct": {"all": round(float(np.exp(ew_all[-1] / Ycs_) - 1) * 100, 2),
                              "houses": round(float(np.exp(full["nat"]["logidx"][0][-1] / Ycs_) - 1) * 100, 2),
                              "flats": round(float(np.exp(full["nat"]["logidx"][1][-1] / Ycs_) - 1) * 100, 2),
                              "years": round(float(Ycs_), 4)},
        "street_model": {
            "method": "piecewise-linear street deviations from the district (1995-2001, 2002-07, 2008-15, 2016+), "
                      "empirical-Bayes ridge (Paule-Mandel prior variance per region x group x period); pair noise = "
                      "district Case-Shiller (a + b x years held) x a national price-level multiplier m(q) by "
                      "first-price bin (floor 1) x a per-street overdispersion phi (scaled inverse chi-square "
                      f"shrinkage, nu0 = {NU0:g}, floor 1); pairs with first price < {DROP_Q} x district-group-year "
                      "median left out of street fits; band = posterior sd x the split-half band scale",
            "drop_q": DROP_Q, "nu0": NU0, "q_bins": [float(x) for x in QEDGES[:-1]],
            "q_multiplier": [round(float(x), 3) for x in st["qmult"]],
            "phi_share_above_1": {g: round(float((st["phi"][st["grp"] == i] > 1).mean()), 4)
                                  for i, g in enumerate(GROUPS)},
            "low_price_pairs_dropped": full["low_price_dropped"],
            "band_calibration": calib},
        "rebuilt_rule": f"a series is rebuilt when none of its pairs with a resale in {int(STOCK_LATE)} or later is in a "
                        f"postcode that also has one of its pairs with a first sale before {int(STOCK_EARLY)}; "
                        "rebuilt series keep their line (flagged rebuilt) but leave the leaderboard and neighbours",
        "rebuilt_series": {g: int((st["rebuilt"] & (st["grp"] == i)).sum()) for i, g in enumerate(GROUPS)},
        "rebuilt_removed_from_leaderboard": {g: int((st["rebuilt"] & st["eligible_before_rebuilt_rule"]
                                                     & (st["grp"] == i)).sum()) for i, g in enumerate(GROUPS)},
        "street_keys": {"rule": "district-slug; if the name repeats in the district, every one gets -locality "
                                "(else -town) when unique among them, otherwise -first postcode",
                        "repeated_names": dup_names, "streets_with_suffix": dup_streets},
        "cases": cases,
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
    # ---- street_model.json: every setting of the street fit, read from the code, and a seeded district sample
    import inspect

    from districts import BOOT_SEED

    sm_ctx = {
        "groups": GROUPS, "rg_codes": rg_codes, "district_code": district_code, "dist_rgn_i": dist_rgn_i,
        "cutoff": cut, "periods": periods, "tc": tc, "redev_min": REDEV_MIN,
        "pair_order_sql": street_model.order_sql(inspect.getsource(load)),
        "cluster_km": CLUSTER_KM, "min_pairs_street": MIN_PAIRS_STREET, "stock_early": STOCK_EARLY,
        "stock_late": STOCK_LATE, "neighbour_km": NEIGHBOUR_KM, "iters": inspect.signature(fit_streets)
        .parameters["iters"].default, "cal_seeds": CAL_SEEDS, "cal_min_nb": CAL_MIN_NB, "band_scale": band_cal,
        "boot_reps": BOOT_REPS, "boot_seed": BOOT_SEED, "full_hist": st["history"], "cal": cal_ctx,
        "dist": {k: full["dist"][k] for k in ("logidx", "var", "a", "b", "n")},
        "nat_logidx": full["nat"]["logidx"],
        "hold": hold_ctx, "hold_summary": {k: hold[k] for k in ("test_pairs", "test_pairs_on_indexed_streets",
                                                                 "street_subset", "by_group")},
        "neigh_check": {g: {k: neigh_all[g][k] for k in ("pairs_within_400m", "separated_pairs")} for g in GROUPS},
        "st": {"du": st["du"], "grp": st["grp"], "pairs": st["pairs"], "phi": st["phi"], "eligible": elig,
               "eligible_before": st["eligible_before_rebuilt_rule"], "rebuilt": st["rebuilt"],
               "key": [cl_key[int(c)] for c in s_cl], "name": [str(cl_name[int(c)]) for c in s_cl],
               "lat": cl_lat[s_cl], "lon": cl_lon[s_cl], "cs_ann": cs_ann, "cs_lo": cs_lo, "cs_hi": cs_hi,
               "pg_ann": pg_ann, "pg_d": pg_d, "xd_lo": xd_lo, "xd_hi": xd_hi},
    }
    street_model.save_ctx(sm_ctx)
    sm_written = street_model.write(sm_ctx)
    written = {
        "cpi.json": write_json(PUBLIC / "cpi.json", cpi_json),
        "leaderboard.json": write_json(PUBLIC / "leaderboard.json",
                                       {"span": dlb["span"], "street_rule": lb["rule"], "districts": dlb,
                                        "breakaway": brk}),
        "district-ranks.json": write_json(PUBLIC / "district-ranks.json", ranks_out),
        "national.json": write_json(PUBLIC / "national.json", national),
        "summary.json": write_json(PUBLIC / "summary.json", summary),
        "districts.json": write_json(PUBLIC / "districts.json",
                                     sorted(k.upper() for k in manifest["districts"])),
        **sm_written,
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
