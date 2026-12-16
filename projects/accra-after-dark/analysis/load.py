"""Shared loaders for the analysis scripts (build.py has its own copy of the
same logic; this module is for exploration only).

Usage (from the repo root):
  uv run --with numpy --with shapely --with pyproj python projects/accra-after-dark/analysis/<script>.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parents[1]
RAW = HERE / "data" / "raw"


def windows() -> dict:
    return json.loads((RAW / "windows.json").read_text(encoding="utf-8"))


def stack(product: str, key: str, fields: list[str]) -> tuple[list[str], dict[str, np.ndarray]]:
    """Stitch every cached granule of `product` for window `key` into [T, H, W] arrays."""
    w = windows()[key]
    H, W = w["r1"] - w["r0"], w["c1"] - w["c0"]
    by_period: dict[str, dict[str, np.ndarray]] = {}
    for f in sorted((RAW / product.lower()).glob("*/*.npz")):
        if f.name.endswith(".part.npz"):
            continue
        ydoy = f.name.split(".")[1]  # A2015001
        y, doy = int(ydoy[1:5]), int(ydoy[5:8])
        import datetime as dt

        d = dt.date(y, 1, 1) + dt.timedelta(doy - 1)
        period = d.isoformat()[:7] if product != "VNP46A2" else d.isoformat()
        with np.load(f) as z:
            if f"{key}/_origin" not in z.files:
                continue
            gr0, gc0 = z[f"{key}/_origin"]
            for fld in fields:
                a = z[f"{key}/{fld}"]
                dst = by_period.setdefault(period, {})
                if fld not in dst:
                    fill = np.nan if a.dtype.kind == "f" else np.iinfo(a.dtype).max
                    dst[fld] = np.full((H, W), fill, dtype=a.dtype)
                r, c = gr0 - w["r0"], gc0 - w["c0"]
                dst[fld][r:r + a.shape[0], c:c + a.shape[1]] = a
    periods = sorted(by_period)
    out = {fld: np.stack([by_period[p][fld] for p in periods]) for fld in fields}
    return periods, out
