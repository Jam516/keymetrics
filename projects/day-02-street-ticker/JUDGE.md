---
verdict: FAIL
tree: 1ef2405b07c2d3bec6663b4c432788980688e4eb
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (4 verified, 29 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | FAIL | 1 must-fix (rubric 4), 12 should-fix |
| Copy | PASS | 0 must-fix, no overclaims, 9 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 100/100/100/100 (3 runs), LCP 1,061–1,062 ms, TBT 60–70 ms; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken |

## Failures to fix

- **Table and tape links have no visual cue (rubric 4).** District and street links in every board, the district page's street list and the landing tape render in the same ink as the text around them with no underline: computed `text-decoration-line: none` (a reset), so `street-ticker.css` `.st-table td a` and `.st-tape a` set only an underline colour that never shows. A reader cannot tell the names open pages. To pass: give them a resting underline (`text-decoration: underline`, offset about 2–3 px, a visible colour such as ink-2 or `--k-muted`) with hover and focus states, or a trailing arrow in muted ink. The CSS dates from Day 2 v1; earlier design reviews graded it should-fix.

## Should fix (not blocking)

- Design: no open/closed marker on "By region" and the flats break-away summary; the district page buries its 3 break-away streets; the result headline doesn't follow the after-inflation toggle; late-starting rows lack the district's same-years rate; joint rows out of rank order explained only in a long caption; regional captions "(1 districts in all)" and "4 districts in all" over 3 rows; hero and portrait lack the 16.2× vs 2.8× pair; Mare Street line over E8; flats caveat placement; "Next · Day 5/20" link (Days 3–4 not live); cramped footer at 375; possible real-terms annotation.
- Copy: inflation caveat at the point of claim; the street finding's model caveat at the point of claim; tweet 5 half-answers its question; "a house in E5"; "a low starting price inflates any later rise"; "to April 2026" vs January–April average; shrinkage missing in the method paragraph; tweet 1 doesn't say top and bottom; flats caveat beside the tweet 3 figures.

## Cannot verify

- None.
