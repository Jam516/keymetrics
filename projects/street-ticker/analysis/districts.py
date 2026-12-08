"""street-ticker district board (Kofi's reframe, 2026-12-05): the postcode-district repeat-sales chain
refitted alone, for the pairs bootstrap and the robustness refits. Imported by build.py.

The chain is the published one (model.cs_fit): England and Wales by group, each local authority
as a shrunk deviation from E&W, each postcode district as a shrunk deviation from its main LA,
with the empirical-Bayes penalty re-estimated on every fit.
"""

from __future__ import annotations

import time
from pathlib import Path

import numpy as np

from model import cs_fit

BOOT_REPS = 200
BOOT_SEED = 2026
# Minimum-pairs rule for a district to be ranked (per property group), fixed before ranking:
MIN_PAIRS = 300   # repeat-sale pairs in the district index
MIN_EARLY = 30    # of them with a first sale before 2002 (so 1995 is measured, not borrowed from the LA)
MIN_LATE = 30     # and with a resale in 2016 or later (so the end is measured too)


def fit_dist_chain(g, y1, y2, y, h, li, di, P, dist_lad, n_lad, n_dist):
    """E&W -> LA -> district on the given pairs; returns the district log index (n_dist*2, P)."""
    nat = cs_fit(g, y1, y2, y, h, 2, P)
    nl = np.arange(n_lad * 2) % 2
    la = cs_fit(li * 2 + g, y1, y2, y, h, n_lad * 2, P, parent=nat["logidx"][nl], parent_var=nat["var"][nl])
    pu = dist_lad[np.arange(n_dist * 2) // 2] * 2 + np.arange(n_dist * 2) % 2
    dist = cs_fit(di * 2 + g, y1, y2, y, h, n_dist * 2, P, parent=la["logidx"][pu], parent_var=la["var"][pu])
    return dist["logidx"], la["logidx"], nat["logidx"]


def chain_on(A, mask, P, dist_lad, n_lad, n_dist):
    a = {k: A[k][mask] for k in ("g", "y1", "y2", "y", "h", "li", "di")}
    return fit_dist_chain(a["g"], a["y1"], a["y2"], a["y"], a["h"], a["li"], a["di"], P, dist_lad, n_lad, n_dist)


def bootstrap(A, P, dist_lad, n_lad, n_dist, cache: Path, reps=BOOT_REPS, seed=BOOT_SEED, log=print):
    """Pairs bootstrap: resample all pairs with replacement, refit the whole chain (E&W, LA, district,
    empirical-Bayes penalties included), keep every district's log index path. Cached in `cache`
    (keyed on the pair count, P, reps and seed) because it takes about 20 minutes."""
    n = len(A["y"])
    # The key fingerprints the pair order too: the resamples index into it.
    fp = float(np.sum(A["y"][: min(n, 200_000)] * np.arange(1, min(n, 200_000) + 1)))
    key = f"{n}-{P}-{reps}-{seed}-{fp:.6f}"
    if cache.exists():
        z = np.load(cache)
        if str(z["key"]) == key:
            log(f"district bootstrap: cached ({key})")
            return z["paths"]
    rng = np.random.default_rng(seed)
    paths = np.zeros((reps, n_dist * 2, P), dtype=np.float32)
    cols = [A[k] for k in ("g", "y1", "y2", "y", "h", "li", "di")]
    t0 = time.time()
    for r in range(reps):
        ix = rng.integers(0, n, n)
        g, y1, y2, y, h, li, di = (c[ix] for c in cols)
        paths[r] = fit_dist_chain(g, y1, y2, y, h, li, di, P, dist_lad, n_lad, n_dist)[0]
        if r % 20 == 19:
            log(f"district bootstrap {r + 1}/{reps} ({time.time() - t0:.0f}s)")
    np.savez(cache, key=key, paths=paths)
    return paths


def spearman(a, b):
    ra = np.argsort(np.argsort(a))
    rb = np.argsort(np.argsort(b))
    return float(np.corrcoef(ra, rb)[0, 1])
