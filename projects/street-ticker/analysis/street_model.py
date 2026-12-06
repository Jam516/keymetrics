"""street-ticker: data/public/street_model.json and street_model_districts.json, so a stranger can refit streets.

Imported by build.py, which passes the in-memory fit (`ctx`). Every setting is read from the code that
used it (the constants and the national quantities each fit estimated), never retyped. The street model's
national quantities (prior variances per region x group x period, the price-level multipliers by
first-price bin, the band scale) are written per iteration, so a reviewer can refit the streets of one
postcode district from that district's own pairs: nothing else in the street fit crosses a district
boundary. A seeded sample of districts carries every input the street fit takes from the district chain
(district log index, its Case-Shiller stage-2 noise parameters and its last-period variance) and the
expected outputs, and street_model_districts.json carries per-district counts whose sums are the
national figures on the page.

build.py pickles `ctx` to data/raw/work/street_model_ctx.pkl, so `uv run analysis/street_model.py`
rewrites both files without refitting.
"""

from __future__ import annotations

import ast
import json
import pickle
import re
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common import FIRST_YEAR, KNOTS, PUBLIC, WORK  # noqa: E402
from model import DROP_Q, NU0, QEDGES, VAR_FLOOR, Z80  # noqa: E402

SAMPLE_SEED = 20  # numpy default_rng seed for the sample of districts
SAMPLE_N = 5
CTX = WORK / "street_model_ctx.pkl"
PPD_URL = "https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads"


def _f(x, nd=6):
    return None if x is None or not np.isfinite(x) else round(float(x), nd)


def _full(a):
    """Full-precision floats (the national quantities a refit needs exactly)."""
    return np.asarray(a, dtype=float).tolist()


def _hist(history, rg_codes, groups):
    out = []
    for it, h in enumerate(history):
        tau2 = np.asarray(h["tau2"])
        out.append({
            "iteration": it,
            "prior_variance": {f"{rg}|{groups[g]}": _full(tau2[ri * 2 + g])
                               for ri, rg in enumerate(rg_codes) for g in (0, 1)},
            "q_bin_ratio": None if h["qmult"] is None else _full(h["qmult"]),
        })
    return out


def pairs_rules() -> str:
    src = (HERE / "02_pairs.py").read_text(encoding="utf-8")
    return ast.get_docstring(ast.parse(src)) or ""


