"""Turn data/public/summary.json into analysis/claims-draft.json and
analysis/sources-draft.json (drafts for project.json; the story's wording is
the story agent's call, so `text` here is a plain statement of each number).

Run from the repo root: uv run python projects/accra-after-dark/analysis/draft_claims.py
"""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
PUB = HERE.parent / "data" / "public"

SOURCES = [
    {"name": "NASA Black Marble VNP46A3 Collection 2 (Suomi NPP VIIRS monthly night lights)",
     "url": "https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VNP46A3",
     "period": "Jan 2012 – Nov 2026", "retrieved": "2026-12-13",
     "licence": "NASA Earth science data: open, no restrictions; cite Román et al. (2018), doi:10.1016/j.rse.2018.03.017",
     "note": "Tiles h16v07, h16v08, h17v07, h17v08, h18v07, h18v08, read from NASA Earthdata Cloud"},
    {"name": "NASA Black Marble VJ146A3 Collection 2 (NOAA-20 VIIRS monthly night lights)",
     "url": "https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VJ146A3",
     "period": "Jan 2018 – Nov 2026", "retrieved": "2026-12-13",
     "licence": "NASA Earth science data: open, no restrictions; cite Román et al. (2018)"},
    {"name": "NASA Black Marble VNP46A4 Collection 2 (Suomi NPP VIIRS annual night lights)",
     "url": "https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VNP46A4",
     "period": "2012 – 2025", "retrieved": "2026-12-13",
     "licence": "NASA Earth science data: open, no restrictions; cite Román et al. (2018)",
     "note": "The coast map view only"},
    {"name": "GHSL Urban Centre Database R2024A (Sub-Saharan Africa, V1-2), European Commission JRC",
     "url": "https://human-settlement.emergency.copernicus.eu/ghs_ucdb_2024.php",
     "period": "2025 extent", "retrieved": "2026-12-13",
     "licence": "CC BY 4.0 (copyright.txt in the JRC download folder)"},
    {"name": "geoBoundaries gbOpen Ghana ADM2 (districts; source Ghana Statistical Service)",
     "url": "https://www.geoboundaries.org/countryDownloads.html",
     "period": "2019 boundaries", "retrieved": "2026-12-13",
     "licence": "CC BY 4.0",
     "note": "GADM 4.1 Ghana level 2 (non-commercial licence) used only to select the districts in Greater Accra; not republished"},
    {"name": "Ghana load-shedding periods compiled from dated reports (analysis/outages.csv)",
     "url": "https://www.graphic.com.gh/news/general-news/ecg-releases-dumsor-timetable.html",
     "period": "Aug 2012 – Nov 2026", "retrieved": "2026-12-13",
     "licence": "Facts compiled from cited news and official sources; each row carries its own URL"},
]

# summary id -> source index
SRC = {"noaa20": 1, "outage": 5, "district": 4}

MON = {f"{i:02d}": m for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
     "November", "December"], 1)}


def month(p: str) -> str:
    ok = len(p) >= 7 and p[4] == "-" and p[5:7] in MON
    return f"{MON[p[5:7]]} {p[:4]}" if ok else p


def fmt(v: float) -> str:
    return f"{abs(v):.0f}" if abs(v) >= 10 else f"{abs(v):.1f}"


