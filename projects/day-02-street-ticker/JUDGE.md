---
verdict: PASS
tree: deb88de0201a0dcc790150766d630f854f41fa3e
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (6 verified, 27 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | PASS | 0 must-fix, 17 should-fix |
| Copy | PASS | 0 must-fix, no overclaims, 12 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 100/100/100/100 (3 runs), LCP 1.1 s, CLS 0, TBT 50–60 ms; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken |

## Failures to fix

- None. The previous run's must-fix (two-decimal board ranges that seemed to meet the end's range without a joint marker: E9 against E5, FY1 against SR2) is fixed: bounds are stored finer, a range that is not joint gets a third decimal where two would meet the end's (E9 9.052–9.350% against E5 9.353–9.706%; FY1 2.023–2.380% against SR2 1.398–2.021%; the E9, FY1 and DH3 result pages likewise), and the caption says ranges are compared before rounding.

## Should fix (not blocking)

- Design: table and tape links show no visible underline; "By region" summaries lack a disclosure marker; E8 line drawn over the Mare Street line; E5 page buries its 3 break-away streets in the A-to-Z list; "lines" vs "streets" counts on district pages; "gap of 6.1 points" reads as 6.0 from the rounded rates; non-adjacent joint rows (E9 not joint, SE22 joint) explained only in the caption; "(1 districts in all)"; flats break-away line has no table; column alignment across boards; no annotation on the main chart; band and parent-line encoding differ across pages; capital "Joint" after a colon; lede "a house in E5"; next-day card alignment; hero second-line weight; heavy result pages.
- Copy: no inflation note beside the £25,000 to £71,000 TS1 figures; that sentence lacks "on its district's index"; tweet 1 pairs the house ranking with the all-homes pair count; street-lines-lean-on-district caveat only in methods; tweet 5 answers one of its two questions; "Two checks" lists three; "the leaders" covers both ends; "(1 districts in all)"; break-away table headers; tape "best" label; hook ends on "theirs"; card "almost every street".

## Cannot verify

- None.
