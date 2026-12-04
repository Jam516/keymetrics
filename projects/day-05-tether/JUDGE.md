---
verdict: FAIL
tree: 26f494b3a5990bcbb287c511f3b92cc39c21c142
date: 2026-12-04
---

# JUDGE: Among foreign holders of US Treasury bills, only the Cayman Islands has more than Tether’s $122.8 billion

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 29 of 29 claims verified, 0 unclaimed (FACTCHECK.md verdict: PASS, run on this tree at 112dd5d) |
| Design | FAIL | 1 must-fix, 7 should-fix (screens at 375 and 1440 px, hero, portrait) |
| Copy | FAIL | 2 overclaims |
| Performance / a11y | FAIL | /20/tether LCP median 1,219 ms (runs 1,224 / 1,224 / 1,219) vs 1,200 ms target; Lighthouse performance 0.98, accessibility 1.0, best practices 1.0, SEO 1.0 (medians); JS 152.1 KB of 210 KB budget; axe pass; OG tags and card sizes pass |

## Failures to fix

- **Design, must fix: line chart x-axis at 375 px** ("Since Mar 2025…"). Ticks sit at December quarter-ends but read "'21"…"'25" at 375 px, so the Mar 2025 jump (x≈208) appears to sit in 2024 ('24 at x=195, '25 at x=245), contradicting the title. Label them "Dec '21"…"Dec '25" (or every other year), or move ticks to March quarter-ends.
- **Copy, overclaim 1: "confirms".** story.tsx ("The Treasury’s own annual survey, which does name every country, confirms it") and tweet 5/7. The survey shows $88bn in El Salvador and does not name Tether; it supports, not confirms. Use "points the same way" / "fits".
- **Copy, overclaim 2: inference stated as fact.** project.json `hook` ("the Treasury’s own data already counts most of it, unnamed, under Latin America"), story.tsx ("The bigger finding is that Tether is already in the Treasury’s table…") and tweet 4/7. The 76–87% figure is a size match, not proof of identity. Use "appears to".
- **Performance: LCP 1,219 ms median on /20/tether**, 19 ms over the 1,200 ms target (LCP equals FCP, so it is first text paint). Trim render-blocking CSS/fonts or above-the-fold work until the median is under 1,200 ms.

Should fix (not gating), from the reviewers: Circle described as "grey" but drawn ink-2 and given rank 14; ~80 px empty band under the ranked bars; duplicate rope rule after the hero band; dumbbell "Passed" header missing at 375 px; "$150bn" label crowding the subtitle at 375 px; "Latin Am. $104.4bn" end label overflowing the column at 1440 px; lead chart title near-repeats the h1; thread is 7 tweets (brief 4–6) with no caveat tweet; tweet 6/7 lacks a date; tweet 3/7 implies Japan fell to $32.4bn before Tether passed it; "like for like" should say "on maturity".

Outside this project (not counted here): ci:links reports 157 broken /20/street-ticker result links and LCP fails on /20 and /20/street-ticker; Day 2 data is being rebuilt.

## Cannot verify

- None
