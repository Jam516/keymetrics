# /// script
# requires-python = ">=3.12"
# dependencies = ["h5py", "numpy", "requests", "shapely", "pyproj", "truststore"]
# ///
"""accra-after-dark: recreate data/raw/ from the primary sources.

Run from the repo root:  uv run projects/accra-after-dark/fetch.py [stage ...]

Stages (default: all except a2, in this order):
  boundaries  GHSL Urban Centre Database R2024A (Sub-Saharan Africa, V1-2) and
              GADM 4.1 Ghana level 2; then the pixel windows (data/raw/windows.json)
  a3          VNP46A3 C2 monthly (Suomi NPP), every month, every city/donor window
  vj          VJ146A3 C2 monthly (NOAA-20), from 2018, the Accra window
  a4          VNP46A4 C2 annual (Suomi NPP), the coast Dakar to Lagos (rows only)
  a2          VNP46A2 C2 daily: Greater Accra, Jun 2014-Mar 2016, Jun-Aug 2016, Jun-Aug 2017
              and Jan-Jun 2024 (A2_WINDOWS); Abidjan (the control city for the per-pixel
              dark share), Jun 2014-Mar 2016, Jun-Aug 2016 and Jun-Aug 2017 (A2_ABIDJAN)
Options: --only <window,...>  --workers N (default 24)

How the NASA files are read: each granule is an HDF5 file on NASA Earthdata
Cloud (https://data.laadsdaac.earthdatacloud.nasa.gov/prod-lads/<product>/...),
found through NASA CMR. A GET with the Earthdata bearer token answers with a
redirect to a signed URL that serves HTTP Range requests, so only the chunk
rows (30 x 2400 gzip strips) that cover each window are downloaded, through
h5py on a small page-cached HTTP file object. h5py holds a global lock, so the
reads run in a process pool. Each granule's windows are cached in
data/raw/<product>/<tile>/<granule>.npz (with the window spec, so a changed
window re-reads); a rerun skips what is cached, so the script is resumable.

The token: EARTHDATA_TOKEN in the environment, or in .env.local at the repo
root (free from https://urs.earthdata.nasa.gov). It is never printed or saved.

data/raw/ is gitignored and never committed.
"""

from __future__ import annotations

import concurrent.futures as cf
import hashlib
import io
import json
import math
import os
import sqlite3
import sys
import time
import zipfile
from pathlib import Path

import numpy as np
import requests

try:  # the OS certificate store (the JRC server's chain needs it on Windows)
    import truststore

    truststore.inject_into_ssl()
except Exception:  # pragma: no cover
    pass

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RAW = HERE / "data" / "raw"
LOG = RAW / "fetch.log"

GHSL_URL = (
    "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/"
    "GHS_UCDB_REGION_R2024A/GHS_UCDB_REGION_SUB_SAHARAN_AFRICA_R2024A/V1-2/"
    "GHS_UCDB_REGION_SUB_SAHARAN_AFRICA_R2024A_V1_2.zip"
)
GHSL_GPKG = "GHS_UCDB_REGION_SUB_SAHARAN_AFRICA_R2024A.gpkg"
GHSL_LAYER = "GHSL_UCDB_THEME_GENERAL_CHARACTERISTICS_GLOBE_R2024A"
GADM_URL = "https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_GHA_2.json.zip"
# geoBoundaries gbOpen GHA ADM2 (CC BY 4.0; source: Ghana Statistical Service via USAID): the district
# lines the page publishes. GADM (non-commercial, no redistribution) only selects Greater Accra.
GEOB_URL = ("https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/"
            "gbOpen/GHA/ADM2/geoBoundaries-GHA-ADM2.geojson")
CMR = "https://cmr.earthdata.nasa.gov/search/granules.json"
CLOUD = "https://data.laadsdaac.earthdatacloud.nasa.gov/prod-lads/"
GRID = "HDFEOS/GRIDS/VIIRS_Grid_DNB_2d/Data Fields/"
PX = 240  # pixels per degree (15 arc-seconds)

