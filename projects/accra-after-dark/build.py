# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "shapely", "pyproj", "pillow", "topojson"]
# ///
"""accra-after-dark: derive what the page needs from data/raw/ into data/public/
and the map frames into public/trends-data/accra-after-dark/v1/.

Run from the repo root:  uv run projects/accra-after-dark/build.py [--frames-only accra]

Every number the page states comes from here. The method, in order:

1. Pixels. VNP46A3 Collection 2 (Suomi NPP, monthly), NearNadir_Composite_Snow_Free
   radiance (nW/cm2/sr) on the 15 arc-second grid. A pixel-month is VALID when its
   quality flag is 0 (good) or 1 (poor) and its radiance is not fill. Gap-filled
   pixels (flag 2) repeat an older month's value, so they are never used.
2. Areas. Pixels whose centre falls inside the GHSL Urban Centre Database R2024A
   polygon (2025 extent) of each city; geoBoundaries GHA ADM2 (CC BY 4.0) districts in Greater
   Accra.
3. Sum of lights (SOL) per area-month, by a ratio estimator: the sum over valid
   pixels, plus each invalid pixel's reference value (its median valid radiance
   in the same calendar year; the whole record if none) scaled by the month's ratio
   of valid radiance to the valid pixels' reference. When the missing pixels are
   typical of the area this equals (mean valid radiance x pixel count); it corrects
   for clouds that hide the bright centre more than the dark edge, or vice versa.
4. Coverage rule. A month where under COVERAGE_MIN of the area's pixels are valid
   is a gap (null), not an estimate.
5. Counterfactual for Accra (a synthetic control fitted around the crisis): log SOL
   of Accra = intercept + Accra month-of-year effects + a weighted average of the
   donor cities' log SOL, weights >= 0 summing to 1, least squares over months
   outside every Ghana outage period in analysis/outages.csv (and outside the other
   cities' listed outage periods). Donor gaps are filled by linear interpolation of
   their log SOL in time. Gap = actual - counterfactual (in log; reported as %).
   Band = 5th to 95th percentile of the fit residuals.
   Placebos: in space (each donor as if treated, fitted on the other donors) and
   in time (fake 12-month windows in the clean years).
6. Robustness grid (model.json sensitivity.grid): the counterfactual refitted under
   every alternative the crew tried (donor pool, fit window, coverage rule, estimator,
   trend, seasons); the July 2015 gap and 2015 mean gap of each, and their ranges.
7. Model-free checks: year-on-year change of every month (model.json yearOnYear);
   2016 against 2015; the daily dark-pixel share (VNP46A2, per-pixel anomaly against
   a July 2014/2016/2017 baseline, Accra against Abidjan; model.json darkShare).
8. Districts: every month of 2015 against the mean of the same months of 2014 and
   2016 (growth-adjusted), ranked among mostly urban districts; written to
   districts.json and to the map overlay public/trends-data/accra-after-dark/v1/
   accra-districts.geojson.
"""

from __future__ import annotations

import csv
import datetime as dt
import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RAW = HERE / "data" / "raw"
PUBLIC = HERE / "data" / "public"
FRAMES = ROOT / "public" / "trends-data" / "accra-after-dark" / "v1"
BUDGET_BYTES = 1048576  # kit/cli/budgets.mjs, template "map-story"
FRAMES_BUDGET = 6 * 1024 * 1024
PX = 240

NN = "NearNadir_Composite_Snow_Free"
AA = "AllAngle_Composite_Snow_Free"
LWM = "Land_Water_Mask"
COVERAGE_MIN = 0.5
LOCAL_YEARS = 3  # each counterfactual is fitted on clean months within 3 years of the period tested
MAP_VIEWS = ["accra", "lagos", "abidjan", "dakar"]
DONORS = ["abidjan", "dakar", "lagos", "ibadan", "abuja", "kano", "portharcourt", "douala", "bamako"]
# Fetched but not donors: Freetown and Monrovia (Ebola epidemic 2014-2016, a shock of their own inside
# the treatment window), Kumasi (Ghana, treated). They stay in series.json.
DISTRICT_MONTHS = [f"2015-{i:02d}" for i in range(1, 13)]  # the districts' dimming: all of 2015
LIT_THRESHOLDS = [5.0, 20.0, 50.0]  # nW/cm2/sr; 20 is the headline (at 5, 2025 fills the 2025-extent polygon)
FLOOR = 1.0  # nW/cm2/sr, the frames' encoding floor (map only)
VIEW_MARGIN = 0.15  # degrees around the GHSL polygon in the city map views
COAST_FACTOR = 3  # coast view: 3 x 3 native pixels = 1/80 degree
SEED = 20261213


# ------------------------------------------------------------------ utils --

def windows() -> dict:
    return json.loads((RAW / "windows.json").read_text(encoding="utf-8"))


def month_of(fname: str) -> str:
    ydoy = fname.split(".")[1]
    d = dt.date(int(ydoy[1:5]), 1, 1) + dt.timedelta(int(ydoy[5:8]) - 1)
    return d.isoformat()[:7]


def day_of(fname: str) -> str:
    ydoy = fname.split(".")[1]
    return (dt.date(int(ydoy[1:5]), 1, 1) + dt.timedelta(int(ydoy[5:8]) - 1)).isoformat()


def year_of(fname: str) -> str:
    return fname.split(".")[1][1:5]


