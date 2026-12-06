"""street-ticker estimators: Case-Shiller weighted repeat sales (BMN first stage) with a
hierarchy E&W -> local authority -> postcode district, and street indices as
ridge-shrunk piecewise-linear deviations from the district (empirical Bayes).

Every level uses annual period dummies (1995 = base). A child level (LA, district)
is fitted as a deviation path from its parent, with a ridge penalty on the
year-to-year changes of that deviation; the penalty is 1/tau^2 where tau^2 is the
between-unit variance of those changes, estimated from well-sampled units by a
Paule-Mandel moment estimator (empirical Bayes). E&W has no parent and no penalty.

Case-Shiller stages, per unit:
  1. BMN: OLS of log(p2/p1) on period dummies (-1 at first sale, +1 at second).
  2. Regress squared stage-1 residuals on the holding interval (years): var = a + b*h.
  3. WLS with weights 1/(a + b*h).
Posterior covariance of the period effects = inverse of the penalised weighted
normal matrix (weights are inverse variances), giving the 80% bands.
"""

from __future__ import annotations

import numpy as np

from common import KNOTS

Z80 = 1.2815515655446004
VAR_FLOOR = 0.002


def pm_tau2(est: np.ndarray, var: np.ndarray, iters: int = 50) -> float:
    """Paule-Mandel / DerSimonian-style moment estimate of the between-unit variance."""
    ok = np.isfinite(est) & np.isfinite(var) & (var > 0)
    e, v = est[ok], var[ok]
    if e.size < 20:
        return 1e-4
    tau2 = max(np.mean(e**2 - v), 1e-6)
    for _ in range(iters):
        w = 1.0 / (tau2 + v) ** 2
        new = max(np.sum(w * (e**2 - v)) / np.sum(w), 1e-6)
        if abs(new - tau2) < 1e-9:
            break
        tau2 = new
    return float(tau2)


def diff_penalty(P: int) -> np.ndarray:
    """First-difference penalty on delta_1..delta_{P-1} with delta_0 = 0."""
    D = np.eye(P - 1) - np.eye(P - 1, k=-1)
    return D.T @ D


def assemble(unit, y1, y2, w, wy, n_units, P):
    key = (unit.astype(np.int64) * P + y1) * P + y2
    W = np.bincount(key, weights=w, minlength=n_units * P * P).reshape(n_units, P, P)
    WY = np.bincount(key, weights=wy, minlength=n_units * P * P).reshape(n_units, P, P)
    idx = np.arange(P)
    W[:, idx, idx] = 0.0
    WY[:, idx, idx] = 0.0
    A = -(W + W.transpose(0, 2, 1))
    A[:, idx, idx] = W.sum(2) + W.sum(1)
    b = WY.sum(1) - WY.sum(2)
    return A, b


def solve_units(A, b, lam_u, P, want_cov=False):
    L = diff_penalty(P)
    Ar = A[:, 1:, 1:] + lam_u[:, None, None] * L[None] + 1e-9 * np.eye(P - 1)[None]
    d = np.linalg.solve(Ar, b[:, 1:, None])[..., 0]
    delta = np.concatenate([np.zeros((A.shape[0], 1)), d], axis=1)
    if not want_cov:
        return delta, None
    C = np.linalg.inv(Ar)
    return delta, C


def stage2(unit, h, r2, n_units, min_pairs, default=None):
    n = np.bincount(unit, minlength=n_units).astype(float)
    sh = np.bincount(unit, h, n_units)
    shh = np.bincount(unit, h * h, n_units)
    sr = np.bincount(unit, r2, n_units)
    shr = np.bincount(unit, h * r2, n_units)
    if default is None:
        N, SH, SHH, SR, SHR = n.sum(), sh.sum(), shh.sum(), sr.sum(), shr.sum()
        bb = (N * SHR - SH * SR) / (N * SHH - SH**2)
        default = (max((SR - bb * SH) / N, VAR_FLOOR), max(bb, 0.0))
    with np.errstate(divide="ignore", invalid="ignore"):
        den = n * shh - sh**2
        b = (n * shr - sh * sr) / den
        a = (sr - b * sh) / n
    good = (n >= min_pairs) & np.isfinite(a) & np.isfinite(b) & (a > 0) & (b >= 0)
    a = np.where(good, a, default[0])
    b = np.where(good, b, default[1])
    return a, b, default