# GHSL urban centres (ID_UC_G0 in R2024A), the role each plays, and why.
# Map cities get a display margin for the map view; donors only their polygon.
CITIES: dict[str, dict] = {
    "accra": {"id": 3175, "name": "Accra", "role": "map"},
    "lagos": {"id": 1289, "name": "Lagos", "role": "map"},
    "abidjan": {"id": 2996, "name": "Abidjan", "role": "map"},
    "dakar": {"id": 39, "name": "Dakar", "role": "map"},
    "kumasi": {"id": 1284, "name": "Kumasi", "role": "ghana"},
    "ibadan": {"id": 2880, "name": "Ibadan", "role": "donor"},
    "abuja": {"id": 7471, "name": "Abuja", "role": "donor"},
    "kano": {"id": 8125, "name": "Kano", "role": "donor"},
    "portharcourt": {"id": 7209, "name": "Port Harcourt", "role": "donor"},
    "douala": {"id": 832, "name": "Douala", "role": "donor"},
    "bamako": {"id": 391, "name": "Bamako", "role": "donor"},
    "freetown": {"id": 47, "name": "Freetown", "role": "donor"},
    "monrovia": {"id": 50, "name": "Monrovia", "role": "donor"},
}
MAP_MARGIN = 0.2  # degrees beyond the urban centre for the map views
DONOR_MARGIN = 0.02
COAST = (-17.6, 4.2, 4.0, 15.0)  # west, south, east, north (annual coast view)
# VNP46A2 daily windows. Jun 2014 onward gives every month of the 2014-2015 dumsor a same-month
# baseline; Jul 2016 and Jul 2017 (with Jul 2014) are the per-pixel baseline of the dark-pixel share.
A2_WINDOWS = [("2014-06-01", "2016-03-31"), ("2016-06-01", "2016-08-31"), ("2017-06-01", "2017-08-31"),
              ("2024-01-01", "2024-06-30")]
# Abidjan, the control under the same West African monsoon weather (not in Ghana's grid)
A2_ABIDJAN = [("2014-06-01", "2016-03-31"), ("2016-06-01", "2016-08-31"), ("2017-06-01", "2017-08-31")]

A3_FIELDS = [
    "NearNadir_Composite_Snow_Free",
    "NearNadir_Composite_Snow_Free_Num",
    "NearNadir_Composite_Snow_Free_Quality",
    "AllAngle_Composite_Snow_Free",
    "AllAngle_Composite_Snow_Free_Quality",
    "Land_Water_Mask",
]
A4_FIELDS = ["NearNadir_Composite_Snow_Free", "NearNadir_Composite_Snow_Free_Quality", "Land_Water_Mask"]
A2_FIELDS = ["DNB_BRDF-Corrected_NTL", "Mandatory_Quality_Flag", "QF_Cloud_Mask"]


def log(msg: str) -> None:
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} {msg}"
    print(line, flush=True)
    RAW.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def token() -> str:
    t = os.environ.get("EARTHDATA_TOKEN")
    if t:
        return t.strip()
    env = ROOT / ".env.local"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("EARTHDATA_TOKEN="):
                return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("fetch.py: set EARTHDATA_TOKEN (env or .env.local at the repo root).")


