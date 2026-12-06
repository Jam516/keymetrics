---
verdict: PASS
tree: 99a4f032a3f8f6fca07fb83eb85b66c69a5897eb
mode: rerun
base: 69ada1c14815e5d24b7d1c95dbffa291ff522a35
date: 2026-12-06
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

Re-run after the one-thing redesign: headline, a short first-person description, the bar-chart race only, a Methodology button and source row, and the Methodology dialog. The prose sections and the Latin America line chart are gone, and the thread is cut to four tweets. The diff is large, so the reviewers saw fresh full-page screenshots at 375 and 1440 px (with the dialog open), og, hero and portrait, and the diff.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 20 of 20 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 99a4f032 = this tree): 1 verified, 19 reused. Cost $2.95. |
| Design | PASS | 0 must-fix. Should-fix: the chart starts below the fold at 375x812 (7-line headline plus 9-line description); the Circle note says "slim grey bar" but the bar is dark ink-2 and bold; the BVI sentence in the dialog lost its reason; the annotation wraps to 3 lines at 375 px; the credit row omits Circle. Unchanged content: the Sources list still carries the May 2026 press release and June 2024 survey, which the page no longer uses. |
| Copy | PASS | 0 must-fix. Headline, hook, tweet 1 standing alone, caveats (dialog and tweet 4) and the hedging of the Latin America reading all pass. Should-fix: tweet 3 "close, but not proof" and "matched 76% to 87%" (use the dialog's "a match in size, not proof"); "unnamed Latin American holders" reads as people; the one-company-versus-many-holders caveat no longer sits by the chart. |
| Performance / a11y | PASS | Lighthouse mobile LCP for /20/tether 1,099 ms median (budget 1,200 ms), performance 0.94 to 1, accessibility 1, lhci exit 0. ci:budget 156 KB of 210 KB; ci:a11y 29 passed, ci:visual 26 passed, ci:links 18 passed. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None (the previous judge listed no failures).
