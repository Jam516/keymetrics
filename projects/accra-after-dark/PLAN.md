# Accra After Dark

*Rewritten by /aim on 13 December 2026. Kofi's original (with his decisions of the same day) is in PLAN.v0.md; the reasons for each change are in AIM.md.*

Before the first `pnpm check` and every `/judge`, run the pre-judge self-check
(`.claude/skills/build-trend/SKILL.md` section 5):

- [ ] One-thing page: the description (project.json hook) is at most 3 sentences
- [ ] The description is plain speech: no jargon, no how-to text
- [ ] The method lives in the Methodology dialog (story.tsx methodology()), not on the page
- [ ] Ties say "joint" everywhere (hook, alt, thread, captions)
- [ ] Ranges compared unrounded; no "−0.0"
- [ ] Each claim's wording covers exactly the population measured
- [ ] Index base agrees across chart, labels, subtitle and alt
- [ ] No words that overclaim a test ("no clear gap", not "in line")
- [ ] Links cued; labels ≥12 px at 375 px; no horizontal scroll

## Decisions (Kofi, 13 December 2026)

- **Format: map story**, one headline feature: the coast from Dakar to Lagos at night, every month since 2012, at the satellite's ~460 m.
- **Fixed dark theme** for this trend, through a kit theme (recorded in CLAUDE.md and kit/CONVENTIONS.md).
- **Cities:** Accra, Lagos, Abidjan, Dakar. **Outages:** every reported load-shedding period in Ghana, dated and sourced.
- **Visual bar:** it should take people's breath away, as if a team of animators and designers spent months on it, within the kit's budgets, reduced-motion rule and accessibility checks.

## Story

You can see Ghana's power cuts from space. Satellites photograph the Earth's night lights every night, and the record for West Africa's cities since 2012 is a story of growth and blackouts at the same time: Accra and Lagos spreading outwards while "dumsor" periods dim whole districts for months.

Ghana kept no public month-by-month record of how much power it cut during dumsor, and in 2024 the utility declined to publish a timetable at all. The satellite kept one anyway. This trend turns it into the record: one map of the coast at night, month by month, where you watch Accra grow and go dark, and see Abidjan next door stay lit.

## First look (13 December 2026, scratch, not the build)

VNP46A3 C2 near-nadir snow-free radiance summed over rough boxes (not yet the GHSL polygons), all 179 months Jan 2012–Nov 2026, 537 range reads, no errors. Numbers are indicative only; `build.py` replaces them.

- **Accra dims in 2015, Abidjan does not.** Same month a year earlier: Accra March 2015 −30%, April −17%, July −29% (each month under 10% gap-filled); Abidjan +11%, −5%, −7%. Accra's yearly mean fell about 9% from 2014 to 2015, then rose about 23% in 2016. Its year-on-year growth stalls from October 2014 (−1% to −7%) after +3% to +32% earlier in 2014.
- **Gap-filling hides it.** February 2015, inside the 6pm–6am timetable, reads +14% for Accra, but 64% of its pixels are gap-filled (older values carried forward). This is the reason for the gap-fill rule below.
- **2024 is smaller.** Accra April 2024 −11% year on year (15% gap-filled); May back to +4%.
- **Growth anyway, and a possible surprise.** Mean monthly light 2012 → 2025: Accra ×4.0, Abidjan ×2.9, Dakar ×2.4, Lagos ×1.4. Lagos barely brightened from 2012 to 2019. Whether that is real (chronic grid failure, generator light, a box that misses its growth) is a question for the build, not a claim yet.
- **Quality flags.** Only 3–24% of city pixels a year are flagged good; most are flagged poor (cloudy region, few clear nights). A good-only rule would leave too little data, so the rule is: exclude gap-filled, use good and poor, report each month's shares, and run good-only as a sensitivity check.

## Finding to test (every number is DRAFT until build.py and the fact-check have run)

1. **The dimming.** Accra's night light in the 2014–2015 dumsor, measured against what the same months would have looked like without it (seasonally adjusted, and against a synthetic Accra built from West African cities Ghana's crisis did not supply). Report the deepest month, the length of the dip, and the months to recovery. First look: about −30% year on year in March and July 2015 (above).
2. **What the satellite can see.** Suomi NPP passes at about 01:30. The Feb–Mar 2015 timetable cut whole areas from 6pm to 6am, so it is visible; the 2023 timetable (6–11pm) is not. Each outage period on the timeline is marked as overnight, evening-only or unknown, and only overnight ones are tested.
3. **2024 and 2026.** Whether the March–April 2024 outages and the April 2026 Akosombo outage show up as a measurable dip (good-quality pixels only). A null result is reported as a null.
4. **Growth anyway.** Accra's lit area (pixels above a stated radiance threshold, inside the GHSL urban centre) from 2012 to the latest full year, against Lagos, Abidjan and Dakar.
5. **Which districts.** The Greater Accra districts that dimmed most and least in 2015 (GADM level 2).

## What counts

- **Measure:** VNP46A3 Collection 2 near-nadir, snow-free composite radiance (nW/cm²/sr), summed over the area. All-angle composite as sensitivity.
- **No gap-filled pixels** (quality flag 2) in any number: they repeat an older value and hide outages (February 2015 in the first look). Good (0) and poor (1) pixels are used, with each month's good / poor / gap-filled shares published; good-only is a sensitivity check in the Methodology dialog. A month where too much of the city is gap-filled or missing (threshold set in `build.py`, written to the appendix) is a gap on the timeline, not an estimate.
- **Areas:** GHSL Urban Centre Database R2024A polygons at their 2025 extent for the four cities (one definition for every country); GADM 4.1 level 2 for Greater Accra's districts.
- **Lit area:** pixels at or above a stated threshold, with the result at two other thresholds in the Methodology dialog.
- **Outages are annotations, not data:** each period has a start, an end (or "about"), a source URL and an overnight / evening / unknown flag.