def download(url: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    with requests.get(url, stream=True, timeout=300, headers={"User-Agent": "keymetrics-trends/1.0"}) as r:
        r.raise_for_status()
        with tmp.open("wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    tmp.replace(dest)
    log(f"downloaded {dest.name} ({dest.stat().st_size / 1e6:.1f} MB) <- {url}")


# --------------------------------------------------------------- boundaries --

def gpkg_geom(blob: bytes):
    """GeoPackage geometry blob -> shapely geometry (strip the GP header)."""
    from shapely import wkb

    flags = blob[3]
    env = (flags >> 1) & 0b111
    n = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]
    return wkb.loads(bytes(blob[8 + n:]))


def stage_boundaries() -> None:
    bdir = RAW / "boundaries"
    download(GHSL_URL, bdir / "ucdb_ssa.zip")
    download(GADM_URL, bdir / "gadm41_GHA_2.json.zip")
    download(GEOB_URL, bdir / "geoBoundaries-GHA-ADM2.geojson")
    with zipfile.ZipFile(bdir / "ucdb_ssa.zip") as z:
        for n in (GHSL_GPKG, "readme_V1_2.txt"):
            if not (bdir / n).exists():
                z.extract(n, bdir)
    with zipfile.ZipFile(bdir / "gadm41_GHA_2.json.zip") as z:
        if not (bdir / "gadm41_GHA_2.json").exists():
            z.extract("gadm41_GHA_2.json", bdir)
    write_windows()


def city_polygons() -> dict[str, object]:
    """GHSL urban-centre polygons (2025 extent), reprojected Mollweide -> lon/lat."""
    from pyproj import Transformer
    from shapely.ops import transform

    tr = Transformer.from_crs("ESRI:54009", "EPSG:4326", always_xy=True)
    con = sqlite3.connect(RAW / "boundaries" / GHSL_GPKG)
    out = {}
    for key, c in CITIES.items():
        row = con.execute(
            f'select geom, GC_UCN_MAI_2025, GC_UCA_KM2_2025, GC_POP_TOT_2025 from "{GHSL_LAYER}" where ID_UC_G0=?',
            (c["id"],),
        ).fetchone()
        if row is None:
            raise SystemExit(f"fetch.py: GHSL urban centre {c['id']} ({key}) not found")
        out[key] = {
            "geom": transform(tr.transform, gpkg_geom(row[0])),
            "ghsl_name": row[1],
            "area_km2": row[2],
            "pop_2025": row[3],
        }
    return out


def greater_accra_bbox() -> tuple[float, float, float, float]:
    d = json.loads((RAW / "boundaries" / "gadm41_GHA_2.json").read_text(encoding="utf-8"))
    xs, ys = [], []

    def walk(c):
        if isinstance(c[0], (int, float)):
            xs.append(c[0])
            ys.append(c[1])
        else:
            for k in c:
                walk(k)

    for f in d["features"]:
        if f["properties"]["NAME_1"] == "GreaterAccra":
            walk(f["geometry"]["coordinates"])
    return min(xs), min(ys), max(xs), max(ys)


def snap(w: float, s: float, e: float, n: float) -> dict:
    """Degrees -> global 15'' pixel window [r0, r1) x [c0, c1), row 0 at 90N."""
    c0 = math.floor((w + 180) * PX)
    c1 = math.ceil((e + 180) * PX)
    r0 = math.floor((90 - n) * PX)
    r1 = math.ceil((90 - s) * PX)
    return {"r0": r0, "r1": r1, "c0": c0, "c1": c1,
            "bbox": [c0 / PX - 180, 90 - r1 / PX, c1 / PX - 180, 90 - r0 / PX]}


def write_windows() -> None:
    polys = city_polygons()
    ga = greater_accra_bbox()
    wins = {}
    for key, p in polys.items():
        w, s, e, n = p["geom"].bounds
        m = MAP_MARGIN if CITIES[key]["role"] == "map" else DONOR_MARGIN
        w, s, e, n = w - m, s - m, e + m, n + m
        if key == "accra":  # the map view also holds every Greater Accra district
            w, s, e, n = min(w, ga[0] - 0.05), min(s, ga[1] - 0.05), max(e, ga[2] + 0.05), max(n, ga[3] + 0.05)
        wins[key] = snap(w, s, e, n) | {
            "role": CITIES[key]["role"], "name": CITIES[key]["name"], "ghsl_id": CITIES[key]["id"],
            "ghsl_name": p["ghsl_name"], "area_km2": p["area_km2"], "pop_2025": p["pop_2025"],
            "polygon_bounds": list(p["geom"].bounds),
        }
    wins["coast"] = snap(*COAST) | {"role": "coast", "name": "Coast"}
    wins["greater_accra"] = snap(ga[0] - 0.02, ga[1] - 0.02, ga[2] + 0.02, ga[3] + 0.02) | {"role": "daily"}
    ab = polys["abidjan"]["geom"].bounds  # the daily control: Abidjan's GHSL polygon plus 0.02 degrees
    wins["abidjan_daily"] = snap(ab[0] - 0.02, ab[1] - 0.02, ab[2] + 0.02, ab[3] + 0.02) | {"role": "daily"}
    (RAW / "windows.json").write_text(json.dumps(wins, indent=1), encoding="utf-8")
    for k, v in wins.items():
        log(f"window {k}: {v['r1'] - v['r0']} x {v['c1'] - v['c0']} px, bbox {[round(x, 4) for x in v['bbox']]}")


def windows() -> dict:
    p = RAW / "windows.json"
    if not p.exists() or "abidjan_daily" not in json.loads(p.read_text(encoding="utf-8")):
        write_windows()
    return json.loads(p.read_text(encoding="utf-8"))


def tiles_for(win: dict) -> list[tuple[str, dict]]:
    """Split a global window into per-tile slices: [(hXXvYY, {r0,r1,c0,c1 local, gr0, gc0})]."""
    out = []
    for v in range(win["r0"] // 2400, (win["r1"] - 1) // 2400 + 1):
        for h in range(win["c0"] // 2400, (win["c1"] - 1) // 2400 + 1):
            r0, r1 = max(win["r0"], v * 2400), min(win["r1"], (v + 1) * 2400)
            c0, c1 = max(win["c0"], h * 2400), min(win["c1"], (h + 1) * 2400)
            out.append((f"h{h:02d}v{v:02d}", {"r0": r0 - v * 2400, "r1": r1 - v * 2400,
                                              "c0": c0 - h * 2400, "c1": c1 - h * 2400,
                                              "gr0": r0, "gc0": c0}))
    return out


# --------------------------------------------------------------------- CMR --

def granules(product: str, tile: str) -> list[tuple[str, str]]:
    """[(YYYY-MM-DD, cloud href)] for a product/tile, cached for the run in data/raw/cmr/."""
    cache = RAW / "cmr" / f"{product}_{tile}.json"
    if cache.exists() and time.time() - cache.stat().st_mtime < 6 * 3600:
        return [tuple(x) for x in json.loads(cache.read_text())]
    out, page = [], 1
    while True:
        r = requests.get(CMR, params={
            "short_name": product, "version": "2", "page_size": 2000, "page_num": page,
            "readable_granule_name": f"*{tile}*", "options[readable_granule_name][pattern]": "true",
        }, timeout=120)
        r.raise_for_status()
        ent = r.json()["feed"]["entry"]
        for e in ent:
            href = [l["href"] for l in e["links"] if l.get("href", "").startswith(CLOUD) and l["href"].endswith(".h5")]
            if href:
                out.append((e["time_start"][:10], href[0]))
        if len(ent) < 2000:
            break
        page += 1
    out = sorted(set(out))
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out))
    return out


# --------------------------------------------------------------- range read --

class RangeFile(io.RawIOBase):
    """Seekable HTTP file over Range requests with a page cache."""

    def __init__(self, url: str, size: int, page: int = 16384):
        self.url, self.size, self.page, self.pos = url, size, page, 0
        self.cache: dict[int, bytes] = {}
        self.req = self.bytes = 0
        self.ses = requests.Session()

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos

    def seek(self, o, w=0):
        self.pos = {0: o, 1: self.pos + o, 2: self.size + o}[w]
        return self.pos

    def readinto(self, b):
        n = min(len(b), self.size - self.pos)
        if n <= 0:
            return 0
        p0, p1 = self.pos // self.page, (self.pos + n - 1) // self.page
        miss = [p for p in range(p0, p1 + 1) if p not in self.cache]
        i = 0
        while i < len(miss):  # one request per contiguous run of missing pages
            j = i
            while j + 1 < len(miss) and miss[j + 1] == miss[j] + 1:
                j += 1
            a, z = miss[i] * self.page, min(self.size, (miss[j] + 1) * self.page) - 1
            r = self.ses.get(self.url, headers={"Range": f"bytes={a}-{z}"}, timeout=180)
            r.raise_for_status()
            self.req += 1
            self.bytes += len(r.content)
            for k, p in enumerate(range(miss[i], miss[j] + 1)):
                self.cache[p] = r.content[k * self.page:(k + 1) * self.page]
            i = j + 1
        data = b"".join(self.cache[p] for p in range(p0, p1 + 1))
        off = self.pos - p0 * self.page
        b[:n] = data[off:off + n]
        self.pos += n
        return n


def spec_hash(spec: dict) -> str:
    return hashlib.sha1(json.dumps(spec, sort_keys=True).encode()).hexdigest()[:12]


def read_granule(job: dict) -> dict:
    """Worker: read every window of one granule; save an .npz; return a status."""
    import h5py

    dest = Path(job["dest"])
    h = spec_hash({"w": job["wins"], "f": job["fields"]})
    if dest.exists():
        try:
            with np.load(dest) as z:
                if str(z["_spec"]) == h:
                    return {"ok": True, "cached": True, "dest": str(dest)}
        except Exception:
            pass
    err = None
    for attempt in range(8):
        try:
            t0 = time.time()
            r = requests.get(job["href"], headers={"Authorization": f"Bearer {job['token']}"},
                             allow_redirects=False, timeout=90)
            loc = r.headers.get("location")
            if not loc:
                raise RuntimeError(f"no redirect (HTTP {r.status_code})")
            size = int(requests.get(loc, headers={"Range": "bytes=0-0"}, timeout=90)
                       .headers["content-range"].split("/")[1])
            rf = RangeFile(loc, size, 16384)
            out = {"_spec": np.array(h)}
            with h5py.File(io.BufferedReader(rf, buffer_size=16384), "r") as f:
                grid = job.get("grid", GRID)
                for wname, s in job["wins"].items():
                    sl = (slice(s["r0"], s["r1"]), slice(s["c0"], s["c1"]))
                    for fld in job["fields"]:
                        out[f"{wname}/{fld}"] = f[grid + fld][sl]
                    out[f"{wname}/_origin"] = np.array([s["gr0"], s["gc0"]])
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_name(dest.name + ".part.npz")
            np.savez_compressed(tmp, **out)
            tmp.replace(dest)
            return {"ok": True, "cached": False, "dest": str(dest), "req": rf.req,
                    "mb": rf.bytes / 1e6, "s": time.time() - t0}
        except Exception as ex:  # retry with backoff
            err = f"{type(ex).__name__}: {ex}"
            # back off longer on network loss so a short outage does not empty the queue
            time.sleep(min(120, 10 * 2 ** attempt))
    return {"ok": False, "dest": str(dest), "error": err[:300]}


def run_jobs(jobs: list[dict], label: str, workers: int) -> None:
    todo = []
    for j in jobs:
        todo.append(j)
    log(f"{label}: {len(todo)} granules, {workers} workers")
    done = fails = cached = 0
    mb = 0.0
    t0 = time.time()
    with cf.ProcessPoolExecutor(workers) as ex:
        futs = {ex.submit(read_granule, j): j for j in todo}
        for fu in cf.as_completed(futs):
            res = fu.result()
            done += 1
            if not res["ok"]:
                fails += 1
                log(f"{label}: FAIL {Path(res['dest']).name}: {res['error']}")
            elif res["cached"]:
                cached += 1
            else:
                mb += res["mb"]
            if done % 25 == 0 or done == len(todo):
                log(f"{label}: {done}/{len(todo)} ({cached} cached, {fails} failed, {mb:.0f} MB, {time.time() - t0:.0f} s)")
    if fails:
        log(f"{label}: {fails} granules failed; rerun fetch.py to retry them")


def monthly_jobs(product: str, keys: list[str], tok: str, since: str = "2012-01") -> list[dict]:
    wins = windows()
    by_tile: dict[str, dict] = {}
    for k in keys:
        for tile, s in tiles_for(wins[k]):
            by_tile.setdefault(tile, {})[k] = s
    jobs = []
    for tile, ws in sorted(by_tile.items()):
        for date, href in granules(product, tile):
            if date[:7] < since:
                continue
            jobs.append({"href": href, "token": tok, "wins": ws, "fields": A3_FIELDS,
                         "dest": str(RAW / product.lower() / tile / (Path(href).stem + ".npz"))})
    return jobs


def stage_a3(tok: str, only: list[str] | None, workers: int) -> None:
    keys = only or [k for k in CITIES]
    jobs = monthly_jobs("VNP46A3", keys, tok)
    accra_tiles = {t for t, _ in tiles_for(windows()["accra"])}
    jobs.sort(key=lambda j: (Path(j["dest"]).parent.name not in accra_tiles, j["dest"]))  # Accra first
    run_jobs(jobs, "a3", workers)


def stage_vj(tok: str, workers: int) -> None:
    run_jobs(monthly_jobs("VJ146A3", ["accra"], tok), "vj", workers)


def stage_a4(tok: str, workers: int) -> None:
    wins = windows()
    jobs = []
    for tile, s in tiles_for(wins["coast"]):
        for date, href in granules("VNP46A4", tile):
            jobs.append({"href": href, "token": tok, "wins": {"coast": s}, "fields": A4_FIELDS,
                         "dest": str(RAW / "vnp46a4" / tile / (Path(href).stem + ".npz"))})
    run_jobs(jobs, "a4", workers)


def stage_a2(tok: str, workers: int) -> None:
    """Greater Accra granules go to <granule>.npz, Abidjan's to <granule>.abidjan_daily.npz (one
    window per file, so adding Abidjan does not invalidate the Greater Accra cache)."""
    wins = windows()
    jobs = []
    for key, spans, suffix in (("greater_accra", A2_WINDOWS, ".npz"), ("abidjan_daily", A2_ABIDJAN, ".abidjan_daily.npz")):
        for tile, s in tiles_for(wins[key]):
            for date, href in granules("VNP46A2", tile):
                if not any(a <= date <= b for a, b in spans):
                    continue
                jobs.append({"href": href, "token": tok, "wins": {key: s}, "fields": A2_FIELDS,
                             "dest": str(RAW / "vnp46a2" / tile / (Path(href).stem + suffix))})
    run_jobs(jobs, "a2", workers)


def main() -> None:
    args = sys.argv[1:]
    workers, only, stages = 24, None, []
    i = 0
    while i < len(args):
        if args[i] == "--workers":
            workers = int(args[i + 1]); i += 2
        elif args[i] == "--only":
            only = args[i + 1].split(","); i += 2
        else:
            stages.append(args[i]); i += 1
    stages = stages or ["boundaries", "a3", "vj", "a4"]
    RAW.mkdir(parents=True, exist_ok=True)
    tok = token()
    for st in stages:
        t0 = time.time()
        if st == "boundaries":
            stage_boundaries()
        elif st == "windows":
            write_windows()
        elif st == "a3":
            stage_a3(tok, only, workers)
        elif st == "vj":
            stage_vj(tok, workers)
        elif st == "a4":
            stage_a4(tok, workers)
        elif st == "a2":
            stage_a2(tok, workers)
        else:
            raise SystemExit(f"fetch.py: unknown stage {st}")
        log(f"stage {st} done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
