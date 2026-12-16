# CREW: Accra After Dark

Run 13 December 2026 on v1 (commits db0e066…, polish pass included). Each member worked independently and saw no other member's output. Their scratch work is in `.crew/` (gitignored).

## Crew

- **Investigative journalist:** finds the buried story, the human case, and who would dispute "30% darker".
- **Data-viz designer:** the page is one WebGL map with a timeline, and Kofi's bar is visual. Does the visual carry the finding?
- **Night-lights remote-sensing scientist (domain):** asks whether Black Marble monthly composites can measure outages at all, and checks it against the daily product the field uses (Román et al. 2019).
- **Forensic accountant (unexpected field):** reconciles every number and bets against the model: donor choice, fit window, infill, coverage rule.

## Headline risks

1. **The dip is real; how big it is depends on the model.** Every member who stress-tested it found July 2015 the deepest month in every variant. Its size ranges from 19% to 43%, and the 2015 mean from 8% to 26%; 30% sits mid-range. *(journalist, forensic, remote-sensing)*
2. **"Darker than other cities said it should be" is the wrong attribution.** With no donor cities at all, Accra's own trend and seasons give July 2015 −29.9% against the model's −30.0%. The donors move the result by 0.1 points. Douala is in Cameroon, so "nine West African cities" is also wrong. *(forensic H1; journalist 4)*
3. **"Back to normal by January 2016" is built into the model.** The fit includes Jan–Mar 2016. Leave 2016 out and recovery moves to Sep–Dec 2016, or never on the pre-period alone. The remote-sensing check supports January from the daily dark-pixel share (10.8% in Dec 2015, 4.0% in Jan 2016), but that is a different measure. *(forensic H2, journalist 1; remote-sensing 2.6 partly disagrees)*
4. **The NOAA-20 "month to month" agreement is false as worded.** r = 0.96 is on log levels (shared growth). Detrended it is 0.32; on month-to-month changes it is −0.13. NOAA-20 confirms the growth (2.26× against 2.38×, 2018–2025), not single months. *(forensic H3)*
5. **A "record of Ghana's power cuts" overclaims.** The satellite saw one episode clearly. NASA's monthly composite drops outlier nights (User Guide §2.4), which damps rotating cuts, and the Sep 2014–Jan 2015 timetable shows no dip. *(journalist 5)*
6. **The map and the chart don't show the finding.** On a linear line rising 3.7×, the 2015 dip is about 3 px. July 2014 and July 2015 look alike on the log ramp, so the card's two frames are near-identical. The no-data veil reads as blackout. *(data-viz 1, 2, 5)*

## What survives, model-free (the strongest evidence)

- July 2015 was **27% below July 2014**: the deepest of all 131 year-on-year months in Accra's record. The next deepest is 17% (May 2015); the worst after 2016 is 14% (April 2024). Both Julys are clean (coverage 98% and 96%). *(forensic H5)*
- All-angle composite: **−32%** year on year. Daily VNP46A2 clear nights: about **−23 to −32%**. *(forensic, remote-sensing)*
- On clear nights in July 2015, **a third (33%) of Accra's lit pixels** were under half their usual July brightness, against 13% in Abidjan under the same weather. That one-third is what a "24 h off, 12 h on" rotation predicts. *(remote-sensing A)*
- Kumasi, Ghana's second city, dimmed too: −20% across 2015, −40% in February 2015 (the overnight timetable). *(journalist 3)*
- Growth holds in every variant: Accra 3.4–3.8× > Abidjan > Dakar > Lagos. *(forensic)*

## Ranked changes

