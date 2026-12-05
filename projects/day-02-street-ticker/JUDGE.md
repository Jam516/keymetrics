---
verdict: FAIL
tree: 59da3f3dffa3b6be9bf9495be10089cb8f6a8f4f
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (6 verified, 27 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | PASS | 0 must-fix, 19 should-fix |
| Copy | FAIL | 1 must-fix (rubric 1), 14 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 100/100/100/100 (3 runs), LCP 1,062–1,064 ms, TBT 40–60 ms; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken |

## Failures to fix

- **Methods paragraph misattributes the new-build sensitivity (rubric 1).** story.tsx, "How the numbers are made", 4th paragraph: "Pairs whose first sale was a new build are left out: new homes sell at a premium, which would understate growth. Keeping them would put all houses at 453.7% since 1995 instead of 479.0%." The 453.7% (claim newbuild-sensitivity) keeps both new-build first sales and the pairs that span a rebuild in their postcode; the page puts the whole difference on new-build first sales. To pass: "Keeping them, and the pairs that span a rebuild in their postcode, would put all houses at 453.7% since 1995 instead of 479.0%." The sentence predates this round's change (regional boards' Since 1995 column); earlier copy reviews passed it.

## Should fix (not blocking)

- Design: no chart for the street finding; district page buries its break-away streets in a long A-to-Z list; "from YYYY" rows lack the district's same-years rate; the same rise shown as ×, % and index; joint rows not adjacent (SE22 joint, E9 not) explained only in the caption; street-table gaps vs rounded rates; street-table headers; "Hackney" borough line label; dash style differs across charts; linear scale squashes TS1; faint link underlines; no marker on "By region"; "(1 districts in all)" and "4 districts in all" with 3 shown on regional boards; capital "Joint" after a colon; TS1 range rounding vs board; thin flats break-away line; next-day card alignment; social card spacing; y-axis "0".
- Copy: inflation caveat at the point of claim; tweet 1 doesn't say E5/TS1 are top and bottom and mixes scopes; tweet 5 half-answers its question; "almost every street" scope; "home held fixed"; TS1 typical-house conditional; "the leaders" for both ends; "Two checks" lists three; TS1 point at its range's edge; tape ties unmarked; breakaway caption; mechanism sentences unsupported; hook length; sampled verification not mentioned on the page.

## Cannot verify

- None.