def cs_fit(unit, y1, y2, y, h, n_units, P, parent=None, parent_var=None,
           eb=True, min_pairs_s2=1000, min_pairs_eb=300, s2_default=None):
    """Case-Shiller fit for n_units units (optionally as deviations from a parent path).

    unit, y1, y2: int arrays (period indices); y: log price ratio; h: hold in years.
    parent: (n_units, P) parent log index per unit (None for a top level).
    Returns dict with logidx (n_units,P), var (n_units,P), a, b (stage-2), w per pair,
    tau2, n per unit.
    """
    unit = unit.astype(np.int64)
    if parent is not None:
        target = y - (parent[unit, y2] - parent[unit, y1])
    else:
        target = y
    n = np.bincount(unit, minlength=n_units)
    weak = np.full(n_units, 1.0 if parent is not None else 0.0)
    # Stage 1 (BMN), unweighted, with a very weak penalty for numerical safety.
    A, b = assemble(unit, y1, y2, np.ones_like(y), target, n_units, P)
    delta, _ = solve_units(A, b, weak, P)
    r = target - (delta[unit, y2] - delta[unit, y1])
    # Stage 2: squared residuals on holding interval.
    a2, b2, s2_default = stage2(unit, h, r * r, n_units, min_pairs_s2, s2_default)
    var_i = np.maximum(a2[unit] + b2[unit] * h, VAR_FLOOR)
    w = 1.0 / var_i
    A, b = assemble(unit, y1, y2, w, w * target, n_units, P)
    tau2 = None
    if parent is not None and eb:
        # Empirical Bayes: between-unit variance of year-to-year deviation changes.
        d0, C0 = solve_units(A, b, np.full(n_units, 4.0), P, want_cov=True)
        dd = np.diff(d0, axis=1)  # (n_units, P-1)
        Cf = np.zeros((n_units, P, P))
        Cf[:, 1:, 1:] = C0
        diag = np.diagonal(Cf, axis1=1, axis2=2)
        off = np.diagonal(Cf, offset=1, axis1=1, axis2=2)
        vd = diag[:, 1:] + diag[:, :-1] - 2 * off
        sel = n >= min_pairs_eb
        tau2 = pm_tau2(dd[sel].ravel(), vd[sel].ravel())
        lam = np.full(n_units, 1.0 / tau2)
    elif parent is not None:
        lam = np.full(n_units, 4.0)
    else:
        lam = np.zeros(n_units)
    delta, C = solve_units(A, b, lam, P, want_cov=True)
    var = np.zeros((n_units, P))
    var[:, 1:] = np.diagonal(C, axis1=1, axis2=2)
    logidx = delta + (parent if parent is not None else 0.0)
    if parent_var is not None:
        var = var + parent_var
    return {"logidx": logidx, "var": var, "a": a2, "b": b2, "w": w, "tau2": tau2, "n": n,
            "s2_default": s2_default, "cov": C}


def overlaps(t_lo, t_hi, last_end):
    """Years of [t_lo, t_hi] inside each street-deviation period (KNOTS, last open-ended)."""
    edges = list(KNOTS) + [last_end]
    out = np.zeros((np.size(t_lo), len(KNOTS)))
    for k in range(len(KNOTS)):
        lo, hi = edges[k], edges[k + 1]
        out[:, k] = np.clip(np.minimum(t_hi, hi) - np.maximum(t_lo, lo), 0, None)
    return out


def street_fit(sid, n_streets, t1, t2, w, r, sgroup, n_groups, last_end, min_eb_pairs=10):
    """Ridge-shrunk piecewise-linear street deviations (4 slopes per street).

    sid: street id per pair; r: residual of the pair against its district index; w: its
    Case-Shiller weight. sgroup: per street, the (region x property group) id used for the
    empirical-Bayes prior variance of each slope. Returns gamma (n,4), Sigma (n,4,4), tau2 (G,4).
    """
    X = overlaps(t1, t2, last_end)
    K = X.shape[1]
    M = np.zeros((n_streets, K, K))
    v = np.zeros((n_streets, K))
    for i in range(K):
        v[:, i] = np.bincount(sid, w * X[:, i] * r, n_streets)
        for j in range(i, K):
            m = np.bincount(sid, w * X[:, i] * X[:, j], n_streets)
            M[:, i, j] = m
            M[:, j, i] = m
    npairs = np.bincount(sid, minlength=n_streets)
    # Unpenalised estimates for the moment estimator (tiny ridge for rank-deficient streets).
    Mr = M + 1e-6 * np.eye(K)[None]
    Minv = np.linalg.inv(Mr)
    g0 = np.einsum("nij,nj->ni", Minv, v)
    V0 = np.diagonal(Minv, axis1=1, axis2=2)
    tau2 = np.zeros((n_groups, K))
    for g in range(n_groups):
        sel = (sgroup == g) & (npairs >= min_eb_pairs)
        for k in range(K):
            ok = sel & (V0[:, k] < 1.0)  # periods the street has real information on
            tau2[g, k] = pm_tau2(g0[ok, k], V0[ok, k]) if ok.sum() >= 20 else np.nan
    # Fall back to the property-group median where a region-period has too few streets.
    for k in range(K):
        col = tau2[:, k]
        col[np.isnan(col)] = np.nanmedian(col) if np.isfinite(col).any() else 1e-4
    prior = 1.0 / tau2[sgroup]  # (n, K)
    Ap = M + prior[:, :, None] * np.eye(K)[None]
    Sigma = np.linalg.inv(Ap)
    gamma = np.einsum("nij,nj->ni", Sigma, v)
    return gamma, Sigma, tau2, npairs