## Data (verified 13 December 2026 unless marked)

- **NASA Black Marble VNP46A3 Collection 2** (monthly, Suomi NPP, 15″ ≈ 460 m, Jan 2012 to Nov 2026): CMR short name `VNP46A3` version 2, files on NASA Earthdata Cloud (`data.laadsdaac.earthdatacloud.nasa.gov/prod-lads/VNP46A3/`), token in `.env.local` as `EARTHDATA_TOKEN`. Tiles h16v07 (Dakar), h17v08 (Abidjan, Accra west), h18v08 (Accra east, Lagos) and the tiles between for the coast. Range reads with h5py + fsspec: only `NearNadir_Composite_Snow_Free`, its `_Num` and `_Quality`, `AllAngle_Composite_Snow_Free`, and the study rows. Product page: https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VNP46A3. Open data; cite Román et al. (2018).
- **VNP46A2** (daily) for Aug 2014–Mar 2016 and Jan–Jun 2024 over Greater Accra; **VJ146A3** (NOAA-20, monthly from 2018) as the second-sensor check. Both listed on LAADS and in CMR.
- **GHSL Urban Centre Database R2024A**: https://human-settlement.emergency.copernicus.eu/ghs_ucdb_2024.php (download page verified; CC BY 4.0 per JRC, confirm at download).
- **GADM 4.1, Ghana level 2**: https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_GHA_2.json.zip (verified; free for non-commercial use, cite).
- **Outage anchors** (Graphic Online, Citi Newsroom, MyJoyOnline, the Ministry's 30 Dec 2015 end statement, GRIDCo 2018 and 2025 Electricity Supply Plans; URLs in `analysis/outages.csv`): Aug 2012 start; 19 Mar 2014 timetable (12 h off / 48 h on, no hours); 6 Feb–5 Mar 2015 timetable (6am–7pm and 6pm–6am blocks); 30 Dec 2015 end; Feb–Mar 2017 brief shedding; Apr–Jun 2021 planned outages; 30 Mar–7 Apr 2023 (6–11pm); Mar–Apr 2024 (no timetable published); late Apr 2026 Akosombo (rolling blocks, some overnight). Comparison-city episodes: Abidjan May–Jul 2021 rationing; Lagos grid collapses Oct–Dec 2024; Dakar Sep 2026 cuts.
- **Independent checks:** Energy Commission National Energy Statistical Bulletin 2023 (annual consumption 2000–2022): https://www.energycom.gov.gh/files/2023-energy-Statistics.pdf; GRIDCo 2025 Electricity Supply Plan (monthly 2024 generation): https://gridcogh.com/wp-content/uploads/2025/11/2025-Electricity-Supply-Plan-1.pdf. No licence stated on either; cite and quote figures only.

Not committed: `data/raw/` (rebuilt by `fetch.py`). Committed: the monthly city and district series, the outage table, the model settings for the synthetic control (an `appendix` file), and the raster frames if small; otherwise the frames go to R2 under a versioned prefix (Kofi's call).

## Format

Map story, dark theme, one feature.

- **The map:** the coast from Dakar to Lagos on black. Light is drawn from radiance on a log scale with a warm ramp (dim amber to white-hot), rendered on the GPU from packed monthly frames, cross-fading smoothly between months. Cloud gaps show as gaps (a faint hatch), never filled. Under reduced motion: no playback, the scrubber steps month by month.
- **The timeline under it:** a scrubber from Jan 2012 to the latest month with play, Accra's monthly light as a thin line, and every Ghana outage period as a band (overnight ones solid, evening-only ones outlined). The camera flies between the four cities from buttons.
- **The panel:** the title, the finding, and four or five map steps of a sentence each (growth → 2015 → recovery → 2024/2026 → the four cities), each moving the camera and the month.
- **Server render:** a static image of Accra in two chosen months with the finding, so the page works without JS, for the fact-check scan and for the screenshot reviewers.
- **X:** `pnpm assets` records the timelapse (Accra 2012 → now, then the coast); the card is the coast at night.

## Unreasonable target

Every month, Jan 2012 to the latest, at native resolution for the whole coast, played as a continuous GPU light field, with Greater Accra's districts scored, inside the map template's JS and LCP budgets and passing axe in the dark theme.

## Cut if time runs short (rigour stays)

Daily VNP46A2 analysis first, then the district scores, then the coast beyond the four city windows (cities stay monthly at native). Never cut: quality masking, seasonal adjustment, the synthetic control, the 01:30 rule, the NOAA-20 check.

## Claims to verify

Copied into `project.json` `claims` once `build.py` computes them (every number on the page, dialog, card and thread):

1. Accra's deepest 2015 dip against its counterfactual (%, month).
2. Months below counterfactual in 2014–2016 and months to recovery.
3. Abidjan's change over the same months (for "kept its lights on").
4. Accra's 2024 (and Apr 2026) change against its counterfactual, or the null.
5. Accra's lit-area growth, first to latest full year (%), and the same for Lagos, Abidjan, Dakar.
6. The most- and least-dimmed Greater Accra districts in 2015 (%).
7. Share of good-quality pixels in Accra's months (the caveat), and the NOAA-20 vs Suomi NPP agreement (correlation or mean gap) over 2018–2026.
8. Count of dated outage periods on the timeline, and how many are overnight.
