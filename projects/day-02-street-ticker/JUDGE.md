---
verdict: FAIL
tree: 885c3e75febdacfbc6b96e6dfa271e69c5911552
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (6 verified, 27 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | FAIL | 1 must-fix (rubric 3), 15 should-fix |
| Copy | PASS | 0 must-fix, 10 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 99–100/100/100/100 (3 runs), LCP 1,060–1,063 ms, TBT 56–115 ms, document 43,509 B; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken; visual 28/28 |

This run follows one fix round: tweet 1 "joint top and joint bottom"; methods "Two checks on the ends of the board, and one on the index itself"; the district's rate over a late-starting street's own span shown beside it (the model's excess already uses that span); "no clear gap" for "in line"; "Since 1995" kept on district boards at 375 px; then the street ticker rebased to a late line's own first year. The four earlier must-fixes cleared.

## Failures to fix

- **Design, rubric 3: late-starting street charts keep the 1995 = 100 axis.** On /20/street-ticker/e5-woodmill-road the street's line, placed on E5's 1995 = 100 scale from 2007, ends labelled "Street 1,004", while the ticker above reads "Index 196 (2007 = 100)". The subtitle says where the line starts, but the label still gives a value never measured on the street. To pass: for a street whose line starts after 1995, rebase every series in its chart (nominal and after inflation) to the street's first year, axis and subtitle "2007 = 100", x-axis from 2007; or at least replace the street's end label with "+96% since 2007".

## Should fix (not blocking)

- Design: pin the 3 E5 breakaways above the 124-row A–Z list (or collapse it); start year in the A-year cell; tighter column gaps at 375 ("9.5% no clear gap", "13.2× 10,692"); "Since 1995" header wraps in some boards only (fix column widths); street gap boards drop the district rate at 375; draw the street line above E8 on Mare Street; × vs % between pages; flats caveat at body size; regional vs national range precision; "best/worst" vs "fastest/slowest-rising"; portrait line break; Next card alignment (kit); link hit areas; heading wrap; "124 lines on 89 streets".
- Copy: caveat on tweet 4's "can't be told apart"; every separated neighbour pair straddles a district boundary; 6.1 vs 9.5 − 3.5; "before inflation" in hook and card; street model checked on a sample, at first use; "pairs whose first price was under 0.3 times"; tweet 3 "less validated"; "rose 16.2 times" ambiguity; TS1 range in tweet 2; tweet 1 length.

## Cannot verify

- None.