def stack(product: str, key: str, fields: list[str], period=month_of) -> tuple[list[str], dict[str, np.ndarray]]:
    """Stitch every cached granule of `product` for window `key` into [T, H, W] arrays.
    A period is kept only when every tile the window touches is present."""
    w = windows()[key]
    H, W = w["r1"] - w["r0"], w["c1"] - w["c0"]
    ntiles = len({(v, h) for v in range(w["r0"] // 2400, (w["r1"] - 1) // 2400 + 1)
                  for h in range(w["c0"] // 2400, (w["c1"] - 1) // 2400 + 1)})
    acc: dict[str, dict] = {}
    for f in sorted((RAW / product.lower()).glob("*/*.npz")):
        if f.name.endswith(".part.npz"):
            continue
        with np.load(f) as z:
            if f"{key}/_origin" not in z.files:
                continue
            p = period(f.name)
            d = acc.setdefault(p, {"n": 0})
            d["n"] += 1
            gr0, gc0 = z[f"{key}/_origin"]
            r, c = gr0 - w["r0"], gc0 - w["c0"]
            for fld in fields:
                a = z[f"{key}/{fld}"]
                if fld not in d:
                    fill = np.nan if a.dtype.kind == "f" else np.iinfo(a.dtype).max
                    d[fld] = np.full((H, W), fill, dtype=a.dtype)
                d[fld][r:r + a.shape[0], c:c + a.shape[1]] = a
    periods = sorted(p for p, d in acc.items() if d["n"] == ntiles)
    missing = sorted(p for p, d in acc.items() if d["n"] != ntiles)
    if missing:
        print(f"build.py: {product} {key}: {len(missing)} periods with missing tiles skipped: {missing[:6]}")
    out = {fld: np.stack([acc[p][fld] for p in periods]) for fld in fields} if periods else {}
    return periods, out


def valid_mask(rad: np.ndarray, q: np.ndarray, good_only: bool = False) -> np.ndarray:
    ok = (q == 0) if good_only else ((q == 0) | (q == 1))
    return ok & np.isfinite(rad) & (rad >= 0)


def pixel_centres(key: str) -> tuple[np.ndarray, np.ndarray]:
    w = windows()[key]
    lon = (np.arange(w["c0"], w["c1"]) + 0.5) / PX - 180
    lat = 90 - (np.arange(w["r0"], w["r1"]) + 0.5) / PX
    return np.meshgrid(lon, lat)


def ghsl_polygons() -> dict:
    import sqlite3

    from pyproj import Transformer
    from shapely import transform, wkb

    tr = Transformer.from_crs("ESRI:54009", "EPSG:4326", always_xy=True)
    con = sqlite3.connect(RAW / "boundaries" / "GHS_UCDB_REGION_SUB_SAHARAN_AFRICA_R2024A.gpkg")
    out = {}
    for key, w in windows().items():
        if "ghsl_id" not in w:
            continue
        blob = con.execute('select geom from "GHSL_UCDB_THEME_GENERAL_CHARACTERISTICS_GLOBE_R2024A" '
                           "where ID_UC_G0=?", (w["ghsl_id"],)).fetchone()[0]
        env = (blob[3] >> 1) & 0b111
        g = wkb.loads(bytes(blob[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]:]))
        out[key] = transform(g, lambda xy: np.column_stack(tr.transform(xy[:, 0], xy[:, 1])))
    return out


def area_mask(key: str, geom) -> np.ndarray:
    import shapely

    X, Y = pixel_centres(key)
    return shapely.contains_xy(geom, X, Y)


def pixel_km2(key: str) -> np.ndarray:
    _, Y = pixel_centres(key)
    return (111.32 / PX) ** 2 * np.cos(np.radians(Y)) * 1.0  # small-pixel approximation on the sphere


def months_range(a: str, b: str) -> list[str]:
    y, m = int(a[:4]), int(a[5:7])
    out = []
    while f"{y:04d}-{m:02d}" <= b:
        out.append(f"{y:04d}-{m:02d}")
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return out


def rnd(x, nd=4):
    if x is None or (isinstance(x, float) and not math.isfinite(x)):
        return None
    return float(f"{x:.{nd}g}")


# ------------------------------------------------------------ area series --

def sol_series(rad: np.ndarray, q: np.ndarray, area: np.ndarray, months: list[str], good_only=False) -> dict:
    """Ratio-estimator sum of lights per month over `area` (see module docstring)."""
    T = rad.shape[0]
    R = rad[:, area]
    Q = q[:, area]
    V = valid_mask(R, Q, good_only)
    N = area.sum()
    Rv = np.where(V, R, np.nan)
    allmed = np.nanmedian(Rv, axis=0)
    allmed = np.where(np.isfinite(allmed), allmed, 0.0)
    years = np.array([m[:4] for m in months])
    ref = np.empty_like(R)
    for y in np.unique(years):
        sel = years == y
        with np.errstate(all="ignore"):
            med = np.nanmedian(Rv[sel], axis=0)
        ref[sel] = np.where(np.isfinite(med), med, allmed)
    sol, cov = [], []
    for t in range(T):
        v = V[t]
        c = v.sum() / N
        cov.append(c)
        if v.sum() == 0:
            sol.append(np.nan)
            continue
        sv, rv, rm = R[t, v].sum(), ref[t, v].sum(), ref[t, ~v].sum()
        ratio = sv / rv if rv > 0 else 1.0
        sol.append(sv + ratio * rm)
    sol = np.array(sol)
    cov = np.array(cov)
    return {
        "sol": sol, "coverage": cov, "gap": cov < COVERAGE_MIN,
        "good": (Q == 0).mean(axis=1), "poor": (Q == 1).mean(axis=1), "gapfilled": (Q == 2).mean(axis=1),
        "fill": 1 - ((Q == 0) | (Q == 1) | (Q == 2)).mean(axis=1),
        "simple": np.array([np.nanmean(np.where(V[t], R[t], np.nan)) * N if V[t].any() else np.nan for t in range(T)]),
    }


# ------------------------------------------------------------ outages -----

def covers_accra(r: dict) -> bool:
    """An outages.csv row covers Accra when it is in Ghana and its city_scope is national or names
    Accra ("Accra East and West, Ashanti, Volta, ..." does; "Volta and Oti regions" and "parts of Ghana"
    do not). The model's fit excludes every listed period in any case (outage_months: anyc)."""
    scope = r["city_scope"].lower()
    return r["country"] == "Ghana" and ("national" in scope or "accra" in scope)


def outage_months() -> tuple[list[dict], set[str], set[str]]:
    """Rows of analysis/outages.csv; months touched by a Ghana period that covers Accra;
    months touched by any listed period (all countries)."""
    path = HERE / "analysis" / "outages.csv"
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    ghana, anyc = set(), set()
    for r in rows:
        a = r["start"][:7]
        b = (r["end"] or r["start"])[:7]
        ms = months_range(a, b)
        anyc.update(ms)
        if covers_accra(r):
            ghana.update(ms)
    return rows, ghana, anyc


# ------------------------------------------------------------ the model ---

def interp_log(y: np.ndarray) -> np.ndarray:
    """Linear interpolation of a log series across gaps; flat beyond the ends."""
    x = np.arange(len(y))
    ok = np.isfinite(y)
    return np.interp(x, x[ok], y[ok])


def nuisance(T: int, moy: np.ndarray, seasonal: bool = True, trend: bool = True) -> np.ndarray:
    """Columns the treated city gets on top of the donor average: an intercept, a linear
    trend (years from Jan 2012) and two annual harmonics for seasonality (harmattan dust
    Dec-Feb, rainy-season cloud), i.e. sin/cos of 2*pi*month/12 and 4*pi*month/12."""
    cols = [np.ones(T)]
    if trend:
        cols.append(np.arange(T) / 12.0)
    if seasonal:
        for k in (1, 2):
            cols += [np.sin(2 * np.pi * k * moy / 12), np.cos(2 * np.pi * k * moy / 12)]
    return np.column_stack(cols)


def fit_sc(yt: np.ndarray, Yd: np.ndarray, Z: np.ndarray, fit: np.ndarray) -> dict:
    """y_t = Z_t b + sum_j w_j Y_jt, w >= 0, sum w = 1, least squares on the `fit` months.
    Z (intercept, trend, harmonics) is partialled out over the fit months (Frisch-Waugh);
    the simplex constraint by the standard heavily-weighted sum-to-one row in
    non-negative least squares; then b by least squares given w."""
    from scipy.optimize import nnls

    f = fit & np.isfinite(yt)
    yt_f, Yd_f, Z_f = yt[f], Yd[f], Z[f]
    P = Z_f @ np.linalg.pinv(Z_f)

    yd_, Xd_ = yt_f - P @ yt_f, Yd_f - P @ Yd_f
    lam = 1e4
    A = np.vstack([Xd_, lam * np.ones((1, Yd.shape[1]))])
    bb = np.concatenate([yd_, [lam]])
    w, _ = nnls(A, bb, maxiter=5000)
    w = w / w.sum()
    beta = np.linalg.lstsq(Z_f, yt_f - Yd_f @ w, rcond=None)[0]
    pred = Yd @ w + Z @ beta
    resid = yt - pred
    rf = resid[f]
    return {"w": w, "beta": beta, "pred": pred, "resid": resid, "rmse_fit": float(np.sqrt(np.mean(rf ** 2))),
            "q05": float(np.quantile(rf, 0.05)), "q95": float(np.quantile(rf, 0.95)), "n_fit": int(f.sum())}


# ---------------------------------------------------------------- frames ---

class Enc:
    def __init__(self, floor: float, ceil: float):
        self.floor, self.ceil = floor, ceil
        self.l0, self.l1 = math.log10(floor), math.log10(ceil)

    def encode(self, rad: np.ndarray, nodata: np.ndarray) -> np.ndarray:
        with np.errstate(all="ignore"):
            v = 1 + np.round((np.log10(np.maximum(rad, 1e-9)) - self.l0) / (self.l1 - self.l0) * 253)
        v = np.clip(v, 1, 254)
        v = np.where(rad < self.floor, 0, v)
        v = np.where(nodata, 255, v)
        return v.astype(np.uint8)

    def decode(self, v):
        return 10 ** (self.l0 + (v - 1) / 253 * (self.l1 - self.l0))


def save_png(arr: np.ndarray, path: Path) -> None:
    from PIL import Image

    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, mode="L").save(path, optimize=True, compress_level=9)


def write_atlases(view: str, frames: list[np.ndarray]) -> list[dict]:
    h, w = frames[0].shape
    cols = max(1, 4096 // w)
    rows_max = max(1, 4096 // h)
    per = cols * rows_max
    out = []
    for a, first in enumerate(range(0, len(frames), per)):
        chunk = frames[first:first + per]
        c = min(cols, len(chunk))
        rows = math.ceil(len(chunk) / c)
        atlas = np.zeros((rows * h, c * w), dtype=np.uint8)
        for k, fr in enumerate(chunk):
            r0, c0 = (k // c) * h, (k % c) * w
            atlas[r0:r0 + h, c0:c0 + w] = fr
        name = f"{view}-{a}.png"
        save_png(atlas, FRAMES / name)
        out.append({"file": name, "first": first, "count": len(chunk), "cols": c})
    return out


def city_view(key: str, enc: Enc, months: list[str], label: str) -> dict:
    """A map view: the GHSL polygon's bounds plus VIEW_MARGIN degrees, cropped from the fetched window."""
    periods, d = stack("VNP46A3", key, [NN, f"{NN}_Quality", LWM])
    w = windows()[key]
    b = w["polygon_bounds"]
    r0 = max(w["r0"], math.floor((90 - b[3] - VIEW_MARGIN) * PX)) - w["r0"]
    r1 = min(w["r1"], math.ceil((90 - b[1] + VIEW_MARGIN) * PX)) - w["r0"]
    c0 = max(w["c0"], math.floor((b[0] - VIEW_MARGIN + 180) * PX)) - w["c0"]
    c1 = min(w["c1"], math.ceil((b[2] + VIEW_MARGIN + 180) * PX)) - w["c0"]
    rad, q = d[NN][:, r0:r1, c0:c1], d[f"{NN}_Quality"][:, r0:r1, c0:c1]
    lwm = d[LWM][-1][r0:r1, c0:c1]
    land = (lwm == 1) | (lwm == 2)
    idx = {p: i for i, p in enumerate(periods)}
    frames, valid, kept = [], [], []
    for m in months:
        if m not in idx:
            continue
        t = idx[m]
        nod = ~valid_mask(rad[t], q[t])
        frames.append(enc.encode(np.nan_to_num(rad[t], nan=0.0), nod))
        valid.append(round(float((~nod[land]).mean()), 3))
        kept.append(m)
    gr0, gc0 = w["r0"] + r0, w["c0"] + c0
    bbox = [gc0 / PX - 180, 90 - (w["r0"] + r1) / PX, (w["c0"] + c1) / PX - 180, 90 - gr0 / PX]
    mask_name = f"{key}-mask.png"
    save_png(np.where(land, 255, 0).astype(np.uint8), FRAMES / mask_name)
    return {"id": key, "label": label, "cadence": "monthly", "periods": kept,
            "bbox": [round(x, 6) for x in bbox], "width": int(rad.shape[2]), "height": int(rad.shape[1]),
            "atlases": write_atlases(key, frames), "mask": mask_name, "valid": valid}


def coast_view(enc: Enc) -> dict | None:
    periods, d = stack("VNP46A4", "coast", [NN, f"{NN}_Quality", LWM], period=year_of)
    if not periods:
        print("build.py: no VNP46A4 coast data yet; coast view skipped")
        return None
    k = COAST_FACTOR
    rad, q = d[NN], d[f"{NN}_Quality"]
    T, H, W = rad.shape
    h, w = H // k, W // k
    lwm = d[LWM][-1][:h * k, :w * k].reshape(h, k, w, k)
    land = ((lwm == 1) | (lwm == 2)).mean(axis=(1, 3)) >= 0.5
    frames, valid = [], []
    for t in range(T):
        v = valid_mask(rad[t], q[t])[:h * k, :w * k].reshape(h, k, w, k)
        r = np.where(v, np.nan_to_num(rad[t][:h * k, :w * k]).reshape(h, k, w, k), 0)
        n = v.sum(axis=(1, 3))
        with np.errstate(all="ignore"):
            mean = r.sum(axis=(1, 3)) / n
        nod = n < (k * k + 1) // 2  # fewer than 5 of 9 valid native pixels
        frames.append(enc.encode(np.nan_to_num(mean), nod))
        valid.append(round(float((~nod[land]).mean()), 3))
    save_png(np.where(land, 255, 0).astype(np.uint8), FRAMES / "coast-mask.png")
    bb = windows()["coast"]["bbox"]
    return {"id": "coast", "label": "Dakar to Lagos", "cadence": "annual", "periods": periods,
            "bbox": [round(x, 6) for x in bb], "width": w, "height": h,
            "atlases": write_atlases("coast", frames), "mask": "coast-mask.png", "valid": valid,
            "product": "VNP46A4 C2 NearNadir_Composite_Snow_Free (annual), mean of valid native pixels in 3x3 blocks"}


def encoding_from_data(keys: list[str]) -> Enc:
    """floor: 1 nW/cm2/sr. Below it the monthly composite over dark ground is mostly noise
    (the share of valid water and land pixel-months under it is recorded in model.json,
    frames.floorCheck), and drawing it as dark keeps the frames small. The floor affects
    the map only; every statistic uses the full radiance.
    ceil: the 99.9th percentile of valid radiance over the pixels inside the four map
    cities' GHSL polygons, every month, rounded up to two significant figures, so only the
    very brightest city pixels saturate. One encoding for every view."""
    polys = ghsl_polygons()
    city, water, land = [], [], []
    for key in keys:
        _, d = stack("VNP46A3", key, [NN, f"{NN}_Quality", LWM])
        v = valid_mask(d[NN], d[f"{NN}_Quality"])
        a = area_mask(key, polys[key])
        city.append(d[NN][:, a][v[:, a]])
        lwm = d[LWM]
        isl = (lwm == 1) | (lwm == 2)
        land.append(d[NN][v & isl])
        water.append(d[NN][v & ~isl & (lwm != 255)])
    c, l_, w = np.concatenate(city), np.concatenate(land), np.concatenate(water)

    def up2(x):  # round up to two significant figures
        e = math.floor(math.log10(x)) - 1
        return math.ceil(x / 10 ** e) * 10 ** e

    enc = Enc(FLOOR, float(up2(np.percentile(c, 99.9))))
    enc.check = {"waterShareBelowFloor": round(float(np.mean(w < FLOOR)), 4),
                 "landShareBelowFloor": round(float(np.mean(l_ < FLOOR)), 4),
                 "cityP99_9": round(float(np.percentile(c, 99.9)), 1),
                 "cityShareAboveCeil": round(float(np.mean(c > enc.ceil)), 5)}
    print(f"build.py: encoding floor {enc.floor}, ceil {enc.ceil}, check {enc.check}")
    return enc


def last_real_month(keys: list[str]) -> str:
    """The latest month in which at least one map city has 5% or more valid pixels in its
    polygon: a month whose every pixel is gap-filled (as Nov 2026 was on 13 Dec 2026)
    has no new observations and is left off the timeline."""
    polys = ghsl_polygons()
    best = None
    for key in keys:
        per, d = stack("VNP46A3", key, [NN, f"{NN}_Quality"])
        a = area_mask(key, polys[key])
        v = valid_mask(d[NN], d[f"{NN}_Quality"])[:, a].mean(axis=1)
        ok = [p for p, x in zip(per, v) if x >= 0.05]
        best = max(best or ok[-1], ok[-1])
    return best


def write_frames(keys: list[str], enc: Enc, months: list[str], with_coast: bool) -> None:
    labels = {"accra": "Accra", "lagos": "Lagos", "abidjan": "Abidjan", "dakar": "Dakar"}
    views = [city_view(k, enc, months, labels[k]) for k in keys]
    if with_coast:
        cv = coast_view(enc)
        if cv:
            views.append(cv)
    doc = {
        "version": 1,
        "product": "VNP46A3 C2 NearNadir_Composite_Snow_Free",
        "encoding": {"scale": "log10", "floor": enc.floor, "ceil": enc.ceil, "zero": 0, "nodata": 255},
        "months": months,
        "views": views,
    }
    FRAMES.mkdir(parents=True, exist_ok=True)
    (FRAMES / "frames.json").write_text(json.dumps(doc, separators=(",", ":")) + "\n", encoding="utf-8")


# ------------------------------------------------------------ analysis -----

def to_months(periods: list[str], arr: np.ndarray, months: list[str]) -> np.ndarray:
    out = np.full(len(months), np.nan)
    idx = {m: i for i, m in enumerate(months)}
    for p, v in zip(periods, arr):
        if p in idx:
            out[idx[p]] = v
    return out


def city_series(key: str, geom, months: list[str]) -> dict:
    periods, d = stack("VNP46A3", key, [NN, f"{NN}_Quality", AA, f"{AA}_Quality"])
    area = area_mask(key, geom)
    nn = sol_series(d[NN], d[f"{NN}_Quality"], area, periods)
    good = sol_series(d[NN], d[f"{NN}_Quality"], area, periods, good_only=True)
    aa = sol_series(d[AA], d[f"{AA}_Quality"], area, periods)
    out = {"pixels": int(area.sum()), "km2": float(pixel_km2(key)[area].sum())}
    for name, ser in (("nn", nn), ("good", good), ("aa", aa)):
        for f in ("sol", "coverage", "simple"):
            out[f"{name}_{f}"] = to_months(periods, ser[f], months)
    for f in ("good", "poor", "gapfilled", "fill"):
        out[f"share_{f}"] = to_months(periods, nn[f], months)
    # gaps: coverage rule (and a missing granule is a gap too)
    for name in ("nn", "good", "aa"):
        cov = out[f"{name}_coverage"]
        out[f"{name}_sol_all"] = out[f"{name}_sol"].copy()  # before the coverage rule (robustness grid)
        out[f"{name}_sol"] = np.where(np.isfinite(cov) & (cov >= COVERAGE_MIN), out[f"{name}_sol"], np.nan)
        out[f"{name}_simple"] = np.where(np.isfinite(cov) & (cov >= COVERAGE_MIN), out[f"{name}_simple"], np.nan)
    # lit area: per-pixel median of valid near-nadir radiance in each calendar year (>= 3 valid months)
    rad, q = d[NN], d[f"{NN}_Quality"]
    V = valid_mask(rad, q)
    km2 = pixel_km2(key)
    years = np.array([p[:4] for p in periods])
    lit = {}
    for y in sorted(set(years)):
        sel = years == y
        if sel.sum() < 12:
            continue
        R = np.where(V[sel], rad[sel], np.nan)
        n = V[sel].sum(axis=0)
        with np.errstate(all="ignore"):
            med = np.nanmedian(R, axis=0)
        ok = area & (n >= 3)
        lit[y] = {"known_share": float(ok.sum() / area.sum()),
                  **{f"{t:g}": float(km2[ok & (med >= t)].sum()) for t in LIT_THRESHOLDS}}
    out["lit"] = lit
    return out


def run_model(yt, donors_log, Z, fit_mask):
    Yd = np.column_stack([interp_log(c) for c in donors_log])
    return fit_sc(yt, Yd, Z, fit_mask)


def pct(x):
    return (math.exp(x) - 1) * 100


def robustness_grid(S, months, midx, moy, fit_base, fit_crisis, span, anyc, dw, y2015) -> list[dict]:
    """Re-run Accra's counterfactual under every alternative the crew (forensic accountant, journalist)
    tried, and record the July 2015 gap and the 2015 mean gap of each. Same estimator as the headline
    (fit_sc), except "no donors", which is least squares on the intercept, trend and harmonics alone."""
    T = len(months)

    def logs_cov(k, cov_min, kind="nn"):
        s, c = S[k][f"{kind}_sol_all"], S[k][f"{kind}_coverage"]
        with np.errstate(all="ignore"):
            return np.log(np.where(np.isfinite(c) & (c >= cov_min), s, np.nan))

    def one(name, group, donors=DONORS, fit=None, cov_min=COVERAGE_MIN, kind="nn", seasonal=True, trend=True,
            yt=None):
        fit = fit_crisis if fit is None else fit
        yt = logs_cov("accra", cov_min, kind) if yt is None else yt
        Z = nuisance(T, moy, seasonal, trend)
        if not donors:
            f = fit & np.isfinite(yt)
            beta = np.linalg.lstsq(Z[f], yt[f], rcond=None)[0]
            r, w, nfit = yt - Z @ beta, {}, int(f.sum())
        else:
            Mv = run_model(yt, [logs_cov(d, cov_min, kind) for d in donors], Z, fit)
            r, nfit = Mv["resid"], Mv["n_fit"]
            w = {d: rnd(float(x), 4) for d, x in zip(donors, Mv["w"]) if x > 1e-4}
        ok = np.isfinite(r)
        y5, d14 = y2015[ok[y2015]], dw[ok[dw]]
        deep = int(d14[np.argmin(r[d14])])
        j = midx["2015-07"]
        return {"name": name, "group": group, "jul2015GapPct": rnd(pct(r[j]), 4) if ok[j] else None,
                "mean2015GapPct": rnd(pct(float(np.mean(r[y5]))), 4), "n2015": int(len(y5)),
                "deepestMonth2014_15": months[deep], "deepestGapPct": rnd(pct(r[deep]), 4), "nFit": nfit,
                "donors": list(donors), "weights": w}

    G = [one("baseline (the page's model)", "baseline")]
    for d in DONORS:
        G.append(one(f"leave out {d}", "donors", donors=[x for x in DONORS if x != d]))
    G.append(one("leave out bamako and douala", "donors", donors=[x for x in DONORS if x not in ("bamako", "douala")]))
    G.append(one("Nigerian donors only (lagos, ibadan, abuja, kano, portharcourt)", "donors",
                 donors=["lagos", "ibadan", "abuja", "kano", "portharcourt"]))
    G.append(one("coastal donors only (abidjan, lagos, portharcourt, douala, dakar)", "donors",
                 donors=["abidjan", "lagos", "portharcourt", "douala", "dakar"]))
    G.append(one("with freetown and monrovia (11 donors)", "donors", donors=DONORS + ["freetown", "monrovia"]))
    G.append(one("no donors (Accra's own trend and seasons only)", "donors", donors=[]))
    G.append(one("fit 2016-2018 only (no pre-period)", "fitWindow", fit=fit_base & span("2016-01", "2018-12")))
    G.append(one("fit 2016-2019 only", "fitWindow", fit=fit_base & span("2016-01", "2019-12")))
    G.append(one("fit 2017-2019 (2016 out of sample)", "fitWindow", fit=fit_base & span("2017-01", "2019-12")))
    G.append(one("fit Jan-Jul 2012 + 2017-2018 (2016 out of sample)", "fitWindow",
                 fit=fit_base & (span("2012-01", "2012-07") | span("2017-01", "2018-12"))))
    G.append(one("local 2 years (Jan-Jul 2012 + 2016-2017)", "fitWindow", fit=fit_base & span("2012-01", "2017-12")))
    G.append(one("local 4 years (to 2019)", "fitWindow", fit=fit_base & span("2012-01", "2019-12")))
    G.append(one("local 5 years (to 2020)", "fitWindow", fit=fit_base & span("2012-01", "2020-12")))
    # pre-period only: Jan 2012-Jan 2014, the 2012-13 Ghana shedding months counted as clean (there is no
    # other pre-period), other countries' listed outages still excluded; 2014-2016 all out of sample
    pre = span("2012-01", "2014-01") & ~np.array([m in anyc and m[:4] not in ("2012", "2013") for m in months])
    G.append(one("pre-period only, Jan 2012-Jan 2014 (all of 2014-2016 out of sample)", "fitWindow", fit=pre))
    G.append(one("pre-period only, no trend", "fitWindow", fit=pre, trend=False))
    for c in (0.3, 0.4, 0.6, 0.7, 0.8, 0.9):
        G.append(one(f"coverage rule {c:.0%} (every city)", "coverage", cov_min=c))
    with np.errstate(all="ignore"):
        simple = np.log(S["accra"]["nn_simple"])
    G.append(one("simple estimator for Accra (mean valid radiance x pixel count)", "estimator", yt=simple))
    G.append(one("all-angle composite (every city)", "estimator", kind="aa"))
    G.append(one("no trend", "estimator", trend=False))
    G.append(one("no seasons", "estimator", seasonal=False))
    return G


def run() -> None:
    import shapely

    t0 = dt.datetime.now()
    W = windows()
    polys = ghsl_polygons()
    months = months_range("2012-01", last_real_month(MAP_VIEWS))
    T = len(months)
    midx = {m: i for i, m in enumerate(months)}
    moy = np.array([int(m[5:7]) - 1 for m in months])
    keys = [k for k, w in W.items() if "ghsl_id" in w]
    S = {k: city_series(k, polys[k], months) for k in keys}
    print(f"build.py: series for {len(S)} areas ({(dt.datetime.now() - t0).seconds} s)")

    rows, ghana, anyc = outage_months()
    crisis = set(months_range("2012-08", "2015-12"))
    excl = ghana | anyc | crisis
    in_excl = np.array([m in excl for m in months])
    fit_base = ~in_excl

    def span(a, b):
        out = np.zeros(T, dtype=bool)
        for m in months_range(a, b):
            if m in midx:
                out[midx[m]] = True
        return out

    # local fit windows: up to LOCAL_YEARS either side of the period being tested
    fit_crisis = fit_base & span("2012-01", f"{2015 + LOCAL_YEARS}-12")
    fit_late = fit_base & span(f"{2024 - LOCAL_YEARS}-01", months[-1])

    def logs(k, kind="nn"):
        with np.errstate(all="ignore"):
            return np.log(S[k][f"{kind}_sol"])

    def model_for(target, donors, kind="nn", fit=None, seasonal=True, trend=True):
        fit = fit_crisis if fit is None else fit
        yt = logs(target, kind)
        return run_model(yt, [logs(d, kind) for d in donors], nuisance(T, moy, seasonal, trend), fit)

    M = model_for("accra", DONORS)
    y = logs("accra")
    resid = M["resid"]
    lo, hi = M["q05"], M["q95"]
    ok = np.isfinite(resid)

    def window_idx(a, b):
        return np.array([midx[m] for m in months_range(a, b) if m in midx])

    cw = window_idx("2012-08", "2015-12")
    cw_ok = cw[ok[cw]]
    deep_first = int(cw_ok[np.argmin(resid[cw_ok])])  # anywhere Aug 2012-Dec 2015
    dw = window_idx("2014-01", "2015-12")  # the 2014-2015 dumsor, the story's crisis
    dw_ok = dw[ok[dw]]
    deep = int(dw_ok[np.argmin(resid[dw_ok])])
    e12 = window_idx("2012-08", "2013-12")
    e12_ok = e12[ok[e12]]
    deep_1213 = int(e12_ok[np.argmin(resid[e12_ok])])
    y2015 = window_idx("2015-01", "2015-12")
    y2015_ok = y2015[ok[y2015]]
    gap2015 = float(np.mean(resid[y2015_ok]))
    w1416 = window_idx("2014-01", "2016-12")
    below = [months[i] for i in w1416 if ok[i] and resid[i] < lo]
    below_cw = [months[i] for i in cw if ok[i] and resid[i] < lo]
    # recovery: first month after the deepest whose gap is inside the band and stays there for 3 valid months
    rec = None
    vi = [i for i in range(deep + 1, T) if ok[i]]
    for j, i in enumerate(vi):
        nxt = vi[j:j + 3]
        if len(nxt) == 3 and all(resid[k] >= lo for k in nxt):
            rec = i
            break
    months_to_rec = (rec - deep) if rec is not None else None

    # robustness grid: the July 2015 gap and the 2015 mean gap under every hostile choice the crew tried
    grid = robustness_grid(S, months, midx, moy, fit_base, fit_crisis, span, anyc, dw, y2015)

    # year on year, model-free: each month's SOL against the same month a year earlier, both valid
    acc_sol = S["accra"]["nn_sol"]
    yoy_all = {months[t]: float((acc_sol[t] / acc_sol[t - 12] - 1) * 100) for t in range(12, T)
               if np.isfinite(acc_sol[t]) and np.isfinite(acc_sol[t - 12])}
    yoy_sorted = sorted(yoy_all.items(), key=lambda kv: kv[1])
    yoy_after16 = min(((m, v) for m, v in yoy_all.items() if m >= "2017-01"), key=lambda kv: kv[1])

    # 2024 and 2026 tests
    def test(ms, kind="nn", model=M):
        out = []
        for m in ms:
            i = midx.get(m)
            r = model["resid"][i] if i is not None else np.nan
            out.append({"month": m, "gapPct": rnd(pct(r)) if np.isfinite(r) else None,
                        "belowBand": bool(np.isfinite(r) and r < model["q05"]),
                        "coverage": rnd(S["accra"][f"{kind}_coverage"][i], 3) if i is not None else None})
        return out

    Mg = model_for("accra", DONORS, "good")
    Ma = model_for("accra", DONORS, "aa")
    M0 = model_for("accra", DONORS, seasonal=False)
    Mnt = model_for("accra", DONORS, trend=False)
    Mfull = model_for("accra", DONORS, fit=fit_base)  # one fit over every clean month 2012-2026
    ML = model_for("accra", DONORS, fit=fit_late)
    MLg = model_for("accra", DONORS, "good", fit=fit_late)
    tests = {"2024": test(["2024-03", "2024-04"], model=ML), "2024_goodOnly": test(["2024-03", "2024-04"], "good", MLg),
             "2026": test(["2026-04", "2026-05"], model=ML), "2026_goodOnly": test(["2026-04", "2026-05"], "good", MLg),
             "lateFit": {"weights": {d: rnd(float(x), 4) for d, x in zip(DONORS, ML["w"])},
                         "q05": rnd(ML["q05"], 5), "q95": rnd(ML["q95"], 5), "nFit": ML["n_fit"],
                         "window": f"{2024 - LOCAL_YEARS}-01..{months[-1]} outside outage months"}}

    # in-space placebos
    def stats(model):
        r = model["resid"]
        o = np.isfinite(r)
        c = cw[o[cw]]
        y5 = y2015[o[y2015]]
        f = fit_crisis & o
        return {"gap2015Pct": rnd(pct(np.mean(r[y5]))) if len(y5) else None,
                "minGapPct": rnd(pct(np.min(r[c]))) if len(c) else None,
                "minGapMonth": months[int(c[np.argmin(r[c])])] if len(c) else None,
                "rmspeRatio": rnd(float(np.sqrt(np.mean(r[c] ** 2)) / np.sqrt(np.mean(r[f] ** 2)))) if len(c) else None,
                "monthsBelowBand2014_16": int(sum(1 for i in w1416 if o[i] and r[i] < model["q05"]))}

    acc_stats = stats(M)
    kumasi_stats = stats(model_for("kumasi", DONORS))  # the second Ghanaian city, same model
    space = {"accra": acc_stats}
    for d in DONORS:
        space[d] = stats(model_for(d, [x for x in DONORS if x != d]))
    def rank_of(key, field, low_is_extreme=True):
        vals = [(v[field], k) for k, v in space.items() if v[field] is not None]
        vals.sort(reverse=not low_is_extreme)
        return [k for _, k in vals].index(key) + 1, len(vals)
    r_gap, n_sp = rank_of("accra", "gap2015Pct")
    r_min, _ = rank_of("accra", "minGapPct")
    r_rat, _ = rank_of("accra", "rmspeRatio", low_is_extreme=False)

    # in-time placebos: fake 12-month windows in the clean years
    fake = []
    for s in months_range("2016-01", months[-12]):
        fw = window_idx(s, months_range(s, "2099-12")[11])
        y0 = int(s[:4])
        fmask = fit_base & span(f"{y0 - LOCAL_YEARS}-{s[5:]}", f"{y0 + 1 + LOCAL_YEARS}-{s[5:]}")
        fmask[fw] = False
        Mf = model_for("accra", DONORS, fit=fmask)
        use = [i for i in fw if np.isfinite(Mf["resid"][i]) and not in_excl[i]]
        if len(use) >= 6:
            fake.append({"start": s, "gapPct": rnd(pct(np.mean(Mf["resid"][use]))), "n": len(use),
                         "minGapPct": rnd(pct(np.min(Mf["resid"][use])))})
    fake_gaps = np.array([f["gapPct"] for f in fake])
    share_le = float(np.mean(fake_gaps <= pct(gap2015)))
    fake_min = np.array([f["minGapPct"] for f in fake])

    # Abidjan over the same months
    ab = space["abidjan"]
    Mab = model_for("abidjan", [x for x in DONORS if x != "abidjan"])

    def yoy(k, m):
        i = midx[m]
        if i < 12:
            return None
        a, b = S[k]["nn_sol"][i], S[k]["nn_sol"][i - 12]
        return rnd((a / b - 1) * 100) if np.isfinite(a) and np.isfinite(b) else None

    def same_months(k, ms):
        """Sum of SOL over months ms (where this month and the same month a year earlier are both
        valid) against the sum over the same months a year earlier, minus 1, in %."""
        pairs = []
        for m in ms:
            i = midx[m]
            a, b = S[k]["nn_sol"][i], S[k]["nn_sol"][i - 12]
            if np.isfinite(a) and np.isfinite(b):
                pairs.append((m, a, b))
        if not pairs:
            return None, []
        return rnd((sum(p[1] for p in pairs) / sum(p[2] for p in pairs) - 1) * 100), [p[0] for p in pairs]

    below2015 = [m for m in L_below if m[:4] == "2015"] if (L_below := below) else []
    common = [m for m in below2015 if all(np.isfinite(S[k]["nn_sol"][midx[m]]) and np.isfinite(S[k]["nn_sol"][midx[m] - 12])
                                          for k in ("accra", "abidjan"))]
    acc_same, acc_same_m = same_months("accra", common)
    ab_same, ab_same_m = same_months("abidjan", common)

    # growth multiples and lit area
    def annual_mean(k, yr):
        v = [S[k]["nn_sol"][midx[m]] for m in months if m[:4] == yr]
        v = [x for x in v if np.isfinite(x)]
        return (float(np.mean(v)), len(v)) if v else (np.nan, 0)

    growth, lit = {}, {}
    for k in MAP_VIEWS + ["kumasi"]:
        a12, n12 = annual_mean(k, "2012")
        a25, n25 = annual_mean(k, "2025")
        a19, n19 = annual_mean(k, "2019")
        growth[k] = {"mean2012": rnd(a12), "n2012": n12, "mean2019": rnd(a19), "n2019": n19,
                     "mean2025": rnd(a25), "n2025": n25, "x2025_2012": rnd(a25 / a12, 3),
                     "x2019_2012": rnd(a19 / a12, 3)}
        L = S[k]["lit"]
        lit[k] = {"2012": {t: rnd(v) for t, v in L["2012"].items()}, "2025": {t: rnd(v) for t, v in L["2025"].items()},
                  "growthPct": {f"{t:g}": rnd((L["2025"][f"{t:g}"] / L["2012"][f"{t:g}"] - 1) * 100)
                                for t in LIT_THRESHOLDS if L["2012"][f"{t:g}"] > 0},
                  "polygonKm2": rnd(S[k]["km2"])}

    # districts of Greater Accra
    feats = greater_accra_districts()
    city_area = area_mask("accra", polys["accra"])
    periods_a, da = stack("VNP46A3", "accra", [NN, f"{NN}_Quality"])
    crisis_months = [m for m in months_range("2015-01", "2015-12") if ok[midx[m]] and resid[midx[m]] < lo]
    dist = []
    for f in feats:
        g = shapely.geometry.shape(f["geometry"])
        am = area_mask("accra", g)
        ser = sol_series(da[NN], da[f"{NN}_Quality"], am, periods_a)
        sol = to_months(periods_a, np.where(ser["coverage"] >= COVERAGE_MIN, ser["sol"], np.nan), months)
        # growth-adjusted (CREW change 11): every month of 2015 (dumsor ran all year) against the mean of
        # the same calendar months of 2014 and 2016, so a district that grew fast is not scored as dimmed
        # by its 2016 growth alone; a month counts only where the district is valid in all three years
        used = [m for m in DISTRICT_MONTHS
                if all(np.isfinite(sol[midx[m] + k]) for k in (-12, 0, 12))]
        a15 = sum(sol[midx[m]] for m in used)
        a14 = sum(sol[midx[m] - 12] for m in used)
        a16 = sum(sol[midx[m] + 12] for m in used)
        ch = (a15 / ((a14 + a16) / 2) - 1) * 100 if used else None
        j = midx["2015-07"]
        jul = (sol[j] / sol[j - 12] - 1) * 100 if np.isfinite(sol[j]) and np.isfinite(sol[j - 12]) else None
        urb = float((am & city_area).sum() / max(1, am.sum()))
        dist.append({"gid": f["properties"]["shapeID"], "name": f["properties"]["shapeName"],
                     "pixels": int(am.sum()), "urbanShare": rnd(urb, 3),
                     "changePct": rnd(ch), "monthsUsed": used,
                     "sum2015": rnd(a15, 7), "sum2014": rnd(a14, 7), "sum2016": rnd(a16, 7),
                     "jul2015VsJul2014Pct": rnd(jul),
                     "sol": [rnd(x) for x in sol]})
    # ranked: districts with >= 20 pixels, at least half of them inside Accra's GHSL urban centre
    for d in dist:
        d["urban"] = bool(d["pixels"] >= 20 and d["urbanShare"] >= 0.5)
        d["ranked"] = bool(d["urban"] and d["changePct"] is not None)
    scored = sorted([d for d in dist if d["ranked"]], key=lambda d: d["changePct"])
    # ties at the precision the page shows (whole per cent)
    most = [d for d in scored if round(d["changePct"]) == round(scored[0]["changePct"])] if scored else []

    # NOAA-20 vs Suomi NPP
    vj = {}
    pv, dv = stack("VJ146A3", "accra", [NN, f"{NN}_Quality"])
    if pv:
        am = area_mask("accra", polys["accra"])
        sv = sol_series(dv[NN], dv[f"{NN}_Quality"], am, pv)
        vsol = to_months(pv, np.where(sv["coverage"] >= COVERAGE_MIN, sv["sol"], np.nan), months)
        both = np.isfinite(vsol) & np.isfinite(S["accra"]["nn_sol"])
        a, b = np.log(vsol[both]), np.log(S["accra"]["nn_sol"][both])
        lv, ls = np.log(np.where(both, vsol, np.nan)), np.log(np.where(both, S["accra"]["nn_sol"], np.nan))
        Zd = nuisance(T, moy)

        def detr(yv):  # residual from the series' own intercept, linear trend and two annual harmonics
            f = np.isfinite(yv)
            return yv - Zd @ np.linalg.lstsq(Zd[f], yv[f], rcond=None)[0]

        r_det = float(np.corrcoef(detr(lv)[both], detr(ls)[both])[0, 1])
        chg = [(lv[t] - lv[t - 1], ls[t] - ls[t - 1]) for t in range(1, T) if both[t] and both[t - 1]]
        r_chg = float(np.corrcoef(*zip(*chg))[0, 1])

        def growth_1825(sol):
            m18 = [x for m, x in zip(months, sol) if m[:4] == "2018" and np.isfinite(x)]
            m25 = [x for m, x in zip(months, sol) if m[:4] == "2025" and np.isfinite(x)]
            return float(np.mean(m25) / np.mean(m18)), len(m18), len(m25)

        gv, gv18, gv25 = growth_1825(vsol)
        gs, gs18, gs25 = growth_1825(S["accra"]["nn_sol"])
        vj = {"months": int(both.sum()), "first": pv[0], "last": pv[-1], "r_log": rnd(float(np.corrcoef(a, b)[0, 1]), 3),
              "r_detrended": rnd(r_det, 3), "r_monthToMonthChange": rnd(r_chg, 3), "nChanges": len(chg),
              "growth2018_2025": {"noaa20": rnd(gv, 4), "noaa20Months": [gv18, gv25],
                                  "snpp": rnd(gs, 4), "snppMonths": [gs18, gs25]},
              "meanGapPct": rnd(pct(float(np.mean(a - b)))), "sol": [rnd(x) for x in vsol]}

    # coverage diagnostics
    cov = S["accra"]["nn_coverage"]
    goodshare = S["accra"]["share_good"]
    diag = {"accraGapMonths": [m for i, m in enumerate(months) if not np.isfinite(S["accra"]["nn_sol"][i])],
            "accraMeanGoodShare": rnd(float(np.nanmean(goodshare)), 3),
            "accraMeanGapfilledShare": rnd(float(np.nanmean(S["accra"]["share_gapfilled"])), 3),
            "accraCoverageQuantiles": [rnd(float(x), 3) for x in np.nanquantile(cov, [0.05, 0.25, 0.5, 0.75])],
            "monthsBelowCoverageByCity": {k: int(np.sum(~np.isfinite(S[k]["nn_sol"]))) for k in S}}

    daily = daily_series(polys["accra"])
    dark = dark_share(polys["accra"], polys["abidjan"])
    good_testable = [m for m in months_range("2014-01", "2015-12") if np.isfinite(S["accra"]["good_sol"][midx[m]])]

    ENC = encoding_from_data(MAP_VIEWS)
    write_frames(MAP_VIEWS, ENC, months, with_coast=True)
    (FRAMES / ".accra-ready").touch()

    write_outputs(locals())


def daily_series(geom) -> dict:
    """VNP46A2 C2 (daily, BRDF-corrected, lunar-corrected) nightly SOL over Accra's GHSL polygon.
    A pixel-night is valid when Mandatory_Quality_Flag is 0 or 1 (255 = cloud, fill or bad) and the
    radiance is not fill; the same ratio estimator and 50% coverage rule as the monthly series.
    Compares mean clear-night SOL in the Feb-Mar 2015 timetable with the same dates of 2016, and
    the Mar-Apr 2024 outages with Jan-Feb 2024 and May-Jun 2024."""
    q = "Mandatory_Quality_Flag"
    r = "DNB_BRDF-Corrected_NTL"
    days, d = stack("VNP46A2", "greater_accra", [r, q], period=day_of)
    if not days:
        return {}
    area = area_mask("greater_accra", geom)
    Q = np.where(d[q] <= 1, d[q], 255)  # 0 and 1 valid
    ser = sol_series(d[r], Q, area, days)
    sol = np.where(ser["coverage"] >= COVERAGE_MIN, ser["sol"], np.nan)

    def mean_in(a, b):
        v = [x for dd, x in zip(days, sol) if a <= dd <= b and np.isfinite(x)]
        n = sum(1 for dd in days if a <= dd <= b)
        return (float(np.mean(v)) if v else None), len(v), n

    comps = {}
    for name, (a, b), (c, e) in (
        ("timetable2015_vs_2016", ("2015-02-06", "2015-03-05"), ("2016-02-06", "2016-03-05")),
        ("mar_apr2024_vs_jan_feb2024", ("2024-03-01", "2024-04-28"), ("2024-01-01", "2024-02-29")),
        ("mar_apr2024_vs_may_jun2024", ("2024-03-01", "2024-04-28"), ("2024-05-01", "2024-06-30")),
    ):
        m1, n1, t1 = mean_in(a, b)
        m2, n2, t2 = mean_in(c, e)
        comps[name] = {"window": [a, b], "baseline": [c, e], "clearNights": [n1, n2], "nights": [t1, t2],
                       "changePct": rnd((m1 / m2 - 1) * 100) if m1 and m2 else None}
    clear_by_month = {}
    for dd, x in zip(days, sol):
        k = dd[:7]
        c = clear_by_month.setdefault(k, [0, 0])
        c[1] += 1
        c[0] += int(np.isfinite(x))
    return {"days": days, "sol": [rnd(x) for x in sol], "coverage": [rnd(x, 3) for x in ser["coverage"]],
            "comparisons": comps, "clearNightsByMonth": clear_by_month}


DARK_BASE_MONTHS = ["2014-07", "2016-07", "2017-07"]
DARK_LIT_MIN = 5.0  # nW/cm2/sr: a pixel counts only when its baseline is at least this bright
DARK_RATIO = 0.5  # a pixel-night is dark when under half its baseline


def dark_share(accra_geom, abidjan_geom) -> dict:
    """Per-pixel outage anomaly in the daily product (after Roman et al. 2019, Hurricane Maria):
    VNP46A2 C2 DNB_BRDF-Corrected_NTL. A pixel-night is clear when Mandatory_Quality_Flag is 0 or 1,
    QF_Cloud_Mask bits 6-7 are 00 (confident clear) and the radiance is not fill. Each pixel's baseline
    is its median radiance over its clear nights of Jul 2014, Jul 2016 and Jul 2017 (the same season,
    either side of the crisis); only pixels inside the city's GHSL polygon with a baseline of at least
    5 nW/cm2/sr are scored. The dark share of a month = clear pixel-nights under half their pixel's
    baseline / all clear pixel-nights of the scored pixels in that month. Accra from the greater_accra
    window, Abidjan (the same monsoon weather, its own grid) from abidjan_daily."""
    r_, q_, c_ = "DNB_BRDF-Corrected_NTL", "Mandatory_Quality_Flag", "QF_Cloud_Mask"
    out = {"method": dark_share.__doc__.split("\n", 1)[1].strip().replace("\n    ", " "),
           "baselineMonths": DARK_BASE_MONTHS, "litMin": DARK_LIT_MIN, "darkRatio": DARK_RATIO, "cities": {}}
    for city, key, geom in (("accra", "greater_accra", accra_geom), ("abidjan", "abidjan_daily", abidjan_geom)):
        days, d = stack("VNP46A2", key, [r_, q_, c_], period=day_of)
        if not days:
            return {}
        area = area_mask(key, geom)
        R = d[r_].astype(float)
        V = (d[q_] <= 1) & (((d[c_] >> 6) & 3) == 0) & np.isfinite(R) & (R >= 0) & area[None]
        dm = np.array([x[:7] for x in days])
        bsel = np.isin(dm, DARK_BASE_MONTHS)
        with np.errstate(all="ignore"):
            base = np.nanmedian(np.where(V[bsel], R[bsel], np.nan), axis=0)
        lit = area & np.isfinite(base) & (base >= DARK_LIT_MIN)
        by = {}
        for m in sorted(set(dm)):
            sel = dm == m
            v, r = V[sel][:, lit], R[sel][:, lit]
            n = int(v.sum())
            if n == 0:
                by[m] = None
                continue
            dark = int(((r < DARK_RATIO * base[lit][None]) & v).sum())
            by[m] = {"nights": int(sel.sum()), "clearNights": int((v.sum(axis=1) > 0).sum()),
                     "pixelNights": n, "darkPixelNights": dark, "darkShare": rnd(dark / n, 4)}
        out["cities"][city] = {"window": key, "pixelsInPolygon": int(area.sum()), "litPixels": int(lit.sum()),
                               "baselineClearPixelNights": int(V[bsel][:, lit].sum()), "byMonth": by}
    return out


def write_outputs(L: dict) -> None:
    S, months, M = L["S"], L["months"], L["M"]
    T = len(months)
    midx = L["midx"]
    base = months_range("2012-01", "2012-12")
    in_cf = np.array(["2012-01" <= m <= "2018-12" for m in months])  # the counterfactual's own window

    def index_base(k):  # the mean of the city's valid monthly SOL in 2012 (the growth multiples' base too)
        s = S[k]["nn_sol"]
        return float(np.nanmean([s[midx[m]] for m in base]))

    def index(k):
        b = index_base(k)
        return [rnd(x / b * 100) if np.isfinite(x) else None for x in S[k]["nn_sol"]]

    cities = {}
    for k, s in S.items():
        w = windows()[k]
        c = {"name": w["name"], "role": w["role"], "ghslId": w["ghsl_id"], "polygonKm2": rnd(s["km2"]),
             "pixels": s["pixels"], "sol": [rnd(x) for x in s["nn_sol"]], "index": index(k),
             "coverage": [rnd(x, 3) for x in s["nn_coverage"]],
             "isGap": [bool(not np.isfinite(x)) for x in s["nn_sol"]]}
        if w["role"] in ("map", "ghana"):
            c |= {"shareGood": [rnd(x, 3) for x in s["share_good"]], "sharePoor": [rnd(x, 3) for x in s["share_poor"]],
                  "shareGapfilled": [rnd(x, 3) for x in s["share_gapfilled"]],
                  "shareFill": [rnd(x, 3) for x in s["share_fill"]],
                  "solAllAngle": [rnd(x) for x in s["aa_sol"]], "solGoodOnly": [rnd(x) for x in s["good_sol"]]}
        cities[k] = c
    lo, hi = M["q05"], M["q95"]
    pred = M["pred"]
    ab = index_base("accra")

    def cf(x, i):  # the model is fitted on 2012-2018 only: no line outside it
        return rnd(x) if in_cf[i] else None

    cities["accra"] |= {
        "counterfactual": [cf(math.exp(p), i) for i, p in enumerate(pred)],
        "bandLo": [cf(math.exp(p + lo), i) for i, p in enumerate(pred)],
        "bandHi": [cf(math.exp(p + hi), i) for i, p in enumerate(pred)],
        "expected": [cf(math.exp(p) / ab * 100, i) for i, p in enumerate(pred)],
        "gapPct": [rnd(pct(r)) if np.isfinite(r) else None for r in M["resid"]],
    }
    write("series.json", {
        "months": months,
        "measure": "Sum of lights inside the GHSL urban-centre polygon: VNP46A3 C2 NearNadir_Composite_Snow_Free, "
                   "nW/cm2/sr summed over 15-arc-second pixels; good+poor pixels only, ratio estimator for "
                   f"invalid pixels; months with under {COVERAGE_MIN:.0%} valid pixels are null",
        "indexBase": "each city's mean valid monthly SOL in 2012 = 100 (the base of the 2012-2025 growth multiples); "
                     "accra.expected is the counterfactual on Accra's base, 2012-2018 only (null elsewhere, as are "
                     "counterfactual, bandLo and bandHi)",
        "cities": cities,
    })

    rows = L["rows"]
    write("outages.json", [{k: r[k] for k in ("id", "country", "city_scope", "start", "end", "end_is_approx", "kind",
                                               "hours_off", "overnight", "title", "source_name", "source_url",
                                               "source_date")} | {"end_is_approx": r["end_is_approx"] == "true",
                                                                   "inAccra": covers_accra(r)}
                           for r in rows])

    dist = L["dist"]
    write("districts.json", {"crisisMonths": DISTRICT_MONTHS,
                             "baseline": "mean of the sums over the same calendar months of 2014 and 2016 (months "
                                         "where the district is valid in 2014, 2015 and 2016)",
                             "ranked": "at least 20 pixels, at least half of them inside Accra's GHSL urban centre",
                             "mostDimmed": [d["name"] for d in L["most"]],
                             "districts": dist, "months": months})
    write_topo(L["feats"])
    write_district_geojson(L["feats"], dist, L["most"])

    deep = L["deep"]
    space = L["space"]
    ghana_rows = [r for r in rows if r["country"] == "Ghana"]
    summ = []

    def add(id_, value, unit, period, derivation):
        summ.append({"id": id_, "value": value, "unit": unit, "period": period, "derivation": derivation})

    SOLDEF = ("Sum of lights (SOL): for each month, take the VNP46A3 Collection 2 NearNadir_Composite_Snow_Free "
              "radiance of every 15-arc-second pixel whose centre lies inside Accra's GHSL Urban Centre Database R2024A "
              "polygon (ID_UC_G0 3175, 2025 extent; tiles h17v08 and h18v08). Use pixels with quality flag 0 or 1; "
              "for the others add each pixel's median valid radiance in that calendar year times the month's ratio of "
              "valid radiance to those pixels' medians. A month with under 50% valid pixels is a gap. ")
    MODEL = ("Counterfactual: regress log SOL of Accra on the log SOL of 9 donor cities (weights >= 0 summing to 1, "
             "given in model.json) plus an intercept, a linear trend and two annual harmonics (sin and cos of "
             "2pi m/12 and 4pi m/12), by least squares over the months of Jan 2012-Dec 2018 outside Aug 2012-Dec 2015 "
             "and outside every outage period in outages.csv; donor gaps filled by linear interpolation of log SOL "
             "in time; months with under 50% valid pixels in Accra not fitted. Gap = log(actual) - log(counterfactual), shown as "
             "exp(gap) - 1. ")
    add("accra_deepest_gap", rnd(pct(L["resid"][deep]), 3), "%", months[deep],
        SOLDEF + MODEL + f"The deepest month of 2014-2015 is {months[deep]}.")
    add("accra_deepest_gap_2012_13", rnd(pct(L["resid"][L["deep_1213"]]), 3), "%", months[L["deep_1213"]],
        SOLDEF + MODEL + f"The deepest month between Aug 2012 and Dec 2013 is {months[L['deep_1213']]}.")
    add("accra_2015_mean_gap", rnd(pct(L["gap2015"]), 3), "%", "2015",
        SOLDEF + MODEL + "Mean of the monthly log gaps over the valid months of 2015, shown as exp(mean) - 1.")
    add("accra_months_below_2014_2016", len(L["below"]), "months", "2014-01..2016-12",
        SOLDEF + MODEL + f"Count of valid months in 2014-2016 whose gap is below the 5th percentile of the fit "
        f"residuals ({rnd(pct(lo), 3)}%). Months: {', '.join(L['below'])}.")
    add("accra_months_to_recovery", L["months_to_rec"], "months", f"{months[deep]}..",
        SOLDEF + MODEL + "Months from the deepest month to the first month whose gap is back above the band's lower "
        "edge and stays there for three valid months in a row"
        + (f" ({months[L['rec']]})." if L["rec"] is not None else " (never)."))
    add("accra_yoy_deepest", L["yoy"]("accra", months[deep]), "%", months[deep],
        SOLDEF + "Change in Accra's SOL from the same month a year earlier. It is the lowest of the "
        f"{len(L['yoy_all'])} year-on-year changes in the record (model.json yearOnYear).")
    ys = L["yoy_sorted"]
    YOY = ("Year-on-year change: a month's SOL / the SOL of the same calendar month a year earlier - 1, for "
           "every month from Jan 2013 to the latest where both months are valid. ")
    add("accra_yoy_next_deepest", rnd(ys[1][1]), "%", ys[1][0],
        SOLDEF + YOY + f"The second lowest of the {len(ys)} (the lowest is {ys[0][0]}, {rnd(ys[0][1])}%); "
        f"every change in model.json yearOnYear.byMonth.")
    add("accra_yoy_valid_months", len(ys), "months", f"{min(L['yoy_all'])}..{max(L['yoy_all'])}",
        SOLDEF + YOY + f"Count of months with a valid SOL whose same month a year earlier is also valid, "
        f"{min(L['yoy_all'])} to {max(L['yoy_all'])}.")
    a15, n15 = L["annual_mean"]("accra", "2015")
    a16, n16 = L["annual_mean"]("accra", "2016")
    add("accra_2016_vs_2015", rnd((a16 / a15 - 1) * 100), "%", "2016 vs 2015",
        SOLDEF + f"Mean of Accra's valid monthly SOL in 2016 ({n16} months, {rnd(a16)}) / the same in 2015 "
        f"({n15} months, {rnd(a15)}) - 1.")
    sm = ", ".join(L["acc_same_m"])
    add("accra_same_months_2015_vs_2014", L["acc_same"], "%", sm,
        SOLDEF + f"Sum of Accra's SOL over {sm} (the 2015 months below the band where Accra and Abidjan are both "
        "valid in that month and a year earlier) divided by the sum over the same months of 2014, minus 1.")
    add("abidjan_same_months_2015_vs_2014", L["ab_same"], "%", sm,
        SOLDEF.replace("Accra's GHSL", "Abidjan's GHSL").replace("ID_UC_G0 3175, 2025 extent; tiles h17v08 and h18v08",
                                                                   "ID_UC_G0 2996, 2025 extent; tile h17v08")
        + f"Sum of Abidjan's SOL over {sm} divided by the sum over the same months of 2014, minus 1.")
    add("abidjan_2015_mean_gap", space["abidjan"]["gap2015Pct"], "%", "2015",
        "As accra_2015_mean_gap, with Abidjan as the treated city and the other 8 donors (placebo in space).")
    add("placebo_space_rank_2015", L["r_gap"], f"rank of {L['n_sp']}", "2015",
        "Rank of Accra's 2015 mean gap (1 = most negative) among Accra and the 9 donors, each fitted as if treated "
        "on the other donors (model.json placebosSpace).")
    add("placebo_time_windows", len(L["fake"]), "windows", "2016-2026",
        SOLDEF + MODEL + "Placebo in time: for every start month from Jan 2016 to a year before the latest month, a "
        "fake 12-month window; refit the same model on the clean months from 3 years before to 3 years after the "
        "window (the window itself left out of the fit); keep windows with at least 6 valid months outside real "
        "outage months. Count of windows kept (model.json placebosTime.windows).")
    add("placebo_time_closest", rnd(float(np.min(L["fake_gaps"]))), "%", "2016-2026",
        "As placebo_time_windows: the most negative mean gap among the "
        f"{len(L['fake'])} fake windows (start {L['fake'][int(np.argmin(L['fake_gaps']))]['start']}), against "
        f"Accra's 2015 mean gap of {rnd(pct(L['gap2015']))}%.")
    add("placebo_time_share", rnd(L["share_le"] * 100, 3), "%", "2016-2026",
        "Share of fake 12-month windows (each start month from Jan 2016 to the last full year; window excluded from "
        "the fit as well as the real outage months) whose mean gap for Accra is at or below Accra's 2015 mean gap "
        f"({len(L['fake'])} windows, model.json placebosTime).")
    for yr in ("2024", "2026"):
        for t in L["tests"][yr]:
            add(f"accra_gap_{t['month']}", t["gapPct"], "%", t["month"],
                SOLDEF + MODEL.replace("Jan 2012-Dec 2018 outside Aug 2012-Dec 2015 and", "Jan 2021 to the latest month")
                + f"Gap in {t['month']} (out of sample: excluded from the fit; weights in model.json tests.lateFit). "
                f"Below band: {t['belowBand']}.")
    for t in L["tests"]["2024_goodOnly"] + L["tests"]["2026_goodOnly"]:
        add(f"accra_gap_good_{t['month']}", t["gapPct"], "%", t["month"],
            "As accra_gap_<month>, using only quality-0 (good) pixels in every city's SOL and refitting.")
    for k in MAP_VIEWS:
        g = L["growth"][k]
        add(f"{k}_light_x_2012_2025", g["x2025_2012"], "x", "2012 vs 2025",
            f"Mean of {k.title()}'s valid monthly SOL in 2025 ({g['n2025']} months) divided by the same in 2012 "
            f"({g['n2012']} months). SOL as defined for Accra, on that city's GHSL polygon.")
        lt = L["lit"][k]
        add(f"{k}_lit_area_growth", lt["growthPct"].get("20"), "%", "2012 vs 2025",
            f"Lit area: km2 of pixels inside {k.title()}'s GHSL polygon whose median valid monthly near-nadir radiance "
            f"in the year is at least 20 nW/cm2/sr (pixel area (111.32/240)^2 x cos(latitude) km2; pixels with under "
            f"3 valid months in the year not counted). 2012: {lt['2012'].get('20')} km2; 2025: {lt['2025'].get('20')} km2. "
            f"At 5 and 50 nW/cm2/sr: {lt['growthPct'].get('5')}% and {lt['growthPct'].get('50')}%.")
    add("lagos_light_x_2012_2019", L["growth"]["lagos"]["x2019_2012"], "x", "2012 vs 2019",
        "Mean of Lagos's valid monthly SOL in 2019 divided by 2012 (SOL as above, Lagos GHSL polygon 1289).")
    most = L["most"]
    if most:
        names = " and ".join(d["name"] for d in most)
        d0 = most[0]
        DIST = ("District SOL: as SOL for the city, over the 15-arc-second pixels whose centre lies inside the "
                "district's geoBoundaries gbOpen GHA ADM2 polygon (the district's own reference medians and its own "
                "50% coverage rule). ")
        add("district_most_dimmed", d0["changePct"], "%", "2015 vs mean of 2014 and 2016",
            f"Most dimmed: {names}. " + DIST + "For each district, take the months of 2015 in which its SOL is valid in 2015, 2014 and 2016; "
            "change = sum of its 2015 SOL over those months / ((sum over the same calendar months of 2014 + sum over "
            "the same months of 2016) / 2) - 1. Ranked among districts with at least 20 pixels, at least half of "
            "them inside Accra's GHSL urban centre (" + str(len(L["scored"])) + " districts); most dimmed = the most "
            "negative, with districts equal at whole per cent joint. "
            + "; ".join(f"{d['name']} (shapeID {d['gid']}): months {', '.join(m[5:] for m in d['monthsUsed'])} of "
                        f"2015, sums 2015 {d['sum2015']}, 2014 {d['sum2014']}, 2016 {d['sum2016']}, change "
                        f"{d['changePct']}%" for d in most)
            + (f". Next: {L['scored'][len(most)]['name']} {L['scored'][len(most)]['changePct']}%."
               if len(L["scored"]) > len(most) else "."))
        summ[-1]["names"] = [d["name"] for d in most]
    ok_n = next((d for d in L["dist"] if d["name"].startswith("Okaikwei North")), None)
    if ok_n and ok_n["jul2015VsJul2014Pct"] is not None:
        i = midx["2015-07"]
        add("district_okaikwei_north_jul2015_vs_jul2014", ok_n["jul2015VsJul2014Pct"], "%", "2015-07 vs 2014-07",
            "District SOL: as SOL for the city, over the pixels whose centre lies inside Okaikwei North Municipal's "
            f"geoBoundaries gbOpen GHA ADM2 polygon (shapeID {ok_n['gid']}, {ok_n['pixels']} pixels, "
            f"{ok_n['urbanShare']:.0%} of them inside Accra's GHSL urban centre), with the district's own reference medians and 50% coverage rule. "
            f"SOL in July 2015 ({ok_n['sol'][i]}) / SOL in July 2014 ({ok_n['sol'][i - 12]}) - 1.")
    if L["vj"]:
        add("noaa20_r", L["vj"]["r_log"], "r", f"{L['vj']['first']}..{L['vj']['last']}",
            "Pearson correlation of log monthly SOL for Accra from VJ146A3 C2 (NOAA-20) and VNP46A3 C2 (Suomi NPP), "
            "same polygon and rules, over the months both are valid.")
        add("noaa20_mean_gap", L["vj"]["meanGapPct"], "%", f"{L['vj']['first']}..{L['vj']['last']}",
            "Mean of log(NOAA-20 SOL / Suomi NPP SOL) over the same months, shown as exp(mean) - 1.")
    if L["vj"]:
        g = L["vj"]["growth2018_2025"]
        add("noaa20_growth_2018_2025", rnd(g["noaa20"], 3), "x", "2018 vs 2025",
            "VJ146A3 C2 (NOAA-20) monthly NearNadir_Composite_Snow_Free over Accra's GHSL polygon, SOL as for Suomi "
            f"NPP: mean of the valid monthly SOL in 2025 ({g['noaa20Months'][1]} months) / the same in 2018 "
            f"({g['noaa20Months'][0]} months).")
        add("snpp_growth_2018_2025", rnd(g["snpp"], 3), "x", "2018 vs 2025",
            SOLDEF + f"Mean of Accra's valid monthly SOL in 2025 ({g['snppMonths'][1]} months) / the same in 2018 "
            f"({g['snppMonths'][0]} months).")
    G = L["grid"]
    jl = [x for x in G if x["jul2015GapPct"] is not None]
    lo_j, hi_j = min(jl, key=lambda x: x["jul2015GapPct"]), max(jl, key=lambda x: x["jul2015GapPct"])
    lo_m, hi_m = min(G, key=lambda x: x["mean2015GapPct"]), max(G, key=lambda x: x["mean2015GapPct"])
    GRID = (SOLDEF + MODEL + f"Robustness grid (model.json sensitivity.grid, {len(G)} variants, each refitted): "
            + "; ".join(x["name"] for x in G) + ". ")
    add("accra_gap_range_lo", lo_j["jul2015GapPct"], "%", "2015-07",
        GRID + f"The most negative July 2015 gap across the grid: {lo_j['name']}.")
    add("accra_gap_range_hi", hi_j["jul2015GapPct"], "%", "2015-07",
        GRID + f"The least negative July 2015 gap across the grid: {hi_j['name']}.")
    add("accra_mean2015_range_lo", lo_m["mean2015GapPct"], "%", "2015",
        GRID + f"2015 mean gap = exp(mean of the valid 2015 monthly log gaps) - 1; the most negative across the "
        f"grid: {lo_m['name']}.")
    add("accra_mean2015_range_hi", hi_m["mean2015GapPct"], "%", "2015",
        GRID + f"2015 mean gap as above; the least negative across the grid: {hi_m['name']}.")
    for gid, nm, txt in (("accra_gap_no_donors", "no donors (Accra's own trend and seasons only)",
                          "No donor cities: log SOL of Accra regressed on the intercept, linear trend and two annual "
                          "harmonics alone, same fit months."),
                         ("accra_gap_no_bamako", "leave out bamako", "The same model with Bamako left out of the donors "
                          "(8 donors)."),
                         ("accra_gap_with_freetown_monrovia", "with freetown and monrovia (11 donors)",
                          "The same model with Freetown (GHSL 47) and Monrovia (GHSL 50) added to the donors (11).")):
        x = next(v for v in G if v["name"] == nm)
        add(gid, x["jul2015GapPct"], "%", "2015-07", SOLDEF + MODEL + txt + f" July 2015 gap (weights in "
            f"model.json sensitivity.grid, \"{nm}\").")
    dk = L["dark"]
    if dk:
        DARK = ("Daily dark-pixel share (after Roman et al. 2019): VNP46A2 Collection 2 DNB_BRDF-Corrected_NTL. A "
                "pixel-night is clear when Mandatory_Quality_Flag is 0 or 1, QF_Cloud_Mask bits 6-7 are 00 "
                "(confident clear) and the radiance is not fill. Each pixel's baseline is its median radiance over "
                "its clear nights of July 2014, July 2016 and July 2017; only pixels whose centre lies inside the "
                "city's GHSL R2024A polygon and whose baseline is at least 5 nW/cm2/sr are scored ({lit} pixels). "
                "Dark share of a month = clear pixel-nights below half their pixel's baseline / all clear "
                "pixel-nights of the scored pixels in that month ({dark} of {n}). ")
        for city, m in (("accra", "2015-07"), ("abidjan", "2015-07"), ("accra", "2015-12"), ("accra", "2016-01")):
            c = dk["cities"][city]
            b = c["byMonth"].get(m)
            if b:
                add(f"daily_dark_share_{city}_{m}", rnd(b["darkShare"] * 100), "%", m,
                    DARK.format(lit=c["litPixels"], dark=b["darkPixelNights"], n=b["pixelNights"])
                    + f"{city.title()}, {m}: {b['clearNights']} nights with any clear scored pixel of {b['nights']}.")
    add("accra_mean_good_share", rnd(L["diag"]["accraMeanGoodShare"] * 100, 3), "%", "2012-01..",
        "Mean over all months of the share of Accra polygon pixels with NearNadir quality flag 0.")
    add("outage_periods_ghana", len(ghana_rows), "periods", "2012-2026",
        "Rows of outages.csv with country Ghana.")
    add("outage_periods_ghana_overnight", sum(r["overnight"] == "yes" for r in ghana_rows), "periods", "2012-2026",
        "Rows of outages.csv with country Ghana and overnight = yes (the published hours span 01:30).")
    dl = L["daily"]
    if dl:
        write("daily.json", {"product": "VNP46A2 C2 DNB_BRDF-Corrected_NTL, Accra GHSL polygon, nightly",
                             "days": dl["days"], "sol": dl["sol"], "coverage": dl["coverage"]})
        for k, c in dl["comparisons"].items():
            add(f"daily_{k}", c["changePct"], "%", f"{c['window'][0]}..{c['window'][1]}",
                "VNP46A2 C2 daily DNB_BRDF-Corrected_NTL over Accra's GHSL polygon: nightly SOL (pixels with "
                "Mandatory_Quality_Flag 0 or 1; ratio estimator; nights under 50% valid dropped). Mean over the clear "
                f"nights of {c['window'][0]}..{c['window'][1]} ({c['clearNights'][0]} of {c['nights'][0]}) divided by "
                f"the mean over {c['baseline'][0]}..{c['baseline'][1]} ({c['clearNights'][1]} of {c['nights'][1]}), minus 1.")
    write("summary.json", summ)

    write("model.json", {
        "method": "Synthetic control fitted around the treatment window (Abadie et al. 2010 style donor weights: "
                  "non-negative, summing to one) on log sum of lights, with an Accra-specific intercept, linear trend "
                  "(detrended synthetic control) and two annual harmonics for seasonality (harmattan dust Dec-Feb, "
                  "rainy-season cloud). Fitted on clean months within 3 years of the tested period: Jan-Jul 2012 and "
                  "2016-2018 for the 2012-2015 crisis; 2021 to the latest month for the 2024 and 2026 tests.",
        "measure": "VNP46A3 C2 NearNadir_Composite_Snow_Free; quality 0 and 1 valid; ratio estimator for invalid pixels",
        "coverageMin": COVERAGE_MIN,
        "coverageRule": "a month with under 50% valid pixels in the polygon is a gap: below that, the ratio estimator "
                        "leans on reference values for most of the city",
        "donors": {d: rnd(float(w), 4) for d, w in zip(DONORS, M["w"])},
        "donorPool": DONOR_NOTES,
        "nuisance": {"columns": ["intercept", "trend (per year from Jan 2012)", "sin(2pi m/12)", "cos(2pi m/12)",
                                 "sin(4pi m/12)", "cos(4pi m/12)"], "beta": [rnd(float(x), 5) for x in M["beta"]],
                     "monthIndex": "m = calendar month - 1 (Jan = 0)"},
        "localYears": LOCAL_YEARS,
        "fitMonths": [m for i, m in enumerate(months) if L["fit_crisis"][i] and np.isfinite(L["y"][i])],
        "excludedMonths": sorted(L["excl"]),
        "residualBand": {"q05": rnd(lo, 5), "q95": rnd(hi, 5), "rmseFit": rnd(M["rmse_fit"], 5), "nFit": M["n_fit"]},
        "deepest": {"month": months[deep], "gapPct": rnd(pct(L["resid"][deep])), "window": "2014-01..2015-12"},
        "deepest2012_13": {"month": months[L["deep_1213"]], "gapPct": rnd(pct(L["resid"][L["deep_1213"]]))},
        "monthsBelowBandAug2012Dec2015": L["below_cw"],
        "gapByMonth": {m: rnd(pct(r)) for m, r in zip(months, L["resid"]) if np.isfinite(r)},
        "placebosSpace": space,
        "kumasi": L["kumasi_stats"],
        "placeboSpaceRanks": {"gap2015": [L["r_gap"], L["n_sp"]], "minGap": [L["r_min"], L["n_sp"]],
                              "rmspeRatio": [L["r_rat"], L["n_sp"]]},
        "placebosTime": {"windows": L["fake"], "shareAtOrBelowAccra2015": rnd(L["share_le"], 4),
                         "nWindows": len(L["fake"]), "closestMeanGapPct": rnd(float(np.min(L["fake_gaps"]))),
                         "minOfFakeMinGaps": rnd(float(np.min(L["fake_min"]))) if len(L["fake_min"]) else None},
        "sensitivity": {
            "goodOnly": {"testableMonths2014_15": len(L["good_testable"]), "months": L["good_testable"], "deepest": None,
                         "note": "Good-only (quality flag 0) SOL is valid (at least 50% good pixels) in only these "
                                 "months of 2014-2015, so the dip cannot be measured on good pixels alone: Accra's "
                                 "pixels are rarely rated good in the rainy season. Not a result either way."},
            "grid": L["grid"],
            "gridRanges": {"jul2015GapPct": [min(x["jul2015GapPct"] for x in L["grid"] if x["jul2015GapPct"] is not None),
                                             max(x["jul2015GapPct"] for x in L["grid"] if x["jul2015GapPct"] is not None)],
                           "mean2015GapPct": [min(x["mean2015GapPct"] for x in L["grid"]),
                                              max(x["mean2015GapPct"] for x in L["grid"])],
                           "variantsWhereJuly2015IsNotDeepest": [x["name"] for x in L["grid"]
                                                                 if x["deepestMonth2014_15"] != "2015-07"]},
            "allAngle": {"deepest": rnd(pct(float(np.nanmin(L["Ma"]["resid"][L["dw"]])))), "weights": [rnd(float(x), 4) for x in L["Ma"]["w"]]},
            "noSeasonality": {"deepest": rnd(pct(float(np.nanmin(L["M0"]["resid"][L["dw"]]))))},
            "noTrend": {"deepest": rnd(pct(float(np.nanmin(L["Mnt"]["resid"][L["dw"]])))),
                        "weights": [rnd(float(x), 4) for x in L["Mnt"]["w"]]},
            "oneFitAllYears": {"deepest": rnd(pct(float(np.nanmin(L["Mfull"]["resid"][L["dw"]])))),
                               "gap2015": rnd(pct(float(np.nanmean(L["Mfull"]["resid"][L["y2015_ok"]])))),
                               "weights": [rnd(float(x), 4) for x in L["Mfull"]["w"]]},
        },
        "tests": L["tests"],
        "litArea": {"thresholds": LIT_THRESHOLDS, "rule": "per-pixel median of valid monthly radiance in the year, >= 3 valid months", "cities": L["lit"]},
        "growth": L["growth"],
        "noaa20": {k: v for k, v in L["vj"].items() if k != "sol"},
        "diagnostics": L["diag"],
        "daily": {k: v for k, v in L["daily"].items() if k in ("comparisons", "clearNightsByMonth")},
        "darkShare": L["dark"],
        "yearOnYear": {"rule": "SOL / SOL of the same calendar month a year earlier - 1, both months valid",
                       "validMonths": len(L["yoy_sorted"]),
                       "deepest": {"month": L["yoy_sorted"][0][0], "pct": rnd(L["yoy_sorted"][0][1])},
                       "nextDeepest": {"month": L["yoy_sorted"][1][0], "pct": rnd(L["yoy_sorted"][1][1])},
                       "deepestFrom2017": {"month": L["yoy_after16"][0], "pct": rnd(L["yoy_after16"][1])},
                       "byMonth": {m: rnd(v) for m, v in sorted(L["yoy_all"].items())}},
        "frames": {"floor": L["ENC"].floor, "ceil": L["ENC"].ceil, "floorCheck": L["ENC"].check,
                   "rule": "floor: 1 nW/cm2/sr (dark ground is mostly noise below it; map only); ceil: 99.9th percentile of valid "
                           "radiance inside the four map cities' GHSL polygons, every month, rounded up to 2 significant figures"},
        "seed": SEED,
    })


DONOR_NOTES = {
    "included": {
        "abidjan": "Cote d'Ivoire's own grid (CIE); exported to Ghana, was not supplied by it",
        "dakar": "Senegal (Senelec), separate grid",
        "lagos": "Nigerian grid; chronic shortfalls but not Ghana's",
        "ibadan": "Nigerian grid", "abuja": "Nigerian grid", "kano": "Nigerian grid, Sahel dust season",
        "portharcourt": "Nigerian grid, coastal cloud regime", "douala": "Cameroon (ENEO), coastal Gulf of Guinea",
        "bamako": "Mali (EDM), Sahel dust season (note: 2012-13 conflict in the north; Bamako itself not fought over)",
    },
    "excluded": {
        "lome": "Togo/Benin's CEB imported power from Ghana (VRA): may share the treatment",
        "cotonou": "as Lome", "ouagadougou": "Burkina Faso imports from Ghana and Cote d'Ivoire",
        "kumasi": "in Ghana (treated); kept as a second Ghanaian city in series.json",
        "niamey": "imports most power from Nigeria; duplicates the Nigerian donors",
        "nouakchott, banjul, bissau": "small or desert cloud regime; little stable light",
        "freetown, monrovia": "Ebola epidemic 2014-2016: their own shock inside the treatment window (fetched; "
                              "in series.json; with them in the pool they took 74% of the weight)",
        "conakry": "no urban centre named Conakry matched in GHSL R2024A by name; not pursued",
    },
}


def greater_accra_districts() -> list[dict]:
    """geoBoundaries GHA ADM2 districts (CC BY 4.0) whose representative point lies in
    GADM 4.1's Greater Accra region (GADM selects; it is not republished)."""
    import shapely
    from shapely.geometry import shape

    g = json.loads((RAW / "boundaries" / "gadm41_GHA_2.json").read_text(encoding="utf-8"))
    ga = shapely.union_all([shape(f["geometry"]) for f in g["features"] if f["properties"]["NAME_1"] == "GreaterAccra"])
    b = json.loads((RAW / "boundaries" / "geoBoundaries-GHA-ADM2.geojson").read_text(encoding="utf-8"))
    return [f for f in b["features"] if ga.contains(shape(f["geometry"]).representative_point())]


def write_topo(feats: list[dict]) -> None:
    import shapely
    import topojson

    geoms = []
    for f in feats:
        g = shapely.geometry.shape(f["geometry"]).simplify(0.0015, preserve_topology=True)
        geoms.append({"type": "Feature", "geometry": shapely.geometry.mapping(g),
                      "properties": {"gid": f["properties"]["shapeID"], "name": f["properties"]["shapeName"]}})
    fc = {"type": "FeatureCollection", "features": geoms}
    topo = topojson.Topology(fc, object_name="districts", prequantize=1e5, toposimplify=0).to_dict()
    write("districts.topo.json", topo)


def write_district_geojson(feats: list[dict], dist: list[dict], most: list[dict]) -> None:
    """The map overlay: Greater Accra districts (geoBoundaries gbOpen GHA ADM2, CC BY 4.0) in lon/lat,
    simplified (0.0015 degrees, topology kept; coordinates to 5 decimals), with
    {name, dim: growth-adjusted % change (negative = dimmer; null when not ranked), urban: ranked rule}
    and top-level labelFeature = the most dimmed district (the first, if several are joint)."""
    import shapely

    by = {d["gid"]: d for d in dist}

    def rnd_coords(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], 5), round(c[1], 5)]
        return [rnd_coords(x) for x in c]

    out = []
    for f in feats:
        d = by[f["properties"]["shapeID"]]
        g = shapely.geometry.mapping(shapely.geometry.shape(f["geometry"]).simplify(0.0015, preserve_topology=True))
        out.append({"type": "Feature",
                    "properties": {"name": d["name"], "dim": round(d["changePct"], 1) if d["ranked"] else None,
                                   "urban": d["urban"]},
                    "geometry": {"type": g["type"], "coordinates": rnd_coords(g["coordinates"])}})
    doc = {"type": "FeatureCollection", "labelFeature": most[0]["name"] if most else None,
           "jointMostDimmed": [d["name"] for d in most] if len(most) > 1 else None,
           "dim": "SOL over every month of 2015 valid in 2014, 2015 and 2016 / mean of the sums over the same months "
                  "of 2014 and 2016 - 1, in %; ranked (non-null) when the district has at least 20 pixels, at least "
                  "half inside Accra's GHSL urban centre",
           "source": "geoBoundaries gbOpen GHA ADM2 (CC BY 4.0; Ghana Statistical Service); NASA VNP46A3 C2",
           "features": out}
    FRAMES.mkdir(parents=True, exist_ok=True)
    path = FRAMES / "accra-districts.geojson"
    path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    kb = path.stat().st_size / 1024
    print(f"build.py: accra-districts.geojson {kb:.1f} KB, {len(out)} districts, label {doc['labelFeature']}")


def write(name: str, data: object) -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC / name).write_text(text + "\n", encoding="utf-8")


# ------------------------------------------------------------ main build ---

def build() -> None:
    if not (RAW / "windows.json").exists():
        raise SystemExit("build.py: data/raw/ is empty; run fetch.py first.")
    args = sys.argv[1:]
    if args[:1] == ["--frames-only"]:
        keys = args[1].split(",")
        months = months_range("2012-01", last_real_month(keys))
        enc = encoding_from_data(keys)
        write_frames(keys, enc, months, with_coast=False)
        print(f"build.py: frames for {keys} (floor {enc.floor}, ceil {enc.ceil})")
        return
    run()


def check_budget() -> None:
    files = sorted(f for f in PUBLIC.rglob("*") if f.is_file())
    for f in files:
        print(f"build.py:   {f.relative_to(PUBLIC).as_posix()}  {f.stat().st_size / 1024:.1f} KB")
    total = sum(f.stat().st_size for f in files)
    print(f"build.py: data/public/ is {total / 1024:.1f} KB of {BUDGET_BYTES / 1024:.0f} KB")
    if total > BUDGET_BYTES:
        raise SystemExit(f"build.py: data/public/ is over budget ({total} > {BUDGET_BYTES} bytes)")
    ff = sorted(f for f in FRAMES.rglob("*") if f.is_file())
    for f in ff:
        print(f"build.py:   frames/{f.name}  {f.stat().st_size / 1024:.1f} KB")
    tf = sum(f.stat().st_size for f in ff)
    print(f"build.py: frames folder is {tf / 1024:.1f} KB of {FRAMES_BUDGET / 1024:.0f} KB")
    if tf > FRAMES_BUDGET:
        raise SystemExit("build.py: frames folder over 6 MB: ask Kofi (R2)")


if __name__ == "__main__":
    build()
    if sys.argv[1:2] != ["--frames-only"]:
        check_budget()