| # | Change | Raised by | Impact | Effort | Apply? |
| --- | --- | --- | --- | --- | --- |
| 1 | **Hook and card lead with the model-free number:** "In July 2015, during dumsor, Accra was 27% darker than in July 2014; no other month on record fell even 17% below the year before." Keep "grown 3.7 times". Drop "back to normal by January 2016", "at the height of" and "other cities said it should be". New claim: next-deepest year-on-year month (−16.7%). | forensic, journalist | high | S | |
| 2 | **Fix the site nav covering the place buttons and step titles** at every width (unusable at 375): a header-height token, with the map story's sheet and pills offset by it. | data-viz | high | S | |
| 3 | **The timeline shows the dip:** a log-scale line of Accra's light with the expected line (2012–2018 only, labelled "expected from its growth and seasons"), the shortfall shaded in the accent, and July 2015 annotated. build.py writes `expected` in index units and nulls the counterfactual outside 2012–2018. | data-viz, forensic M8 | high | M | |
| 4 | **Add the daily evidence to the Methodology dialog and build.py:** the dark-pixel share in July 2015 (Accra 33%, Abidjan 13%), extended daily windows (Jun 2014 onward, Jul 2016 and Jul 2017 baselines, Abidjan control). | remote-sensing | high | M | |
| 5 | **Rewrite the Methodology dialog:** the model as "its own growth and seasons plus nine cities in West and Central Africa"; the no-donor result; "the model assumes recovery by 2016, it can't date it"; the robustness range (move the variant grid into build.py → model.json, so 19–42% is a claim); the placebo bullet reframed (Bamako stalled too, so the gap is conservative; time placebo 0 of 112); NOAA-20 as growth confirmation, not months; the compositing caveat (outlier nights dropped, so the satellite undercounts). | all four | high | M | |
| 6 | **No-data reads as blackout:** key the hatch ("no clear view"), add a "too cloudy to see this month" caption under 50% coverage, and drop the coarse underlay at city zoom (hatch over black only). | data-viz | high | S | |
| 7 | **Steps "Lights come back" and "2024":** step 3 becomes model-free ("In 2016 Accra's light was 20% above 2015's", new claim), with no recovery date. Step 2024 gives the real reason: ECG put the 2024 cuts at 7–11pm, before the satellite passes; the months were 82–97% observed but almost no pixel was rated good; and clear nights show no drop. | forensic, journalist | high | S | |
| 8 | **Card:** one July 2015 Accra frame plus the actual-vs-expected line with the shaded gap. Minimum: caption the two months. | data-viz | high | M | |
| 9 | **The opening waits until the timeline card is in view,** so the month ticks where the reader can see it. | data-viz | high | S | |
| 10 | **Phone:** a step's "Show" scrolls the sheet down so the map is visible; smaller peek. | data-viz | high | S | |
| 11 | **Districts on the Dumsor step:** Greater Accra outlines filled by dimming (accent opacity), most-dimmed labelled. Use the growth-adjusted method, say "joint" for the Ga Central / Ga East tie, and don't run the "least dimmed" story (Korle Klottey's 2016 baseline is depressed). Human case: Okaikwei North, −33% July 2015 against July 2014, already built out. | data-viz, journalist | high | L | |
| 12 | **build.py hygiene:** record the good-only sensitivity as "2 testable months, not measurable" (not +2.3%); one index base (Jan–Jul 2012 → 3.8× on the chart's base, or the 2012 mean everywhere); filter timeline outages to Accra or national scope. | forensic, remote-sensing, journalist | medium | S | |
| 13 | **Steps follow the playhead** (aria-current); the "Growing anyway" button plays 2012→2025. | data-viz | medium | S | |
| 14 | Readout month hugs the play button; year axis centring; labels kept out of the panel's area. | data-viz | medium | S | |
| 15 | Mention that keeping Freetown and Monrovia gives −24.5% (they were dropped after weights were seen). | forensic M2 | medium | S | |

## Conflicts

- **Headline number: model gap (30%) or year on year (27%)?** The forensic accountant recommends year on year (model-free, the deepest of 131 months). The remote-sensing scientist and the journalist keep "about 30%" as mid-range. **Recommendation:** lead with 27% year on year, and give the model's 30% (range 19–42%) in the dialog. A model-free number is the one a hostile reader can't move.
- **Recovery date.** Forensic and journalist: drop it. Remote-sensing: keep "January", supported by the daily dark share. **Recommendation:** no date in the hook. Step 3 uses the model-free 2016-vs-2015 rise, and the daily dark-share fall (11% → 4%) goes in the dialog as supporting evidence, not as a date.
- **Expected line on the timeline.** Data-viz labels it "what other cities predict"; forensic shows the donors add nothing. **Recommendation:** label it "expected from its growth and seasons", drawn for 2012–2018 only.
- **Coarse underlay in no-data regions.** The polish pass added it; data-viz says it reads as dimmed light at city zoom. **Recommendation:** keep it in the coast view only.

## Follow-up (not this page)

After dumsor, Ghana's cities became West Africa's fastest-brightening. Accra grew ×3.0 from 2016 to 2025 against ×1.7–1.9 for the others, and Kumasi ×3.5, in the years Ghana contracted surplus generation. Test it against Energy Commission consumption and GRIDCo generation, and check NOAA-20/Suomi NPP drift for a Collection 2 step change. *(journalist F)*
