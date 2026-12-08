"""street-ticker: write project.json title, hook, card, methods and claims from data/public/ (after build.py),
so every number the page, card and thread state is a claim with the value build.py wrote.

Run from the repo root: python projects/street-ticker/analysis/write_claims.py
(standard library only). Claim texts are written here by hand; their numbers are filled in from the files.
"""

import json
from decimal import ROUND_HALF_EVEN, Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
PUB = HERE / "data" / "public"
S = json.loads((PUB / "summary.json").read_text(encoding="utf-8"))
L = json.loads((PUB / "leaderboard.json").read_text(encoding="utf-8"))
NAT = json.loads((PUB / "national.json").read_text(encoding="utf-8"))
CPI = json.loads((PUB / "cpi.json").read_text(encoding="utf-8"))
P = json.loads((HERE / "project.json").read_text(encoding="utf-8"))
SM = json.loads((PUB / "street_model.json").read_text(encoding="utf-8"))
SD = json.loads((PUB / "street_model_districts.json").read_text(encoding="utf-8"))

D = L["districts"]
H, F = S["district_board"]["headline"]["houses"], S["district_board"]["headline"]["flats"]
hb, hw = D["national"]["houses"]["best"][0], D["national"]["houses"]["worst"][0]
fb, fw = D["national"]["flats"]["best"][0], D["national"]["flats"]["worst"][0]
B = S["breakaway"]
ROB = S["district_board"]["robustness"]
SPOT = S["district_board"]["hpi_spot_checks"]
MP = S["district_board"]["min_pairs"]
REPS = S["district_board"]["bootstrap_reps"]
CAL = S["street_model"]["band_calibration"]
REC = S["checks"]["hpi_reconciliation"]
HOLD = S["checks"]["holdout"]
NB = S["checks"]["newbuild_first_sales"]
SEP = S["neighbour_separation"]


def n(x):
    return f"{x:,}"


def p1(x):
    return f"{x * 100:.1f}%"


def pc1(x):
    """x * 100 to one decimal, rounded as the page rounds (toLocaleString: the decimal value, half-even)."""
    return str((Decimal(repr(x)) * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_EVEN))


def rough_pounds(v):
    """As story.tsx roughPounds: a model estimate, two significant figures over £1 million."""
    return f"£{v / 1e6:.1f} million" if v >= 1e6 else f"£{n(v)}"


def times(total):
    return f"{1 + total:.1f}"


def jf(e):
    return [x["district"] for x in e]


joint_best_h = [e["district"] for e in D["national"]["houses"]["best"] if e["joint_rank"] == 1]
joint_worst_h = [e["district"] for e in D["national"]["houses"]["worst"] if e["joint_rank"] == 1]
joint_best_f = [e["district"] for e in D["national"]["flats"]["best"] if e["joint_rank"] == 1]
joint_worst_f = [e["district"] for e in D["national"]["flats"]["worst"] if e["joint_rank"] == 1]
moves_h = B["houses"]["eligible"] - B["houses"]["above"] - B["houses"]["below"]
moves_f = B["flats"]["eligible"] - B["flats"]["above"] - B["flats"]["below"]
cpi_ratio = CPI["annual"][-1] / CPI["annual"][0]
ser = D["series"]["houses"]
def yearly(pct):
    return ((1 + pct / 100) ** (1 / 30) - 1) * 100


