"""Day 2 estimators: Case-Shiller weighted repeat sales (BMN first stage) with a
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
