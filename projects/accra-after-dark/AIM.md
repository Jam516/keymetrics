# AIM: Accra After Dark

**Outcome:** Ghanaian newsrooms (Joy, Citi, Graphic) and energy-policy groups (ACEP, IES) cite a satellite measure of dumsor that no ministry or utility controls, and readers anywhere see in one glance how a city keeps growing while its lights go out.
**Durable leftover:** an open, monthly, quality-flagged night-light series for the four cities and Greater Accra's districts, 2012 to the latest month (`data/public/`, with the range-read pipeline that rebuilds it), plus two kit pieces later trends can reuse: a fixed dark theme and a GPU raster time-series layer for `kit/maps` (any satellite raster through time: floods, fires, crops).

## Altitude

- **One level up:** the deliverable is a beautiful map. The outcome is an independent record. Ghana has no official monthly series of load shed (MW or hours) for 2012–2016 (Energy Commission bulletins and GRIDCo reports give annual totals only), and ECG refused to publish a timetable in 2024. The satellite record is the only consistent, month-by-month account of how dark the city got, and it covers 2024 and 2026 too.
- **Who shares it:** Ghanaian journalists and energy analysts during the next dumsor episode (April 2026 already had one); remote-sensing people on X (NASA Black Marble team, Brian Min's electricity-access group at Michigan) if the method is right; design and dataviz accounts if the map is as good as Kofi wants.
- **Why the visual bar serves the outcome:** the image is the argument. A reader must *see* districts go dark in 2015 and come back, on a map that keeps growing. That only works if the light rendering is faithful (log radiance, quality-masked, no smoothing that hides gaps) as well as beautiful.

## Depth

Fields: satellite night-light remote sensing; power-sector reliability (energy economics).

1. **What a top practitioner would add.**
   - Use the near-nadir composite (view zenith 0–20°) as the headline measure and the all-angle composite as a sensitivity check: dense cities brighten or dim with viewing angle, and near-nadir is the less biased series.
   - Treat quality flags as data: in VNP46A3 each pixel is good (0), poor (1) or gap-filled (2). Gap-filled pixels repeat an older value, so they *hide* an outage: in the first look, February 2015 (inside the 6pm–6am timetable) reads +14% for Accra with 64% of pixels gap-filled, while March reads −30% with 3%. Exclude gap-filled pixels everywhere; use good and poor (only 3–24% of city pixels a year are good in this cloudy region, so good-only is a sensitivity check); publish each month's shares; show months that are mostly gap-filled as gaps.
   - Measure the dip against a counterfactual, not a raw peak-to-trough: seasonal adjustment (each month against the same calendar month), and a synthetic-control comparison for Accra built from West African cities that Ghana's crisis did not supply (Abidjan, Dakar, Lagos, plus Conakry, Freetown, Monrovia, Bamako, Ouagadougou as extra donors; not Lomé or Cotonou, see Unverified).
   - Ask *when* the satellite looks. Suomi NPP passes at about 01:30 local time. Only the Feb–Mar 2015 timetable (6pm–6am night blocks) is known to cover 01:30; the 2023 timetable (6–11pm) does not. The headline must say what the satellite can and cannot see, and evening-only cuts must not be claimed from it.
   - Fixed, comparable city boundaries: the GHSL Urban Centre Database (one definition for every country) at its 2025 extent, so growth inside it counts; "lit area" with a stated radiance threshold and a sensitivity range.
   - District detail for Greater Accra (GADM level 2), so the map can show *which* districts dimmed, not only the city total.
2. **Rawest material.** VNP46A3 Collection 2 (monthly, Suomi NPP, 15 arc-second ≈ 460 m, every month from Jan 2012), range-read layer by layer from NASA Earthdata Cloud (only the radiance, observation-count and quality layers, rows for the study area: about 1–2 MB per 58 MB tile). VNP46A2 daily for the two crisis windows. VJ146A3 (NOAA-20, from 2018) as a second sensor.
3. **Methods and tools.** Python with uv, h5py + fsspec range reads, NumPy; STL-style seasonal adjustment; synthetic control (Abadie) with placebo runs on the donor cities; GDAL-free raster tiling to WebP/PMTiles; DuckDB for the outage timeline joins.
4. **Independent checks.** (a) NOAA-20 against Suomi NPP over 2018–2026: two satellites, same months, should agree; this answers the plan's sensor question directly. (b) Annual Accra light against Ghana's annual electricity consumption (Energy Commission bulletin, 2012–2022) and GRIDCo's monthly 2024 generation. (c) The light dip's timing against the dated outage anchors (Aug 2012 start, 2014 and 2015 timetables, 30 Dec 2015 official end).
5. **Naive in the original plan.** (a) "Took Y months to recover" from a raw series: without seasonal adjustment the harmattan haze (Dec–Feb) and rainy-season cloud gaps look like recoveries and dips. (b) Monthly composites with gap-filling switched on hide outages. (c) Treating every load-shed as visible from space: most cuts after 2015 were evening blocks the 01:30 pass misses. (d) GADM/OSM admin boundaries differ by country; the comparison needs one urban definition. (e) "Lagos grew by a different amount" without saying Lagos has had chronic outages and generator light throughout, so it is not a clean control.

## First look (scratch, 13 Dec 2026)

537 range reads, all 179 months, rough city boxes. Accra vs the same month a year earlier: March 2015 −30%, April −17%, July −29%; Abidjan +11%, −5%, −7%. Accra April 2024 −11%. Mean monthly light 2012 → 2025: Accra ×4.0, Abidjan ×2.9, Dakar ×2.4, Lagos ×1.4 (Lagos about flat 2012–2019: the possible surprise, to be tested, not claimed). The hoped-for finding survives a first look; the counterfactual and the GHSL boundaries decide its size.

## Unreasonable target

Every month from January 2012 to the latest published month (November 2026 at the time of writing), at native ≈460 m, for the whole coast from Dakar to Lagos, rendered on the GPU as a continuous light field the reader scrubs or plays through, with months interpolated smoothly, cloud gaps shown as gaps, and every dated Ghana load-shed on the timeline. Greater Accra's districts get their own monthly dimming score. The page still meets the kit's map budgets (first-load JS within budget, maplibre lazy-loaded, LCP under the throttled target) and passes axe in the dark theme.

## Changes to the plan

| Change | Lever | Why a top practitioner would do this | Effort |
| --- | --- | --- | --- |
| Map story, one feature: the coast's lights through time (Kofi's decision) | altitude | One headline feature, imagery is the argument | (decided) |
| Near-nadir composite as headline, all-angle as sensitivity | depth | Viewing-angle bias in dense cities | S |
| Exclude gap-filled pixels everywhere; good + poor for the measure, good-only as sensitivity; mostly-gap-filled months as gaps | depth | Gap-filled pixels repeat old values and hide outages (Feb 2015: +14% with 64% gap-filled) | S |
| Dip measured against seasonal adjustment and a synthetic control from unaffected West African cities, with placebos | depth | A raw peak-to-trough mixes outages with haze and growth | M |
| The 01:30 overpass rule: claim only what night blocks could show | depth | Evening-only cuts are invisible to the satellite | S |
| GHSL Urban Centre boundaries (one definition), lit area with a threshold and sensitivity range | depth | Cross-country comparability | S |
| Greater Accra district scores (GADM level 2) | altitude | "Which districts went dark" is the human-scale finding | M |
| NOAA-20 cross-check, 2018–2026 | depth | Answers "did the sensor change" with a second satellite | S |
| Outage timeline from dated primary sources (ECG timetables via Graphic/Citi, Ministry statements, GRIDCo plans), every period, each with a URL | depth | Kofi chose every load-shed; annotations need dated sources | M |
| Range-read pipeline from Earthdata Cloud (fetch.py), not bulk downloads, one process per read (h5py's lock serialises threads) | depth | ~0.5 MB and ~17 requests per tile-month instead of 58 MB; 537 reads in ~10 min | S |
| Dark theme as a kit theme; GPU raster time-series layer in `kit/maps` | altitude | Reusable for later trends; projects never restyle the page | L (kit) |
| Daily VNP46A2 for the 2014–16 and 2024 windows | depth | Shows whether single nights of cuts appear, and how often cloud hides them | M |

## Considered and rejected

- **Before/after slider and a separate scrolly or line chart on the page:** one feature per page (Kofi's decision); the scrubber covers before/after, and the X recording covers the timelapse.
- **Annual composites (VNP46A4) for the map:** they average a crisis year with its recovery; monthly is the unit that shows dumsor.
- **Bulk-downloading full tiles:** ~60 GB at ~1.2 MB/s; range reads give the same pixels.
- **GDP check on the page:** annual national GDP cannot test monthly city light; kept as a one-line note in the Methodology dialog at most.
- **Kumasi:** Kofi chose the four cities.

## Unverified

- **LAADS browser downloads need a one-time licence acceptance in Kofi's Earthdata profile;** the Earthdata Cloud route works with the token without it (tested 13 Dec 2026). No action needed unless the cloud route fails.
- **Lomé and Cotonou as possible "exported dumsor":** Togo and Benin's CEB has imported power from Ghana; if so, their lights may have dipped too (a surprise worth one sentence). Needs a CEB or VRA source before use; until then they are excluded from both the page and the donor pool.
- **2024 outages:** no ECG timetable exists (ECG declined; PURC ordered one on 19 Mar 2024). Dated news reports only; whether cuts covered 01:30 is unknown.
- **Licences:** NASA Earth science data are open with citation (Román et al. 2018); GHSL is CC BY 4.0 per JRC policy (confirm at download); Energy Commission and GRIDCo PDFs state no licence (cite, quote figures only).
- **Hosting the raster frames:** sized after the build; if over a few MB they go to R2 under a versioned prefix (Kofi's call, as with street-ticker).