# ---------------------------------------------------------------- robust street fit (v3)
# From the /crew statistician's replacement (.crew/statistician/street_fit_robust.py, CREW.md #1).
# Same piecewise-linear empirical-Bayes ridge as street_fit, with two changes to the pair noise model:
#  (1) price-level heteroskedasticity: Case-Shiller stage 2 extended to var = (a + b*h) * m(q), where
#      q = first price / median first price of the pair's district x group x first-sale year, and m(q) is
#      estimated nationally by q bin from the street residuals (floor 1: never narrower than Case-Shiller);
#  (2) per-street overdispersion phi_s = (NU0 + sum w e^2) / (NU0 + n - 2), floored at 1 (a scaled
#      inverse-chi-square shrinkage toward 1 with NU0 prior degrees of freedom), so a street whose pairs
#      scatter more than its district's noise model gets wider bands and more shrinkage.
# Pairs with q < DROP_Q are excluded from street fits before this is called (build.py).

QEDGES = np.array([0, .2, .3, .4, .5, .7, 1, 1.5, 2.5, np.inf])
NU0 = 10.0
DROP_Q = 0.3


def rel_price(p1, du, y1):
    """First price relative to the median first price of its district unit x first-sale year."""
    key = du.astype(np.int64) * 64 + y1
    o = np.argsort(key, kind="stable")
    ks = key[o]
    lp = np.log(p1[o])
    starts = np.r_[0, np.nonzero(np.diff(ks))[0] + 1]
    ends = np.r_[starts[1:], len(ks)]
    med = np.empty(len(ks))
    for a, b in zip(starts, ends):
        med[a:b] = np.median(lp[a:b])
    out = np.empty(len(ks))
    out[o] = np.exp(lp - med)
    return out


def _moments(sid, n, X, w, r):
    K = X.shape[1]
    M = np.zeros((n, K, K))
    v = np.zeros((n, K))
    for i in range(K):
        v[:, i] = np.bincount(sid, w * X[:, i] * r, n)
        for j in range(i, K):
            m = np.bincount(sid, w * X[:, i] * X[:, j], n)
            M[:, i, j] = m
            M[:, j, i] = m
    return M, v


def _eb(M, v, sgroup, n_groups, npairs, min_eb_pairs=10):
    K = M.shape[1]
    Minv = np.linalg.inv(M + 1e-6 * np.eye(K)[None])
    g0 = np.einsum("nij,nj->ni", Minv, v)
    V0 = np.diagonal(Minv, axis1=1, axis2=2)
    tau2 = np.full((n_groups, K), np.nan)
    for g in range(n_groups):
        sel = (sgroup == g) & (npairs >= min_eb_pairs)
        for k in range(K):
            ok = sel & (V0[:, k] < 1.0)
            if ok.sum() >= 20:
                tau2[g, k] = pm_tau2(g0[ok, k], V0[ok, k])
    for k in range(K):
        col = tau2[:, k]
        col[np.isnan(col)] = np.nanmedian(col) if np.isfinite(col).any() else 1e-4
    Sigma = np.linalg.inv(M + (1.0 / tau2[sgroup])[:, :, None] * np.eye(K)[None])
    return np.einsum("nij,nj->ni", Sigma, v), Sigma, tau2