def build_docs(ctx: dict) -> tuple[dict, dict]:
    G = ctx["groups"]
    rg_codes = ctx["rg_codes"]
    dcode = ctx["district_code"]
    st = ctx["st"]
    n_s = len(st["du"])
    s_di = st["du"] // 2
    s_g = st["grp"]
    elig = st["eligible"]
    above = elig & (st["xd_lo"] > 0)
    below = elig & (st["xd_hi"] < 0)

    # ---- neighbours, as build.py: eligible streets with coordinates, same group, centres within NEIGHBOUR_KM
    from scipy.spatial import cKDTree

    nb_within = np.zeros((len(dcode), 2), np.int64)
    nb_sep = np.zeros((len(dcode), 2), np.int64)
    nb_cross = {}
    nb_pairs_list: dict = {}
    nb_cross_list: dict = {}
    for gi in (0, 1):
        ids = np.nonzero(elig & (s_g == gi) & np.isfinite(st["lat"]))[0]
        la_, lo_ = st["lat"][ids], st["lon"][ids]
        xy = np.c_[lo_ * 111.32 * np.cos(np.radians(la_)), la_ * 110.57]
        pr = cKDTree(xy).query_pairs(ctx["neighbour_km"], output_type="ndarray")
        i, j = ids[pr[:, 0]], ids[pr[:, 1]]
        sep = (st["cs_lo"][i] > st["cs_hi"][j]) | (st["cs_lo"][j] > st["cs_hi"][i])
        assert len(pr) == ctx["neigh_check"][G[gi]]["pairs_within_400m"]
        assert int(sep.sum()) == ctx["neigh_check"][G[gi]]["separated_pairs"]
        same = s_di[i] == s_di[j]
        np.add.at(nb_within[:, gi], s_di[i][same], 1)
        np.add.at(nb_sep[:, gi], s_di[i][same & sep], 1)
        nb_cross[G[gi]] = {"pairs_within_400m": int((~same).sum()), "separated": int((sep & ~same).sum())}
        nb_pairs_list[gi] = (i[same & sep], j[same & sep])
        nb_cross_list[gi] = (i[~same], j[~same], sep[~same])

    # ---- calibration (check seed): streets entering the coverage, per district
    cal = ctx["cal"]
    k = ctx["band_scale"]
    cal_n = np.zeros((len(dcode), 2), np.int64)
    cal_cov = np.zeros((len(dcode), 2), np.int64)
    cal_rows: dict = {}
    for gi in (0, 1):
        d, vA, vB, nB, sid = cal["chk"][gi]
        m = nB >= ctx["cal_min_nb"]
        cov = np.abs(d) < Z80 * np.sqrt(k[gi] ** 2 * vA + vB)
        np.add.at(cal_n[:, gi], s_di[sid[m]], 1)
        np.add.at(cal_cov[:, gi], s_di[sid[m]], cov[m].astype(np.int64))
        cal_rows[gi] = (sid, d, vA, vB, nB, m, cov)
    cal_nat = {G[gi]: {"streets": int(cal_n[:, gi].sum()), "covered": int(cal_cov[:, gi].sum()),
                       "coverage": _f(cal_cov[:, gi].sum() / max(cal_n[:, gi].sum(), 1), 4)} for gi in (0, 1)}

    # ---- street pairs of each district in the national sequence (the split-half draws index into it)
    pdist = cal["pair_district"]
    starts = np.r_[0, np.nonzero(np.diff(pdist))[0] + 1]
    assert len(np.unique(pdist[starts])) == len(starts), "a district's street pairs are not contiguous"
    span = {int(pdist[a]): (int(a), int(b - a)) for a, b in zip(starts, np.r_[starts[1:], len(pdist)])}

    # ---- per-district counts (all districts with a street line)
    fields = ["eligible_houses", "above_houses", "below_houses", "eligible_flats", "above_flats", "below_flats",
              "neighbour_pairs_houses", "neighbour_separated_houses", "neighbour_pairs_flats",
              "neighbour_separated_flats", "calibration_streets_houses", "calibration_covered_houses",
              "calibration_streets_flats", "calibration_covered_flats"]
    cnt = {}
    for nm, mask in (("eligible", elig), ("above", above), ("below", below)):
        cnt[nm] = np.zeros((len(dcode), 2), np.int64)
        np.add.at(cnt[nm], (s_di[mask], s_g[mask]), 1)
    rows = {}
    for di in np.unique(s_di):
        r = []
        for gi in (0, 1):
            r += [cnt["eligible"][di, gi], cnt["above"][di, gi], cnt["below"][di, gi]]
        r += [nb_within[di, 0], nb_sep[di, 0], nb_within[di, 1], nb_sep[di, 1],
              cal_n[di, 0], cal_cov[di, 0], cal_n[di, 1], cal_cov[di, 1]]
        rows[dcode[di]] = [int(x) for x in r]
    totals = {f: int(sum(r[i] for r in rows.values())) for i, f in enumerate(fields)}

    # ---- the seeded sample of districts
    cand = sorted(dcode[di] for di in np.unique(s_di[elig]))
    rng = np.random.default_rng(SAMPLE_SEED)
    pick = sorted(rng.choice(np.array(cand, dtype=object), SAMPLE_N, replace=False).tolist())
    di_of = {c: i for i, c in enumerate(dcode)}
    dist, tr, ho = ctx["dist"], ctx["hold"]["tr_dist"], ctx["hold"]
    samples = []
    s_fields = ["key", "street", "type", "pairs", "phi", "status", "annualised", "lo", "hi", "district_annualised",
                "excess", "excess_lo", "excess_hi", "verdict"]
    for code in pick:
        di = di_of[code]
        ri = ctx["dist_rgn_i"][di]
        ss = np.nonzero(s_di == di)[0]
        ss = ss[np.lexsort((s_g[ss], np.array([st["key"][s] for s in ss], dtype=object)))]
        srows = []
        for s in ss:
            status = "measured since 1995" if elig[s] else ("rebuilt" if st["rebuilt"][s] else
                                                            ("short" if not st["eligible_before"][s] else "?"))
            verdict = None
            if elig[s]:
                verdict = "beats district" if above[s] else ("trails district" if below[s] else "in line")
            srows.append([st["key"][s], st["name"][s], G[s_g[s]], int(st["pairs"][s]), _f(st["phi"][s], 4), status,
                          _f(st["cs_ann"][s]), _f(st["cs_lo"][s]), _f(st["cs_hi"][s]), _f(st["pg_d"][s]),
                          _f(st["pg_ann"][s] - st["pg_d"][s]), _f(st["xd_lo"][s]), _f(st["xd_hi"][s]), verdict])
        inputs, tr_inputs, nb, calo, hold = {}, {}, {}, {}, {}
        for gi in (0, 1):
            u = di * 2 + gi
            inputs[G[gi]] = {"pairs": int(dist["n"][u]), "log_index": _full(dist["logidx"][u]),
                             "var_last_period": float(dist["var"][u, -1]),
                             "cs_a": float(dist["a"][u]), "cs_b": float(dist["b"][u])}
            tr_inputs[G[gi]] = {"pairs": int(tr["n"][u]), "log_index": _full(tr["logidx"][u]),
                                "cs_a": float(tr["a"][u]), "cs_b": float(tr["b"][u])}
            pi, pj = nb_pairs_list[gi]
            keep = s_di[pi] == di
            ci, cj, csep = nb_cross_list[gi]
            touch = (s_di[ci] == di) | (s_di[cj] == di)
            own = np.where(s_di[ci[touch]] == di, ci[touch], cj[touch])
            other = np.where(s_di[ci[touch]] == di, cj[touch], ci[touch])
            nb[G[gi]] = {"pairs_within_400m": int(nb_within[di, gi]), "separated": int(nb_sep[di, gi]),
                         "separated_pairs": sorted([sorted([st["key"][a], st["key"][b]])
                                                    for a, b in zip(pi[keep], pj[keep])]),
                         "across_districts": {
                             "pairs_within_400m": int(touch.sum()), "separated": int(csep[touch].sum()),
                             "separated_pairs_fields": ["street here", "street there", "its district",
                                                        "its annualised", "its lo", "its hi"],
                             "separated_pairs": sorted([[st["key"][a], st["key"][b], dcode[s_di[b]],
                                                         _f(st["cs_ann"][b]), _f(st["cs_lo"][b]), _f(st["cs_hi"][b])]
                                                        for a, b, x in zip(own, other, csep[touch]) if x])}}
            sid, d, vA, vB, nB, m, cov = cal_rows[gi]
            sel = s_di[sid] == di
            calo[G[gi]] = {"streets": int((sel & m).sum()), "covered": int((sel & m & cov).sum()),
                           "rows": [[st["key"][s_], _f(d_, 8), _f(a_, 10), _f(b_, 10), int(n_), bool(c_)]
                                    for s_, d_, a_, b_, n_, mm, c_ in zip(sid[sel], d[sel], vA[sel], vB[sel], nB[sel],
                                                                          m[sel], cov[sel]) if mm]}
            tm = (ho["du"] // 2 == di) & (ho["g"] == gi) & ho["ms"]
            err = lambda p: _f(np.median(np.abs(ho["y"][tm] - p[tm])) * 100, 4) if tm.any() else None  # noqa: E731
            hold[G[gi]] = {"test_pairs_on_streets": int(tm.sum()), "mdae_street": err(ho["p_s"]),
                           "mdae_district": err(ho["p_d"]), "mdae_ew": err(ho["p_ew"])}
        first, count = span.get(di, (None, 0))
        samples.append({
            "district": code, "region": rg_codes[ri],
            "street_pairs_in_national_sequence": {"first": first, "count": count},
            "district_chain_inputs": inputs, "holdout_district_chain_inputs": tr_inputs,
            "streets": {"fields": s_fields, "rows": srows},
            "counts": dict(zip(fields, rows[code])),
            "neighbours": nb, "calibration_check_seed": calo, "holdout": hold,
        })

    model = {
        "about": "Every setting the Day 2 street model uses, written by build.py from the code that used it "
                 "(analysis/model.py, analysis/street_model.py, build.py), plus the national quantities each fit "
                 "estimated. With the Price Paid file and ONSPD, a reviewer can refit the streets of any postcode "
                 "district: the street fit uses only the district's own pairs, the district chain inputs below "
                 "(for the sampled districts) and these national quantities. The sample of districts and "
                 "street_model_districts.json (per-district counts that sum to the national figures) are the check.",
        "source": PPD_URL,
        "pairs": {
            "rules": pairs_rules(),
            "cutoff_month": ctx["cutoff"],
            "then_dropped": "pairs whose first sale was a new build; pairs with >= "
                            f"{ctx['redev_min']} category A new-build sales in their own postcode strictly between "
                            "the two sales (redevelopment); pairs whose postcode has no ONSPD local authority take the "
                            "district's majority LA",
            "order": ctx["pair_order_sql"],
            "order_note": "pairs are numbered in this order; a district's pairs are contiguous in it (postcodes sort "
                          "by district first), so the seeded draws below can be rebuilt for one district",
        },
        "periods": {"first_year": FIRST_YEAR, "periods": ctx["periods"], "period_centres": _full(ctx["tc"]),
                    "period_of_sale": "calendar year of the sale (index = year - first_year)",
                    "decimal_date": "year + (day of year - 0.5) / 365.25"},
        "streets": {
            "street": "street name within a postcode district; its postcodes (ONSPD lat/long) chain together "
                      f"when within {ctx['cluster_km']} km (single linkage, x = lon * 111.32 * cos(lat), "
                      "y = lat * 110.57, km); a series per street x group (houses D/S/T, flats F)",
            "cluster_km": ctx["cluster_km"],
            "min_pairs": ctx["min_pairs_street"],
            "low_price_rule": {"drop_q": DROP_Q, "q": "first price / exp(median log first price of all the "
                               "district's pairs of that group with the same first-sale year), over every pair "
                               "the chain uses; pairs with q < drop_q are left out of street fits and counts"},
            "measured_since_1995": {"first_sale_before": 2002, "resale_from": 2016,
                                    "rebuilt_rule": {"stock_early": ctx["stock_early"],
                                                     "stock_late": ctx["stock_late"],
                                                     "rule": "rebuilt when no pair with a resale at or after "
                                                             "stock_late is in a postcode that also has a pair with a "
                                                             "first sale before stock_early (decimal dates)"}},
        },
        "fit": {
            "residual": "r = log(p2/p1) - (district log index[year of resale] - district log index[year of first "
                        "sale]), with the district index from the chain (district_chain_inputs)",
            "design": "X = years of [t1, t2] (decimal dates) inside each knot period; knots below, last period "
                      "open to first_year + number of periods",
            "knots": list(KNOTS),
            "case_shiller_weight": f"w = 1 / max(cs_a + cs_b * (t2 - t1), {VAR_FLOOR}) with the district's "
                                   "stage-2 parameters (district_chain_inputs)",
            "z80": Z80,
            "prior": "per street, gamma ~ N(0, diag(prior_variance[region|group])); posterior Sigma = (X'WX + "
                     "diag(1/prior_variance))^-1, gamma = Sigma X'W r; prior_variance re-estimated nationally each "
                     "iteration by Paule-Mandel on streets with >= 10 pairs whose unpenalised variance (with a "
                     "1e-6 ridge) is < 1 for that period, needing >= 20 such streets, else the group median",
            "noise": {"iterations": ctx["iters"], "nu0": NU0, "q_edges": _full(QEDGES[:-1]) + ["inf"],
                      "each_iteration": "e = r - X gamma (previous iteration); q bin b = last edge <= q; "
                                        "multiplier m = max(q_bin_ratio[b], 1) with q_bin_ratio = mean(e^2 w) by bin "
                                        "over every street pair nationally / its median over non-empty bins "
                                        "(given below); w2 = w / m; phi = max((nu0 + sum w2 e^2) / (nu0 + max(n - 2, "
                                        "0)), 1) per street; weights w2 / phi; refit with that iteration's "
                                        "prior_variance"},
            "full_sample": _hist(ctx["full_hist"], rg_codes, G),
            "band_scale": {G[gi]: float(k[gi]) for gi in (0, 1)},
            "band_scale_note": "the posterior Sigma is multiplied by band_scale^2 after the fit (split-half "
                               "calibration below)",
        },
        "outputs": {
            "span": "1995 to the last period, period centres; Y = period_centres[-1] - period_centres[0]",
            "annualised": "exp(S/Y) - 1 with S = district log change + gamma . (B_last - B_first), B = X for "
                          "[first_year + 0.5, period centre]",
            "street_interval": "exp((S +/- z80 sqrt(var_district_last + B_last' Sigma B_last)) / Y) - 1 "
                               "(var_district_last from district_chain_inputs); neighbours compare these",
            "excess": "annualised - district annualised; 80% interval exp((S +/- z80 sqrt(Bd' Sigma Bd)) / Y) - 1 "
                      "- district annualised, Bd = B_last - B_first; beats / trails the district when the interval "
                      "is wholly above / below zero, else in line",
            "neighbours": f"pairs of measured-since-1995 streets of one group whose centres (mean ONSPD lat/long of "
                          f"their postcodes) are within {ctx['neighbour_km']} km; separated when the street "
                          "intervals do not overlap",
        },
        "calibration": {
            "seeds": list(ctx["cal_seeds"]), "calibrate_on": ctx["cal_seeds"][0], "check_on": ctx["cal_seeds"][1],
            "split": "u = numpy.random.default_rng(seed).random(N) over the N street pairs in pair order (only "
                     "pairs of streets with a series, after the low-price rule); half A = u < 0.5",
            "street_pairs_N": int(len(pdist)),
            "half_a_fit": "the robust fit above on half A (q from the full sample); cA = gamma . B_last, "
                          "vA = B_last' Sigma B_last",
            "half_b": "unpenalised weighted least squares on half B (1e-6 ridge): g = M^-1 X'W r, sandwich "
                      "V = M^-1 (sum (w e)^2 x x') M^-1 * nB / max(nB - 4, 1); cB = g . B_last, vB = B_last' V B_last",
            "streets": "series eligible before the rebuilt rule with >= 10 pairs in half A, >= 8 in half B, "
                       "B_last' M^-1 B_last < 0.5, finite positive vA and vB; coverage counts those with >= "
                       f"{ctx['cal_min_nb']} pairs in half B",
            "covered": "|cB - cA| < z80 sqrt(band_scale^2 vA + vB)",
            "band_scale_rule": "bisection on [0.5, 6] (50 steps) for 80% coverage on the calibrate_on seed",
            "check_seed_half_a_fit": _hist(cal["history"], rg_codes, G),
            "national": cal_nat,
        },
        "holdout": {
            "rule": "refit the chain and the streets on the pairs resold before 2025 (decimal t2 < 2025): periods "
                    "1995-2024, period centres year + 0.5, the last knot period ending at 2025; q, the low-price rule, "
                    "the 10-pair minimum and the street clusters as above, on those pairs; the national quantities "
                    "are train_fit and the district inputs holdout_district_chain_inputs. Test pairs: resold in "
                    "2025 or later and first sold before 2025, on a street (cluster x group) with a training series, "
                    "whatever their first price. Street log index at period p: S(p) = training district log "
                    "index[p] + gamma . X([1995.5, p + 1995.5]). Prediction of log(p2/p1) = index(2024) - "
                    "index(year of first sale) + (ew_full_sample_log_index[resale year] - "
                    "ew_full_sample_log_index[2024]), the last term the same for every index; error = median "
                    "|log(p2/p1) - prediction| x 100, for the street index, the training district index and "
                    "ew_train_log_index",
            "train_fit": _hist(ho["tr_hist"], rg_codes, G),
            "ew_full_sample_log_index": {G[gi]: _full(ctx["nat_logidx"][gi]) for gi in (0, 1)},
            "ew_train_log_index": {G[gi]: _full(ho["tr_nat"][gi]) for gi in (0, 1)},
            "national": ctx["hold_summary"],
        },
        "bootstrap": {"reps": ctx["boot_reps"], "seed": ctx["boot_seed"],
                      "rule": "district boards only: numpy.random.default_rng(seed).integers(0, n, n) per rep over "
                              "the n chain pairs in pair order; refit E&W -> LA -> district"},
        "sample": {
            "seed": SAMPLE_SEED, "n": SAMPLE_N,
            "rule": "numpy.random.default_rng(seed).choice(candidates, n, replace=False) over the sorted codes of "
                    "postcode districts with at least one measured-since-1995 street",
            "candidates": len(cand),
            "districts": samples,
        },
        "national": {
            "breakaway": {G[gi]: {"eligible": totals[f"eligible_{G[gi]}"], "above": totals[f"above_{G[gi]}"],
                                  "below": totals[f"below_{G[gi]}"]} for gi in (0, 1)},
            "neighbours": {G[gi]: {"within_district": {"pairs": totals[f"neighbour_pairs_{G[gi]}"],
                                                       "separated": totals[f"neighbour_separated_{G[gi]}"]},
                                   "across_districts": nb_cross[G[gi]]} for gi in (0, 1)},
        },
    }
    districts = {"about": "per postcode district: counts whose sums are the national street-model figures "
                          "(street_model.json national); neighbour pairs here are pairs within the district, "
                          "pairs across districts are counted in street_model.json",
                 "fields": fields, "totals": totals, "districts": rows}
    assert n_s == len(st["key"])
    return model, districts


def write(ctx: dict) -> dict:
    model, districts = build_docs(ctx)
    out = {}
    for name, doc in (("street_model.json", model), ("street_model_districts.json", districts)):
        s = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
        (PUBLIC / name).write_text(s, encoding="utf-8")
        out[name] = len(s.encode("utf-8"))
    return out


def save_ctx(ctx: dict) -> None:
    with open(CTX, "wb") as f:
        pickle.dump(ctx, f, protocol=pickle.HIGHEST_PROTOCOL)


def order_sql(src: str) -> str:
    m = re.search(r"row_number\(\) OVER \((ORDER BY [^)]*)\)", src, re.S)
    return re.sub(r"\s+", " ", m.group(1)) if m else ""


if __name__ == "__main__":
    with open(CTX, "rb") as f:
        print(write(pickle.load(f)))
