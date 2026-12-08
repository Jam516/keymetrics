---
verdict: PASS
tree: d007e4931bd25e6d2f96ceb85f3d3dd4ade269e0
mode: rerun
base: 38d5e1e2505fb8bbde07d0d0b6bcdfd038334da3
date: 2026-12-06
---

# JUDGE: House Prices by Street

Re-run after the 0xTrends reframe. The folder moved from projects/day-02-street-ticker to projects/street-ticker, and the base was found with `node kit/cli/tree.mjs street-ticker --judge-base`, which locates it by JUDGE.md's content, so the rename commit does not hide anything. What changed:
- the short title "House Prices by Street" (England and Wales data, so not "UK");
- the E5/TS1 finding moved into the hook;
- the back row "← 0xTrends · 6 December 2026";
- the cards' head "0xTrends · 6 December 2026";
- result-page links now under /trends;
- the thread's sign-off is now "0xTrends: <link>".

The reviewers saw fresh full-page screenshots of the landing page and the E5 district page at 375 and 1440 px, og, hero and portrait, and the rename-aware diff.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 17 of 17 claims PASS (12 claims plus 5 seeded data-row samples), 0 unclaimed, 64 pages rendered (FACTCHECK.md verdict: PASS, tree d007e493 = this tree): 5 verified, 12 reused. Cost $6.43. |
| Design | PASS | 0 must-fix. Hook figures match the tables and the E5 page (1,623 = +1,523% = 16.2×); back row and cards correct; result-page links fine. Should-fix: the short title and "How has your street done since 1995?" now compete as two headlines (drop the question to the section-heading size); "2,136 districts ... house prices" is the houses-only count; result pages never show the trend's name; hero title could be larger. Unchanged content: card fan is smoothed curves beside real index paths; mixed precision in the 80% ranges; × on the landing page vs % on the result page; secondary lines near 12 px and wrapping at 375; result-chart end labels wrap at 375. |
| Copy | PASS | 0 must-fix, no overclaim. Title 4 words, no number, no "UK"; hook states the finding with its claims (2,136; 16.2×; 2.8×; 2.1× CPI) and its inflation caveat; tweet 1 stands alone; caveats where needed. Should-fix: sign-off "0xTrends: House Prices by Street"; THREAD.md heading still the old long title; hero has no numbers or years; optional "House Prices by Postcode". Unchanged content: card.after lacks "before inflation"; E5 nominal headline lacks "(before inflation)"; "clearly ahead/behind" rests on 80% ranges; tweet 2 gives no place for E8. |
| Performance / a11y | PASS | Lighthouse mobile LCP for /trends/street-ticker 941 ms median (budget 1,200 ms), lhci exit 0 on 6 URLs. ci:budget 156 KB of 210 KB (landing and result pages); ci:a11y 29 passed, ci:visual 26 passed, ci:links 18 passed. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None (the previous judge listed no failures).