def fit_streets(sid, n, X, w, r, sgroup, n_groups, q=None, robust=True, iters=2):
    """Robust street fit. Returns gamma (n,K), Sigma (n,K,K), tau2, npairs, phi, qmult (by q bin)."""
    npairs = np.bincount(sid, minlength=n)
    M, v = _moments(sid, n, X, w, r)
    gamma, Sigma, tau2 = _eb(M, v, sgroup, n_groups, npairs)
    phi = np.ones(n)
    ratio = np.ones(len(QEDGES) - 1)
    # history: the national quantities of every iteration (prior variances, q-bin ratios before the floor),
    # written to data/public/street_model.json so a street can be refitted from its own pairs alone.
    history = [dict(tau2=tau2.copy(), qmult=None)]
    if not robust:
        return dict(gamma=gamma, Sigma=Sigma, tau2=tau2, npairs=npairs, phi=phi, qmult=ratio, history=history)
    nb = len(QEDGES) - 1
    for _ in range(iters):
        e = r - np.einsum("nk,nk->n", X, gamma[sid])
        mult = np.ones(len(r))
        if q is not None:
            b = np.clip(np.searchsorted(QEDGES, q, side="right") - 1, 0, nb - 1)
            cnt = np.bincount(b, minlength=nb)
            ratio = np.bincount(b, e**2 * w, nb) / np.maximum(cnt, 1)
            ratio = ratio / np.median(ratio[cnt > 0])
            mult = np.maximum(ratio[b], 1.0)
        w2 = w / mult
        ss = np.bincount(sid, e**2 * w2, n)
        phi = np.maximum((NU0 + ss) / (NU0 + np.maximum(npairs - 2, 0)), 1.0)
        w3 = w2 / phi[sid]
        M, v = _moments(sid, n, X, w3, r)
        gamma, Sigma, tau2 = _eb(M, v, sgroup, n_groups, npairs)
        history.append(dict(tau2=tau2.copy(), qmult=ratio.copy()))
    return dict(gamma=gamma, Sigma=Sigma, tau2=tau2, npairs=npairs, phi=phi, qmult=ratio, history=history)


def split_half(sid, n, X, w, r, q, sgroup, n_groups, Bl, elig, grp, seed, robust=True):
    """Split-half check of street bands (the statistician's design, CREW.md #1).

    Fit streets on a random half A of pairs; on the held-out half B compute each street's unshrunk
    deviation (weighted least squares, sandwich variance). For a street, d = cB - cA should satisfy
    |d| < Z80 * sqrt(k^2 vA + vB) for 80% of streets when the band scale k is right.
    Returns {group: (d, vA, vB, nB)} for streets eligible for the leaderboard with >= 10 half-A pairs,
    >= 8 half-B pairs and a finite half-B variance.
    """
    rng = np.random.default_rng(seed)
    half = rng.random(len(r)) < 0.5
    fA = fit_streets(sid[half], n, X[half], w[half], r[half], sgroup, n_groups,
                     q=None if q is None else q[half], robust=robust)
    cA = fA["gamma"] @ Bl
    vA = np.einsum("k,nkl,l->n", Bl, fA["Sigma"], Bl)
    sel = ~half
    s, Xs, ws, rs = sid[sel], X[sel], w[sel], r[sel]
    K = X.shape[1]
    M, v = _moments(s, n, Xs, ws, rs)
    Mi = np.linalg.inv(M + 1e-6 * np.eye(K))
    g = np.einsum("nij,nj->ni", Mi, v)
    e = rs - np.einsum("nk,nk->n", Xs, g[s])
    Mm = np.zeros((n, K, K))
    for i in range(K):
        for j in range(K):
            Mm[:, i, j] = np.bincount(s, (ws * e) ** 2 * Xs[:, i] * Xs[:, j], n)
    nB = np.bincount(s, minlength=n)
    V = np.einsum("nij,njk,nlk->nil", Mi, Mm, Mi) * (nB / np.maximum(nB - K, 1))[:, None, None]
    cB = g @ Bl
    vB = np.einsum("k,nkl,l->n", Bl, V, Bl)
    vBm = np.einsum("k,nkl,l->n", Bl, Mi, Bl)
    ok = elig & (fA["npairs"] >= 10) & (nB >= 8) & (vBm < 0.5) & np.isfinite(vB) & (vB > 0) & (vA > 0)
    out = {gi: (cB[ok & (grp == gi)] - cA[ok & (grp == gi)], vA[ok & (grp == gi)], vB[ok & (grp == gi)],
                nB[ok & (grp == gi)], np.nonzero(ok & (grp == gi))[0]) for gi in (0, 1)}
    out["history"] = fA["history"]  # street_model.json
    out["half"] = half
    return out


def coverage(d, vA, vB, k=1.0):
    return float(np.mean(np.abs(d) < Z80 * np.sqrt(k * k * vA + vB)))


def calibrate(d, vA, vB, target=0.80):
    """Band scale k (multiplies the street-deviation sd) giving `target` split-half coverage."""
    lo, hi = 0.5, 6.0
    for _ in range(50):
        mid = (lo + hi) / 2
        if coverage(d, vA, vB, mid) < target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2