# as story.tsx spotMedian: each gap annualised from the unrounded growth
spot_gap = sorted(abs(yearly(x["ours_growth_1995_2025_pct"]) - yearly(x["hpi_growth_1995_2025_pct"])) for x in SPOT)
spot_med = spot_gap[len(spot_gap) // 2] if len(spot_gap) % 2 else sum(spot_gap[len(spot_gap) // 2 - 1:len(spot_gap) // 2 + 1]) / 2

DIST_METHOD = (
    "District index: Case-Shiller three-stage weighted repeat sales on annual periods (1995 = 100), the postcode "
    "district (outward code) fitted as a deviation from its main local authority's index, itself a deviation from "
    "England and Wales, with the year-to-year deviations shrunk toward zero by an empirical-Bayes penalty "
    "(Paule-Mandel between-unit variance). Pairs as in pairs-total, houses (D/S/T) and flats (F) separately. "
    "Annualised change = (index Jan-Apr 2026 / index 1995) ^ (1 / 30.6667) - 1 (period midpoints: mid-1995 to the "
    "midpoint of January-April 2026). Ranked: districts with >= 300 pairs of that type, >= 30 with a first sale "
    "before 2002 and >= 30 with a resale in 2016 or later. 80% interval = 10th to 90th percentile of the annualised "
    f"change over {REPS} pairs-bootstrap refits (all pairs resampled with replacement, seed 2026, the whole E&W -> "
    "LA -> district chain refitted each time, penalties re-estimated). Joint first = districts whose 80% upper bound "
    "is at or above the highest 80% lower bound among ranked districts; joint last likewise with the lowest upper bound."
)

claims = [
    dict(id="pairs-total",
         text=f"{n(S['pairs_used'])} (11.1 million) repeat-sale pairs after filters (category A, flats and houses, 1995 to April 2026).",
         value=S["pairs_used"], unit="pairs",
         derivation=next(c for c in P["claims"] if c["id"] == "pairs-total")["derivation"], sourceIndex=0),
    dict(id="districts-ranked",
         text=f"{n(H['eligible'])} postcode districts are ranked for houses and {n(F['eligible'])} for flats: each needs at least {MP['pairs']} repeat sales of that kind of home, {MP['early']} of them first sold before 2002 and {MP['late']} resold in 2016 or later; 80% ranges from {REPS} bootstrap refits.",
         value=H["eligible"], unit="districts", derivation=DIST_METHOD, sourceIndex=0),
    dict(id="best-house-district",
         text=f"Houses in {hb['district']} ({hb['la']}) rose {p1(hb['annualised'])} a year from 1995 to January-April 2026 (80% range {pc1(hb['lo'])}% to {pc1(hb['hi'])}%), {times(hb['total_return'])} times their 1995 price, on {n(hb['pairs'])} repeat sales: first of {n(H['eligible'])}, joint first with {', '.join(x for x in joint_best_h if x != hb['district'])}.",
         value=round(1 + hb["total_return"], 1), unit="times 1995 price", derivation=DIST_METHOD, sourceIndex=0),
    dict(id="worst-house-district",
         text=f"Houses in {hw['district']} ({hw['la']}) rose {p1(hw['annualised'])} a year (80% range {pc1(hw['lo'])}% to {pc1(hw['hi'])}%), {times(hw['total_return'])} times their 1995 price, on {n(hw['pairs'])} repeat sales: last, joint last with {', '.join(x for x in joint_worst_h if x != hw['district'])}.",
         value=round(1 + hw["total_return"], 1), unit="times 1995 price", derivation=DIST_METHOD, sourceIndex=0),
    dict(id="house-district-gap",
         text=f"The gap between the best and worst house districts is {H['annualised_gap_pp']:.1f} points a year; {H['joint_first']} districts share first place and {H['joint_last']} share last.",
         value=round(H["annualised_gap_pp"], 1), unit="pp a year",
         derivation="best-house-district annualised minus worst-house-district annualised, unrounded; joint counts as in districts-ranked.", sourceIndex=0),
    dict(id="flat-districts",
         text=f"Flats in {fb['district']} ({fb['la']}) rose {p1(fb['annualised'])} a year, {times(fb['total_return'])} times their 1995 price; in {fw['district']} ({fw['la']}) {p1(fw['annualised'])}, {times(fw['total_return'])} times. {F['joint_first']} flat districts share first place ({', '.join(joint_best_f)}) and {F['joint_last']} share last ({', '.join(joint_worst_f)}).",
         value=round(1 + fb["total_return"], 1), unit="times 1995 price", derivation=DIST_METHOD.replace("houses (D/S/T) and flats (F) separately", "flats (F)"), sourceIndex=0),
    dict(id="typical-house",
         text=f"A typical {hb['district']} house sold for £{n(H['best_typical_1995'])} in 1995 and, on its district's index, would now be worth about {rough_pounds(H['best_typical_now'])}; a typical {hw['district']} house went from £{n(H['worst_typical_1995'])} to about {rough_pounds(H['worst_typical_now'])}.",
         value=H["best_typical_now"], unit="£",
         derivation=f"Typical 1995 house = median price of category A sales of existing (old/new = N) houses (D/S/T) in the postcode district in calendar 1995 ({hb['district']}: {n(hb['typical_1995_sales'])} sales; {hw['district']}: {n(hw['typical_1995_sales'])}). Now = that median x the district index ratio (Jan-Apr 2026 / 1995, best-house-district and worst-house-district: {1 + hb['total_return']:.4f} and {1 + hw['total_return']:.4f}), rounded to two significant figures on the page (£{n(H['best_typical_now'])} shown as {rough_pounds(H['best_typical_now'])}; {rough_pounds(H['worst_typical_now'])}). An estimate of what the median 1995 house would fetch if it tracked its district's index.",
         sourceIndex=0),
    dict(id="district-boards",
         text="The national boards (best and worst 10 house and flat districts) show each district's annualised change 1995 to January-April 2026 with its 80% range, its multiple of the 1995 price and its repeat-sale count; the regional boards (best and worst 3 per region) show the same columns; # is the plain rank from the top (best) or bottom (worst), and \"joint first\" or \"joint last\" beside a district marks a tie with the end place.",
         value=10, unit="districts per national list",
         derivation=DIST_METHOD + " Regional boards rank within the ONS region (rgn26cd) of the district's majority local authority, with joint first/last within the region. Multiple = index Jan-Apr 2026 / 100. Region counts (houses / flats): " + "; ".join(f"{r} {n(v['houses']['eligible'])} / {n(v['flats']['eligible']) if 'flats' in v else 0}" for r, v in D["regions"].items()) + ".",
         sourceIndex=0),
    dict(id="chart-indices",
         text=f"Chart: house price index (1995 = 100) reaching {ser['best']['index'][-1]:,.0f} in {ser['best']['district']}, {ser['worst']['index'][-1]:,.0f} in {ser['worst']['district']} and {NAT['houses']['index'][-1]:,.0f} for England and Wales by January-April 2026; CPI {100 * cpi_ratio:,.0f}.",
         value=round(ser["best"]["index"][-1]), unit="index",
         derivation="District indices as in districts-ranked (bands: 10th-90th bootstrap percentile per year); England and Wales houses as in ew-houses-flats; CPI = calendar-year mean D7BT / 1995 mean x 100 (2026 = January-April mean).", sourceIndex=0),
    dict(id="ew-return",
         text=f"England and Wales home prices rose {S['ew_all_growth_pct']}% from 1995 to January-April 2026 (repeat-sales index, nominal).",
         value=S["ew_all_growth_pct"], unit="%",
         derivation=next(c for c in P["claims"] if c["id"] == "ew-return")["derivation"], sourceIndex=0),
    dict(id="ew-houses-flats",
         text=f"Houses in England and Wales rose {S['ew_houses_growth_pct']}% ({1 + S['ew_houses_growth_pct'] / 100:.1f} times) and flats {S['ew_flats_growth_pct']}% from 1995 to January-April 2026.",
         value=S["ew_houses_growth_pct"], unit="%",
         derivation="As ew-return, the houses and flats rows of the same Case-Shiller fit (index 2026 / 100 - 1).", sourceIndex=0),
    dict(id="cpi-change",
         text=f"Consumer prices rose {S['cpi_growth_pct']}% ({cpi_ratio:.1f} times) over the same period.",
         value=S["cpi_growth_pct"], unit="%",
         derivation="ONS D7BT monthly CPI index: (mean of January-April 2026 / mean of the 12 months of 1995 - 1) x 100.", sourceIndex=1),
    dict(id="ew-annualised",
         text=f"That is {S['ew_annualised_pct']['all']:.1f}% a year for all homes ({S['ew_annualised_pct']['houses']:.1f}% houses, {S['ew_annualised_pct']['flats']:.1f}% flats).",
         value=S["ew_annualised_pct"]["all"], unit="% a year",
         derivation=next(c for c in P["claims"] if c["id"] == "ew-annualised")["derivation"], sourceIndex=0),
    dict(id="streets-indexed",
         text=f"{n(S['street_series_total'])} street price lines ({n(S['street_series']['houses'])} for houses, {n(S['street_series']['flats'])} for flats) on {n(S['streets_with_a_series'])} streets with at least 10 repeat sales.",
         value=S["street_series_total"], unit="street series",
         derivation=next(c for c in P["claims"] if c["id"] == "streets-indexed")["derivation"], sourceIndex=0),
    dict(id="street-low-price-pairs",
         text=f"{n(sum(S['street_model']['low_price_pairs_dropped'].values()))} pairs whose first price was under 0.3 times the local median are left out of the street lines.",
         value=sum(S["street_model"]["low_price_pairs_dropped"].values()), unit="pairs",
         derivation=next(c for c in P["claims"] if c["id"] == "street-low-price-pairs")["derivation"], sourceIndex=0),
    dict(id="moves-with-district",
         text=f"{n(moves_h)} of {n(B['houses']['eligible'])} house streets measured since 1995 ({B['houses']['moves_with_district_share'] * 100:.2f}%) cannot be told apart from their own postcode district: the 80% range of their gap a year with the district includes zero. Flats: {n(moves_f)} of {n(B['flats']['eligible'])} ({B['flats']['moves_with_district_share'] * 100:.1f}%).",
         value=round(B["houses"]["moves_with_district_share"] * 100, 2), unit="%",
         derivation="Street line = district index plus the street's own piecewise-linear trend (1995-2001, 2002-07, 2008-15, 2016-26), ridge-shrunk toward the district (empirical Bayes), pair noise = district Case-Shiller variance x a price-level factor x a per-street overdispersion factor; pairs with first price < 0.3 x district-group-year median left out. Streets measured since 1995 = >= 10 such pairs, one with a first sale before 2002, one with a resale in 2016 or later, and not rebuilt (no 2016+ resale in a postcode with a pre-2008 first sale). Excess = street annualised change 1995 to Jan-Apr 2026 minus the district's; its 80% interval uses the street deviation's posterior variance with the split-half band scale (band-calibration).",
         sourceIndex=0),
    dict(id="breakaway-counts",
         text=f"Only {B['houses']['above']} house streets clearly beat their district and {B['houses']['below']} clearly trail it; for flats {n(B['flats']['above'])} and {n(B['flats']['below'])}.",
         value=B["houses"]["above"] + B["houses"]["below"], unit="house streets",
         derivation="As moves-with-district: streets whose 80% interval of excess over their district lies wholly above zero (beat) or below (trail).", sourceIndex=0),
    dict(id="breakaway-tables",
         text="The breakaway tables list the streets with the largest gap a year above and below their own district (up to 10 each, houses and flats), with the street's and the district's annualised change 1995 to January-April 2026 and the gap's 80% range.",
         value=10, unit="streets per list",
         derivation="As moves-with-district and districts-ranked (district annualised); sorted by the gap.", sourceIndex=0),
    dict(id="neighbour-separation",
         text=f"Of {n(SEP['houses']['pairs_within_400m'])} pairs of house streets within 400 m of each other, {n(SEP['houses']['separated_pairs'])} ({SEP['houses']['separated_share'] * 100:.2f}%) have 80% ranges that do not overlap.",
         value=round(SEP["houses"]["separated_share"] * 100, 2), unit="%",
         derivation="Street centre = mean ONSPD lat/long of the street's postcodes; all pairs of streets measured since 1995 (moves-with-district), same group, centres within 400 m; count those whose 80% intervals of annualised change 1995-2026 (street, district, LA and E&W variance) do not overlap.", sourceIndex=0),
    dict(id="robustness",
         text=f"Refitting without pairs whose first price was under 0.3 times the local median keeps {ROB['houses']['without_low_price_pairs']['top10_kept']} of the top 10 and {ROB['houses']['without_low_price_pairs']['bottom10_kept']} of the bottom 10 house districts; dropping every pair with any new home sold in its postcode between the two sales keeps {ROB['houses']['strict_redevelopment_rule']['top10_kept']} and {ROB['houses']['strict_redevelopment_rule']['bottom10_kept']}.",
         value=ROB["houses"]["without_low_price_pairs"]["top10_kept"], unit="districts",
         derivation="Refit the E&W -> LA -> district chain (districts-ranked) on (a) pairs with first price >= 0.3 x the median first price of their district x group x first-sale year, (b) pairs with no category A new-build sale in their full postcode strictly between the two sales; rank the same ranked districts; count overlap with the published top and bottom 10. First and last stay " + f"{hb['district']} and {hw['district']} in both.",
         sourceIndex=0),
    dict(id="hpi-spot-checks",
         text=f"Where one postcode district holds most of a local authority's sales, our district index and the UK House Price Index agree on houses since 1995 to a median {spot_med:.2f} points a year across {len(SPOT)} such authorities (e.g. Tamworth, B77: {SPOT[[x['district'] for x in SPOT].index('B77')]['ours_growth_1995_2025_pct']}% vs {SPOT[[x['district'] for x in SPOT].index('B77')]['hpi_growth_1995_2025_pct']}%, 1995 to 2025).",
         value=round(spot_med, 2), unit="pp a year",
         derivation="Local authorities where one district holds >= 60% of the LA's pairs (and is that LA's district): " + "; ".join(f"{x['la']} {x['district']} ({x['district_share_of_la_pairs'] * 100:.0f}%): ours {x['ours_growth_1995_2025_pct']}% vs UK HPI {x['hpi_growth_1995_2025_pct']}%" for x in SPOT) + ". Ours = district houses index, 2025 / 1995; UK HPI = mean of DetachedIndex, SemiDetachedIndex and TerracedIndex annual means for the LA AreaCode, 2025 / 1995. Gap = |difference in annualised change over 30 years|, each annualised from the unrounded growth above; median of the " + f"{len(SPOT)} gaps ({spot_gap[len(spot_gap) // 2 - 1]:.3f} and {spot_gap[len(spot_gap) // 2]:.3f} pp) = {spot_med:.2f}.",
         sourceIndex=3),
    dict(id="band-calibration",
         text=f"Street bands were widened until, on sales held back from the fit, they held the street's estimate {CAL['houses']['coverage_robust_calibrated'] * 100:.0f}% of the time for houses and {CAL['flats']['coverage_robust_calibrated'] * 100:.0f}% for flats.",
         value=round(CAL["houses"]["coverage_robust_calibrated"] * 100), unit="% coverage",
         derivation=f"Split-half test: randomly split each street's pairs in two; fit the street model on half A; on half B estimate the street's 1995-2026 deviation from its district by unshrunk weighted least squares with a sandwich variance vB. Coverage = share of streets with |cB - cA| < 1.2816 sqrt(k^2 vA + vB). Streets: eligible before the rebuilt rule, >= 10 pairs in half A, >= 25 in half B ({n(CAL['houses']['streets_checked'])} house, {n(CAL['flats']['streets_checked'])} flat streets). k chosen for 80% on one random split (seed 7: {CAL['houses']['band_scale']:.2f} houses, {CAL['flats']['band_scale']:.2f} flats), checked on a second (seed 11): {CAL['houses']['coverage_robust_calibrated'] * 100:.1f}% / {CAL['flats']['coverage_robust_calibrated'] * 100:.1f}%.",
         sourceIndex=0),
    dict(id="newbuild-sensitivity",
         text=f"Keeping new-build first sales and rebuild-spanning pairs would put houses at {NB['houses']['with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct']}% since 1995 instead of {NB['houses']['excluded_growth_1995_to_last_pct']}%.",
         value=NB["houses"]["with_newbuild_and_redevelopment_pairs_growth_1995_to_last_pct"], unit="%",
         derivation=next(c for c in P["claims"] if c["id"] == "newbuild-sensitivity")["derivation"], sourceIndex=0),
    dict(id="hpi-reconciliation",
         text=f"Our local-authority indices and the UK House Price Index agree with a correlation of {REC['all_2005_2025']['pearson_r']:.2f} across {REC['all_2005_2025']['las']} local authorities (growth 2005-2025).",
         value=round(REC["all_2005_2025"]["pearson_r"], 2), unit="correlation",
         derivation=next(c for c in P["claims"] if c["id"] == "hpi-reconciliation")["derivation"], sourceIndex=3),
    dict(id="flats-caveat",
         text=f"Flat indices are less validated: across {REC['flats_2005_2025']['las']} local authorities ours rose a median {REC['flats_2005_2025']['ours_median_growth_pct']:.1f}% from 2005 to 2025 against {REC['flats_2005_2025']['hpi_median_growth_pct']:.1f}% in the UK HPI flats index.",
         value=REC["flats_2005_2025"]["median_gap_pp"], unit="pp",
         derivation="As hpi-reconciliation, flats: our LA flats index (deviation from E&W flats) growth 2005 mean to 2025 mean vs UK HPI FlatIndex annual means; medians across LAs.", sourceIndex=3),
    dict(id="holdout-pairs",
         text=f"The holdout test predicts {n(HOLD['test_pairs_on_indexed_streets'])} resales from 2025-26 on streets with a line.",
         value=HOLD["test_pairs_on_indexed_streets"], unit="pairs",
         derivation=next(c for c in P["claims"] if c["id"] == "holdout-pairs")["derivation"].replace("445,602", n(HOLD["test_pairs_on_indexed_streets"])).replace("597,953", n(HOLD["test_pairs"])),
         sourceIndex=0),
    dict(id="holdout-errors",
         text=f"Median error predicting 2025-26 resale prices: street index {HOLD['street_subset']['mdae_street']:.1f}%, district index {HOLD['street_subset']['mdae_district']:.1f}%, England and Wales index {HOLD['street_subset']['mdae_ew']:.1f}%.",
         value=round(HOLD["street_subset"]["mdae_street"], 1), unit="%",
         derivation="Refit every index on pairs whose resale was before 2025; for the holdout-pairs resales predict log(resale price) = log(first price) + index change from the first sale's year to 2024 + the full-sample E&W change from 2024 to the resale year (the same for every method); median absolute log error x 100, for the street, district and E&W (houses or flats) indices.",
         sourceIndex=0),
    dict(id="page-figures",
         text="Each street page shows the street's change to January-April 2026 from 1995 (if its own first sale is before 2002) or from its first-sale year, the annualised change with its 80% range, its gap a year to its postcode district and local authority over the same years with the gap's 80% range ('no clear gap' when that range includes zero; for a street whose line starts after 1995, the district's annualised change over the same years is shown beside it), its district's national rank, and England and Wales over the same years; each district page shows the district's change since 1995, annualised with its 80% range and rank, and every street in it. Nominal or deflated by CPI.",
         value=80, unit="% range",
         derivation="From the district file (R2 " + S["version"] + "): street index = cumulative sum of stored deltas; total, annualised, 80% interval and excess (with interval) as stored by build.py over the page span; rank and district interval as in districts-ranked; real = every series divided by calendar-year mean CPI D7BT (annualised x (CPI start / CPI end) ^ (1 / years)).",
         sourceIndex=0),
]

# The street-model claims (judge round 3): each derivation is the recipe for refitting the streets of a district
# from the Price Paid file and the appendix (data/public/street_model.json, written by build.py from the code);
# every number below is read from those files.
SMP = SM["sample"]
T_ = SD["totals"]
NBH = SM["national"]["neighbours"]["houses"]
CALN = SM["calibration"]["national"]
HN = SM["holdout"]["national"]
KS = SM["fit"]["band_scale"]
SMF, SDF = "appendix/street_model.json", "appendix/street_model_districts.json"
STREET_COMMON = (
    f"Files: the Price Paid complete file (source 0), ONSPD (source 2, postcode lat/long), {SMF} (SM, every setting of "
    "the street model and the national quantities its fit estimated, written by the build from the code) and "
    f"{SDF} (SD, per-district counts). Steps: (1) pairs per SM.pairs.rules and SM.pairs.then_dropped, numbered in "
    "SM.pairs.order; (2) street series per SM.streets (street name within a district, postcodes chained within "
    f"{SM['streets']['cluster_km']:g} km, >= {SM['streets']['min_pairs']} pairs after "
    f"the low-price rule q < {SM['streets']['low_price_rule']['drop_q']}, q per SM.streets.low_price_rule) and "
    "'measured since 1995' per SM.streets.measured_since_1995 (incl. the rebuilt rule); (3) fit every series of a "
    "district per SM.fit: residual r against the district log index and Case-Shiller weight from cs_a/cs_b in that "
    "district's SM.sample.districts[].district_chain_inputs, piecewise-linear design X over SM.fit.knots, ridge prior "
    f"per region x group from SM.fit.full_sample (iteration 0, then {SM['fit']['noise']['iterations']} robust "
    f"iterations, each with its own q_bin_ratio and prior_variance, phi with nu0 = {SM['fit']['noise']['nu0']:g}), "
    "then Sigma x band_scale^2 (SM.fit.band_scale); (4) outputs per SM.outputs. The street model is checked by "
    f"refitting a seeded sample of districts, not the whole country: SM.sample.districts (numpy "
    f"default_rng({SMP['seed']}).choice of {SMP['n']} of the {n(SMP['candidates'])} districts with a street measured "
    f"since 1995: {', '.join(d['district'] for d in SMP['districts'])}) holds, per district, the chain inputs and every "
    "street's expected annualised change, 80% range, excess over the district with its 80% range and verdict (6 dp) "
    "and the district's counts. The district index itself is the chain of the district claims (district-boards). ")
SAMPLE_NOTE = "street model checked on a seeded random sample of districts"
STREET = {
    "moves-with-district": dict(
        text=next(c for c in claims if c["id"] == "moves-with-district")["text"]
        + " The street model was checked by refitting a seeded random sample of districts; the national counts are "
          "the sum of published per-district counts.",
        derivation=STREET_COMMON + "Compare: for each sampled district, the number of series measured since 1995 by "
        "group and how many have an excess interval wholly above or below zero (SM.sample.districts[].counts and "
        "streets.rows). National: the sums over SD.districts of eligible_houses / above_houses / below_houses = "
        f"{n(T_['eligible_houses'])} / {T_['above_houses']} / {T_['below_houses']} and eligible_flats / above_flats / "
        f"below_flats = {n(T_['eligible_flats'])} / {T_['above_flats']} / {n(T_['below_flats'])} (SD.totals; "
        "SM.national.breakaway); can't be told apart = eligible - above - below: "
        f"{n(moves_h)} ({B['houses']['moves_with_district_share'] * 100:.2f}%) and {n(moves_f)} "
        f"({B['flats']['moves_with_district_share'] * 100:.1f}%)."),
    "breakaway-counts": dict(
        text=next(c for c in claims if c["id"] == "breakaway-counts")["text"].rstrip(".")
        + f" ({SAMPLE_NOTE}; national counts summed from per-district counts).",
        derivation=STREET_COMMON + "Beat = excess interval wholly above zero, trail = wholly below. Compare per "
        "sampled district (counts.above_*, below_*, streets.rows verdict). National: sums over SD.districts of "
        f"above_houses, below_houses, above_flats, below_flats = {T_['above_houses']}, {T_['below_houses']}, "
        f"{n(T_['above_flats'])}, {n(T_['below_flats'])} (SD.totals)."),
    "neighbour-separation": dict(
        text=next(c for c in claims if c["id"] == "neighbour-separation")["text"].rstrip(".") + f" ({SAMPLE_NOTE}).",
        derivation=STREET_COMMON + "Street centre = mean ONSPD lat/long of the series' postcodes (x = lon x 111.32 x "
        "cos(lat), y = lat x 110.57, km); pairs of measured-since-1995 series of one group with centres within 0.4 km; "
        "separated when their street 80% ranges (SM.outputs.street_interval, which include the district's last-period "
        "variance var_last_period) do not overlap. Compare per sampled district: SM.sample.districts[].neighbours "
        "(pairs within the district and their separated list; pairs across districts touching it, with the other "
        "street's published range for the separated ones). National: within-district pairs over SD.districts "
        f"(neighbour_pairs_houses {n(T_['neighbour_pairs_houses'])}, of which {T_['neighbour_separated_houses']} "
        "separated) plus across-district pairs in SM.national.neighbours.houses "
        f"({n(NBH['across_districts']['pairs_within_400m'])}, of which {n(NBH['across_districts']['separated'])} "
        f"separated) = {n(SEP['houses']['pairs_within_400m'])} pairs, {n(SEP['houses']['separated_pairs'])} separated "
        f"({SEP['houses']['separated_share'] * 100:.2f}%)."
        + (" Every separated house pair is in two different districts." if T_["neighbour_separated_houses"] == 0 else "")),
    "band-calibration": dict(
        text=next(c for c in claims if c["id"] == "band-calibration")["text"].rstrip(".")
        + " (checked on a seeded random sample of districts; national coverage summed from per-district counts).",
        derivation=STREET_COMMON + "Split-half per SM.calibration: u = numpy default_rng(seed).random(N) over the N = "
        "SM.calibration.street_pairs_N street pairs in pair order (a district's street pairs are the contiguous slice "
        "street_pairs_in_national_sequence.first .. +count); half A = u < 0.5; fit half A with "
        f"SM.calibration.check_seed_half_a_fit (seed {SM['calibration']['check_on']}), cA and vA from it; unshrunk "
        "WLS on half B with sandwich variance vB; covered when |cB - cA| < 1.2816 sqrt(k^2 vA + vB), k = "
        f"SM.fit.band_scale ({KS['houses']:.4f} houses, {KS['flats']:.4f} flats, chosen by bisection for 80% on seed "
        f"{SM['calibration']['calibrate_on']}); streets per SM.calibration.streets (>= 25 half-B pairs). Compare per "
        "sampled district: calibration_check_seed (streets, covered and each street's d, vA, vB, nB). National: sums "
        f"over SD.districts of calibration_covered / calibration_streets = {n(CALN['houses']['covered'])} / "
        f"{n(CALN['houses']['streets'])} = {CALN['houses']['coverage'] * 100:.1f}% houses, "
        f"{n(CALN['flats']['covered'])} / {n(CALN['flats']['streets'])} = {CALN['flats']['coverage'] * 100:.1f}% "
        "flats (SM.calibration.national)."),
    "holdout-errors": dict(
        text=next(c for c in claims if c["id"] == "holdout-errors")["text"].rstrip(".")
        + " (checked on a seeded random sample of districts).",
        derivation=STREET_COMMON + "Holdout per SM.holdout.rule: refit on pairs resold before 2025 with "
        "SM.holdout.train_fit and the district's holdout_district_chain_inputs; predict each 2025-26 resale on a "
        "street with a training series from the first price plus the index change from the first sale's year to "
        "2024 plus the full-sample E&W change from 2024 to the resale year (SM.holdout.ew_full_sample_log_index); "
        "median |log error| x 100 for the street, district and E&W (SM.holdout.ew_train_log_index) indices. Compare "
        "per sampled district: SM.sample.districts[].holdout (test pairs, three medians). National "
        f"({n(HN['test_pairs_on_indexed_streets'])} test pairs, SM.holdout.national.street_subset): street "
        f"{HN['street_subset']['mdae_street']:.2f}, district {HN['street_subset']['mdae_district']:.2f}, E&W "
        f"{HN['street_subset']['mdae_ew']:.2f}; the national medians are not a sum of district figures, so they are "
        "checked through the sample."),
}
assert T_["eligible_houses"] == B["houses"]["eligible"] and T_["above_flats"] == B["flats"]["above"]
assert (T_["neighbour_pairs_houses"] + NBH["across_districts"]["pairs_within_400m"]
        == SEP["houses"]["pairs_within_400m"])
for c in claims:
    if c["id"] in STREET:
        c.update(STREET[c["id"]])

for c in claims:
    assert c["text"] and "None" not in c["text"], c["id"]

P["title"] = (f"Since 1995, house prices rose {times(hb['total_return'])} times in {hb['la']}’s {hb['district']} "
              f"and {times(hw['total_return'])} times in {hw['la']}’s {hw['district']}")
P["hook"] = (f"The best and worst postcode districts in England and Wales, ranked with error bars, and your street’s price "
             f"line inside its district: {n(moves_h)} of the {n(B['houses']['eligible'])} house streets measured since 1995 can’t be told apart from their district.")
P["card"] = {
    "before": f"Since 1995, house prices in {hb['district']} ({hb['la']}) rose",
    "big": f"{times(hb['total_return'])}×",
    "after": f"In {hw['district']} ({hw['la']}): {times(hw['total_return'])}×. Almost every street measured since 1995 can’t be told apart from its district.",
    "source": "HM Land Registry · 1995–2026",
    "alt": (f"Social card: since 1995 house prices in {hb['district']} ({hb['la']}) rose {times(hb['total_return'])} times "
            f"and in {hw['district']} ({hw['la']}) {times(hw['total_return'])} times, joint top and joint bottom of "
            f"{n(H['eligible'])} postcode districts in England and Wales. Repeat-sales indices from HM Land Registry data."),
}
P["methods"] = (
    "We used every sale in HM Land Registry's Price Paid file from January 1995 to April 2026: category A (standard "
    "sales at market value) only, houses (detached, semi-detached, terraced) and flats kept apart. Sales after April "
    "2026 are left out because they are not yet fully registered. The same home is the same house number or name, "
    "flat number, street and postcode; each pair of consecutive sales of a home is a repeat sale. We dropped pairs "
    "held under six months, pairs where the property type or tenure changed, extreme price changes (five median "
    "absolute deviations from similar pairs), pairs whose first sale was a new build, and pairs where three or more "
    "new homes were sold in the same postcode between the two sales (a sign of rebuilding). Indices use the "
    "Case-Shiller weighted repeat-sales method. England and Wales is fitted on its own; each local authority as a "
    "deviation from England and Wales, and each postcode district as a deviation from its main local authority, "
    "the deviations pulled toward zero by an amount estimated from the data (empirical Bayes). Districts are ranked "
    "on the annualised change of their index from 1995 to January-April 2026 if they have at least 300 repeat sales "
    "of that kind of home, 30 first sold before 2002 and 30 resold since 2016; each district's 80% range is the middle "
    f"80% of its results over {REPS} refits of the whole chain on pairs resampled with replacement (a pairs "
    "bootstrap), and districts whose range reaches the leader's lower bound share first place (last place likewise). "
    "A street is a street name within a postcode district, split where its postcodes are more than 1 km apart. Its "
    "line is its district's index plus its own trend in four periods (1995-2001, 2002-07, 2008-15, 2016-26), shrunk "
    "toward the district in proportion to how little data it has, with a noise model that widens the band for "
    "low-priced first sales and for streets whose resales scatter more than their district's; pairs with a first "
    "price under 0.3 times the local median are left out of street lines, and the bands were widened until they held "
    "about 80% of estimates on held-out sales. A street needs 10 repeat sales of a kind of home for a line. A street "
    "clearly breaks away from its district when the 80% range of its gap a year with the district excludes zero. A "
    "street whose recent resales are all in postcodes with no early sales (old homes cleared, new ones built) keeps a "
    "flagged line but is left off the boards. Returns are price changes only: no rent, costs or improvements. Real "
    "values divide by the ONS CPI (D7BT), not CPIH, which contains housing costs. The street model's settings and the "
    "quantities its fit estimated are published with the project, and the street-level figures were checked by "
    "refitting the streets of a seeded random sample of postcode districts from them, not by refitting the whole "
    "country; the national street counts are sums of the published per-district counts. Checks: refits without low-priced "
    "first sales and without any pair spanning a new build in its postcode; district indices against the UK House "
    "Price Index where one district is most of a local authority; local-authority indices against the UK HPI; and a "
    "holdout test refitting on sales up to 2024 and predicting 2025-26 resales."
)
P["claims"] = claims
# pnpm check: the reviewer gets these in appendix/ (the street-model claims' derivations name them)
P = {**{k: v for k, v in P.items() if k not in ("appendix", "lookup")},
     "appendix": ["data/public/street_model.json", "data/public/street_model_districts.json"],
     **({"lookup": P["lookup"]} if "lookup" in P else {})}
(HERE / "project.json").write_text(json.dumps(P, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"{len(claims)} claims; title: {P['title']}")
