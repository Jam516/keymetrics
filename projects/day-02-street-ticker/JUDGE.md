---
verdict: PASS
tree: 4aa3db393b6c5553767f2c9e68ac0294a19396da
mode: rerun
base: cbd73e604d29b385caa9d11419b752c9eb449256
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney's E5 and 2.8 times in Middlesbrough's TS1

Re-run after the series restyle (keymetrics.world look, no skins, the terminal styling removed from street-ticker.css) and the new social cards (E5 and TS1 index lines in front of a fan of the 2,136 districts' yearly rates). Reviewers saw full fresh screenshots of the landing, district and street pages at 375 and 1440 px, og, hero and portrait, and the live pages.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 4aa3db39 = this tree): 5 verified (data-row samples), 28 reused. Cost $4.94. |
| Design | PASS | 0 must-fix. Smallest text 12 px at 375 px, no horizontal scroll, toggles 44 px, card lines labelled. Should-fix: placeholder cut to "Postcode or distric" at 375 px; card labels E5/TS1 about 11 px at feed size; fan reads as a solid wedge (lower opacity or thin it); "+" marker sits low on wrapped summaries; E5's card line ends on the partial-2026 downtick; empty band under the portrait title. |
| Copy | PASS | 0 must-fix. card.alt checked against data/public: E5 ends at 16.2 times, TS1 at 2.8 times, 2,136 house districts. Should-fix: say "ends at 16.2 times" (it peaks at 16.6); say the fan lines are constant-rate paths; tweet 5 is method-heavy. |
| Performance / a11y | PASS | Lighthouse mobile LCP 1,064 ms median (budget 1,200 ms), ci:budget within budget, ci:a11y 29 passed, ci:links 18 passed (OG tags and card sizes). |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None.
