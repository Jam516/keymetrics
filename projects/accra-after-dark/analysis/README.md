# Analysis: accra-after-dark

Notebooks, SQL and scripts that explore the data. The fact-checker never
reads this folder: every number the page states must also be a claim in
`project.json`, re-derivable from the raw source alone.

- `../fetch.py` recreates `../data/raw/` (gitignored, never committed).
- `../build.py` writes `../data/public/` (committed; budget 1024 KB).

## Files here

- `outages.csv`: every dated Ghana load-shedding period (and the comparison cities' episodes), with sources.
- `FRAMES.md`: the frame contract between `build.py` and `kit/maps/night-lights/`.
- `load.py`, `explore_city.py`, `explore_png.py`: exploration (coverage, series, atlas size against the encoding).
- `draft_claims.py`: turns `data/public/summary.json` into `claims-draft.json` and `sources-draft.json` for project.json.

## Pipeline (13 Dec 2026)

`uv run projects/accra-after-dark/fetch.py` (stages boundaries, a3, vj, a4; `a2` for the daily data):
range reads from NASA Earthdata Cloud, ~2.7 GB transferred for VNP46A3 (1,074 granules, 32 min),
0.5 GB for VJ146A3 (212), VNP46A4 coast rows (84), VNP46A2 daily (1,567). Then
`uv run projects/accra-after-dark/build.py` (~1 min) and
`uv run python projects/accra-after-dark/analysis/draft_claims.py`.

Crew revisions (13 Dec 2026, CREW.md changes 1-12): fetch.py's `a2` stage now also reads Jun-Jul 2014,
Jun-Aug 2016 and Jun-Aug 2017 for Greater Accra and the same spans for Abidjan (`abidjan_daily` window, files
`<granule>.abidjan_daily.npz`). build.py ports the crew's scratch work (`.crew/`, gitignored) into the pipeline:
the robustness grid (model.json `sensitivity.grid`), year-on-year ranks (`yearOnYear`), the daily dark-pixel
share (`darkShare`), NOAA-20 detrended and month-to-month correlations and 2018-2025 growth, the time-placebo
count, the growth-adjusted district ranking and the map overlay `accra-districts.geojson`. series.json `index`
is now on the 2012 calendar-year mean (the base of the growth multiples), with `expected` on the same base and
the counterfactual lines only for 2012-2018; outages.json rows carry `inAccra`.

Model choices tried and rejected (see `data/public/model.json` sensitivity):
- One fit over every clean month 2012-2026 with month dummies and no trend: Accra's faster growth after 2016 put the
  whole 2014-2016 period ~30% below and left 2024/2026 +15-48% "above" (trend bias). Replaced by local fits (3 years
  either side) with an Accra-specific linear trend and two annual harmonics.
- Freetown and Monrovia as donors: they took 74% of the weight and had their own shock in the window (Ebola
  2014-2016). Removed.
