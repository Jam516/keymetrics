---
verdict: PASS
tree: ae22d61e38b13f0f8e83b9219f0c76f2928a2ed5
mode: full
date: 2026-12-14
---

# JUDGE: Accra After Dark

First judge, in rounds. Round 1 (full) failed on design and copy. The fixes landed in commits 7dbd66c (kit: district overlay scoped to a step, prep in a worker, software-GL poster fallback, idle boot, focusable step panel) and 59c61aa (copy, overlay wiring, a 2013 outage row capped at what its source supports). Round 2 re-graded the round-1 must-fixes and the diff with independent subagents (data-viz-designer and editor, review mode). Neither had seen analysis/, AIM.md or CREW.md. Round 2's editor found one new must-fix (2023–24 cuts "mostly in the evening"), which was fixed and confirmed in round 3.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 34 of 34 PASS (29 claims plus 5 seeded data-row samples), 0 unclaimed. FACTCHECK.md verdict: PASS, tree ae22d61e matches this tree. The reviewer (claude-opus-5-5) re-derived every claim from NASA VNP46A2/A3/A4, VJ146A3, GHSL and geoBoundaries. One sampled outage row (gh-2013-peak, end Dec 2013) failed against its cited source; the end is now Apr 2013, marked approximate, and passes. Fact-check spend $38.10 across runs, one of which lost its result to a late reply (kit fix 813027e). |
| Design | PASS | 0 must-fix. Round-1 must-fixes all FIXED: district overlay only on "Who went dark" ("Show 2015", captioned "2015 vs the average of 2014 and 2016"); the 17% wording; urban-district scope; hook leads with the 27%. Fixed-dark page reads cleanly at 375 and 1440, no horizontal scroll, labels ≥12 px, one blue accent. Should-fix: at 375 the start sheet hides the next step's heading (peek ~20 px more); ~110 px dead band between hook and map at 1440; hero carries no number (a "−27% July 2015" label on the dip). Deferred by the author: card before/after pair (crew decision), map above the fold at 1440. |
| Copy | PASS | 0 must-fix. Round-1 M1–M7 all FIXED (hook leads with the finding; "Accra's deepest year-on-year drop since 2012" on card, alt and tweet 1; rotation sentence removed; "on the same nights"; "mostly urban district"; coast step says the coast view is a year; softer undercount caveat). Round-2 N1 FIXED: 2023–24 cuts now "where the hours were published, most fell in the evening or the daytime … it barely sees them" (7 of 8 dated events). Should-fix: make sure approximate outage ends (gh-2013-peak) read as approximate on the timeline; the hook could be more first-person. |
| Performance / a11y | PASS | Production build (STREET_TICKER_DATA_URL unset; the R2 prerender timeout predates this branch). Lighthouse mobile /trends/accra-after-dark: performance 1.0/0.99/0.99, LCP 1,061–1,253 ms, TBT 49–92 ms, CLS 0. ci:budget 164.6 KB of 210 KB. ci:a11y 30 passed. ci:links 86 internal URLs, 0 broken. ci:visual: /kit/maps and /kit/share baselines updated for this branch's additions (3efd1f2); /kit/live @375 and /kit/templates/lookup/remote @375/@1440 still differ (live data; remote fixture built without the R2 URL), not touched by this project. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- Round 1 design: overlay on every July 2015 frame; 17% contradiction; urban districts; hook sentence 1. All fixed.
- Round 1 copy: M1–M7. All fixed. Round 2 copy: N1. Fixed.
