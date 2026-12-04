# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Day 2 (street-ticker): recreate data/raw/ from the primary sources.

Run from the repo root: uv run projects/day-02-street-ticker/fetch.py [--force]

data/raw/ is gitignored: nothing large is committed, and anyone can rebuild
it with this script. Files already present are kept (the Price Paid file is
5.6 GB); pass --force to download again. The ONSPD zip is unpacked to
data/raw/onspd/ (only the main data CSV and the LA names lookup are kept).
"""

import shutil
import sys
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"
UA = {"User-Agent": "keymetrics-20/1.0"}

SOURCES: dict[str, str] = {
    # HM Land Registry Price Paid Data, complete file (OGL v3.0 + PAF/OS address terms)
    "pp-complete.csv": "https://price-paid-data.publicdata.landregistry.gov.uk/pp-complete.csv",
    # ONS CPI INDEX 00: ALL ITEMS 2015=100 (D7BT), monthly (OGL v3.0)
    "cpi-d7bt.csv": "https://www.ons.gov.uk/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7bt/mm23",
    # ONS Postcode Directory, November 2026 (OGL v3.0; OS and Royal Mail data)
    "onspd.zip": "https://www.arcgis.com/sharing/rest/content/items/c30935856807445cb57da840abf54b29/data",
    # UK House Price Index full file, September 2026 (reconciliation only; OGL v3.0)
    "uk-hpi.csv": "https://publicdata.landregistry.gov.uk/market-trend-data/house-price-index-data/UK-HPI-full-file-2026-09.csv",
}


def download(name: str, url: str, force: bool) -> None:
    dest = RAW / name
    if dest.exists() and dest.stat().st_size > 0 and not force:
        print(f"fetch.py: {name} present ({dest.stat().st_size:,} bytes), skipped")
        return
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urlopen(Request(url, headers=UA)) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, length=1 << 22)
    tmp.replace(dest)
    print(f"fetch.py: {name} ({dest.stat().st_size:,} bytes) <- {url}")


def unpack_onspd() -> None:
    out = RAW / "onspd"
    if out.exists() and len(list(out.glob("*.csv"))) >= 2:
        return
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(RAW / "onspd.zip") as z:
        names = z.namelist()
        # Main file: Data/ONSPD_<MON>_<YYYY>_UK.csv (the per-area splits are skipped).
        main = [n for n in names if n.lower().endswith("_uk.csv") and "/data/" in ("/" + n.lower())]
        las = [n for n in names if "local authority district names and codes" in n.lower() and n.lower().endswith(".csv")]
        for n in main[:1] + las[:1]:
            target = out / Path(n).name
            with z.open(n) as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst, length=1 << 22)
            print(f"fetch.py: unpacked {n}")
        if not main:
            raise SystemExit("fetch.py: ONSPD main CSV not found in the zip: " + ", ".join(names[:20]))


def main() -> None:
    force = "--force" in sys.argv
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        download(name, url, force)
    unpack_onspd()


if __name__ == "__main__":
    main()
