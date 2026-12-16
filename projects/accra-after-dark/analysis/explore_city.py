"""Exploration: one city's monthly series and coverage (prints only)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np  # noqa: E402

import build as B  # noqa: E402

key = sys.argv[1]
polys = B.ghsl_polygons()
per, _ = B.stack("VNP46A3", key, [f"{B.NN}_Quality"])
months = B.months_range("2012-01", per[-1])
S = B.city_series(key, polys[key], months)
cov = S["nn_coverage"]
print(key, "pixels", S["pixels"], "km2", round(S["km2"]), "months", len(months))
print("coverage quantiles", np.nanquantile(cov, [0.05, 0.1, 0.25, 0.5]).round(3))
for th in (0.3, 0.4, 0.5, 0.6, 0.7):
    print("gap months at", th, int(np.sum(~(cov >= th))))
for i, m in enumerate(months):
    if m[:4] in ("2014", "2015", "2016") or m in ("2024-03", "2024-04", "2026-04"):
        print(m, round(S["nn_sol"][i]) if np.isfinite(S["nn_sol"][i]) else None, round(cov[i], 2),
              "good", round(S["share_good"][i], 2), "gapf", round(S["share_gapfilled"][i], 2),
              "simple", round(S["nn_simple"][i]) if np.isfinite(S["nn_simple"][i]) else None)
print({y: {k: round(v, 1) for k, v in d.items()} for y, d in S["lit"].items() if y in ("2012", "2019", "2025")})
