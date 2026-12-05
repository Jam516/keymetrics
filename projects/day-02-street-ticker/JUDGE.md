---
verdict: FAIL
tree: fc604cf061bbd2c6835e5e2691ddd3ae77fa51cf
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (5 verified, 28 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | FAIL | 2 must-fix (rubric 3, rubric 2), 13 should-fix |
| Copy | FAIL | 2 must-fix (rubric 2), 9 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 100/100/100/100 (3 runs), LCP 1,060–1,061 ms, document 43,484 B; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken; visual 28/28 |

The scope fix from the last run (street finding scoped to streets measured since 1995) cleared. All four must-fixes below are in text or features present before this round.

## Failures to fix

- **Design, rubric 3: late-starting rows in the district A–Z street table.** Rows such as Big Hill (flats, from 2007, 4.5%) or Monteagle Way (from 2008, 4.4%) are marked "in line" next to E5 flats' printed 8.3% a year, because the comparison is with E5 over the same years, which the table does not show. To pass: show the district's same-years rate (a column at 1440, the sub-line at 375).
- **Design, rubric 2: "in line" on result pages** (street headline, chart title, aria-label, stat tile; district table "Against" column). The test is only that the 80% range of the gap includes zero. To pass: "no clear gap" in tiles and column; a headline such as "…; the data can’t tell it apart from E8", matched in title and aria-label.
- **Copy, rubric 2: THREAD.md tweet 1/6** "the top and bottom of 2,136 postcode districts": E5 is joint first (with E8, SE15, SE22) and TS1 joint last (with DL4, TS3). To pass: "joint top and joint bottom".
- **Copy, rubric 2: story.tsx methods** "Three checks on the ends of the board": the UK HPI spot check covers 12 single-district authorities, none at either end. To pass: "Two checks on the ends of the board, and one on the index itself", or move the HPI sentence next to the 0.93 correlation.

## Should fix (not blocking)

- Design: "gap of 6.1 points" vs rounded 9.5% and 3.5%; × vs % between landing and result pages; period wording on result pages; flats caveat at body size; E9 not joint first between joint rows; a chart for the street break-aways; Mare Street ticker repeats the stat row; "124 lines on 89 streets"; E5 A–Z list length at 375; portrait break and empty space, "before inflation" on cards; regional captions lack the 80% range line; Next card to Day 5; result pages repeat the national boards.
- Copy: street claim caveat ("no clear evidence of a difference") missing in card and tweet 4; "rose 16.2 times" ambiguity; 6.1 vs 6.0; new-build premium sentence unsourced; "Dropping sales at under 0.3 times…" should say pairs whose first price was low; refit-sample caveat sits after the street counts; tape bottom row shows TS26 (not joint last) rather than TS3; hook length; tweet 1 length.

## Cannot verify

- None.