def text(s: dict) -> str:
    i, v, p = s["id"], s["value"], s["period"]
    T = {
        "accra_deepest_gap": f"In {month(p)}, Accra's night light was {fmt(v)}% below what its growth and seasons predicted.",
        "accra_deepest_gap_2012_13": f"In the first dumsor, the deepest month ({month(p)}) was {fmt(v)}% below the comparison.",
        "accra_2015_mean_gap": f"Across 2015, Accra was on average {fmt(v)}% darker than its counterfactual.",
        "accra_months_below_2014_2016": f"{v:g} months in 2014–2016 fell below the expected range.",
        "accra_months_to_recovery": f"Accra was back inside the expected range {v:g} months after the deepest month.",
        "accra_yoy_deepest": f"Accra's light in {month(p)} was {fmt(v)}% {'below' if v < 0 else 'above'} the same month a year earlier.",
        "accra_same_months_2015_vs_2014": f"Over the same 2015 months, Accra's light was {fmt(v)}% {'below' if v < 0 else 'above'} 2014.",
        "abidjan_same_months_2015_vs_2014": f"Over the same months, Abidjan's light was {fmt(v)}% {'below' if v < 0 else 'above'} 2014.",
        "abidjan_2015_mean_gap": f"Abidjan, measured the same way, was {fmt(v)}% {'below' if v < 0 else 'above'} its counterfactual in 2015.",
        "placebo_space_rank_2015": f"Accra's 2015 gap ranks {v:g} of {s['unit'].split()[-1]} cities run through the same test.",
        "placebo_time_share": f"{fmt(v)}% of fake 12-month windows from 2016 on show a gap as deep as Accra's 2015.",
        "lagos_light_x_2012_2019": f"Lagos's mean night light in 2019 was {v:g} times its 2012 level.",
        "noaa20_r": f"Log levels of NOAA-20 and Suomi NPP correlate at {v:g} (shared growth, not single months).",
        "noaa20_growth_2018_2025": f"NOAA-20 sees Accra's light grow {v:g} times from 2018 to 2025.",
        "snpp_growth_2018_2025": f"Suomi NPP sees Accra's light grow {v:g} times from 2018 to 2025.",
        "accra_yoy_next_deepest": f"No other month on record fell even {fmt(v)}% below the year before ({month(p)} is next).",
        "accra_yoy_valid_months": f"July 2015 is the deepest of {v:g} year-on-year months in Accra's record.",
        "accra_2016_vs_2015": f"In 2016 Accra's light was {fmt(v)}% {'above' if v > 0 else 'below'} 2015's.",
        "placebo_time_windows": f"{v:g} fake 12-month windows from 2016 on were run through the same test.",
        "placebo_time_closest": f"The closest fake window came to {fmt(v)}% below its expected light.",
        "accra_gap_range_lo": f"Across every model variant tried, July 2015 was at most {fmt(v)}% below expected.",
        "accra_gap_range_hi": f"Across every model variant tried, July 2015 was at least {fmt(v)}% below expected.",
        "accra_mean2015_range_lo": f"The 2015 mean gap reaches {fmt(v)}% in the most pessimistic variant.",
        "accra_mean2015_range_hi": f"The 2015 mean gap is {fmt(v)}% in the most conservative variant.",
        "accra_gap_no_donors": f"With no comparison cities at all, July 2015 is {fmt(v)}% below Accra's own trend and seasons.",
        "accra_gap_no_bamako": f"Without Bamako among the comparison cities, July 2015 is {fmt(v)}% below expected.",
        "accra_gap_with_freetown_monrovia": f"Keeping Freetown and Monrovia, July 2015 is {fmt(v)}% below expected.",
        "district_okaikwei_north_jul2015_vs_jul2014": f"Okaikwei North was {fmt(v)}% darker in July 2015 than in July 2014.",
        "noaa20_mean_gap": f"NOAA-20 reads Accra {fmt(v)}% {'lower' if v < 0 else 'higher'} than Suomi NPP on average.",
        "accra_mean_good_share": f"Only {fmt(v)}% of Accra's pixel-months are flagged good quality.",
        "outage_periods_ghana": f"{v:g} dated Ghana outage periods since 2012.",
        "outage_periods_ghana_overnight": f"{v:g} of them are known to have cut power overnight, when the satellite passes.",
        "district_most_dimmed": f"The most dimmed Accra district in 2015, {' and '.join(s.get('names', []))}"
                                f"{' (joint)' if len(s.get('names', [])) > 1 else ''}, was {fmt(v)}% darker than the "
                                "mean of the same months of 2014 and 2016.",
    }
    if i in T:
        return T[i]
    if i.endswith("_light_x_2012_2025"):
        return f"{i.split('_')[0].title()}'s mean night light in 2025 was {v:g} times its 2012 level."
    if i.endswith("_lit_area_growth"):
        return f"{i.split('_')[0].title()}'s brightly lit area grew {fmt(v)}% from 2012 to 2025."
    if i.startswith("accra_gap_good_"):
        return f"Good-quality pixels only, {month(p)}: {fmt(v)}% {'below' if v < 0 else 'above'} the counterfactual."
    if i.startswith("accra_gap_"):
        return f"In {month(p)}, Accra was {fmt(v)}% {'below' if v < 0 else 'above'} its counterfactual."
    if i.startswith("daily_dark_share_"):
        city = i.split("_")[3].title()
        return f"On clear nights in {month(p)}, {fmt(v)}% of {city}'s lit pixel-nights were under half their usual July brightness."
    if i.startswith("daily_"):
        return f"Clear nights {p}: {fmt(v)}% {'darker' if v < 0 else 'brighter'} than the comparison nights."
    return f"{i}: {v} {s['unit']} ({p})"


def main() -> None:
    summ = json.loads((PUB / "summary.json").read_text(encoding="utf-8"))
    claims = []
    for s in summ:
        if s["value"] is None:
            continue
        idx = next((v for k, v in SRC.items() if s["id"].startswith(k)), 0)
        # the source index refers to sources-draft.json order
        claims.append({"id": s["id"].replace("_", "-"),
                       "text": text(s),
                       "value": s["value"], "unit": s["unit"],
                       "derivation": s["derivation"], "sourceIndex": idx})
    (HERE / "claims-draft.json").write_text(json.dumps(claims, indent=1, ensure_ascii=False), encoding="utf-8")
    (HERE / "sources-draft.json").write_text(json.dumps(SOURCES, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{len(claims)} claims, {len(SOURCES)} sources")


if __name__ == "__main__":
    main()
