---
verdict: FAIL
tree: 7cca8dd0eb83e4fb16b3552afe941ede73d21a89
mode: rerun
base: b3d39f0826125519d2106d777fd7093f6ecf7604
date: 2026-12-05
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

Re-run after the series restyle (keymetrics.world look, no skins) and the new social cards (one frame around a bump chart drawn from race_bills.json). Reviewers saw full fresh screenshots at 375 and 1440 px, og, hero and portrait, and the live page. One fix round was allowed: the first pass found one must-fix, it was fixed once (0138382), and the second pass found the fix incomplete.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 7cca8dd0 = this tree): 0 verified, 31 reused. Cost $0. |
| Design | FAIL | 1 must-fix (rubric 4), see below. Pass 1 should-fix: card alt opens without the title; grey lines cut flat at the card's bottom edge; grey weave dense on the portrait; "T-bills" breaks at the hyphen at 1440 px; site header pills 28 px and the back link 20 px tall (kit). |
| Copy | PASS | 0 must-fix. card.alt checked against race_bills.json: 14th in Jun 2021, 13 countries above, 2nd by Sep 2026, only the Cayman Islands ahead. Should-fix: "holders" in the alt (THREAD.md avoids it), "rises" hides the 2022 setback, alt.txt could open with the headline. |
| Performance / a11y | PASS | Lighthouse mobile LCP 1,147 ms median (budget 1,200 ms; 1,122 / 1,147 / 1,153), ci:budget within budget, ci:a11y 29 passed, ci:links 18 passed (OG tags and card sizes). |

## Failures to fix
- Design, rubric 4 (overlap that hides text): third chart ("Since Mar 2025, an unnamed Latin American line ..."), x-axis between 481 px and about 570 px viewport. The kit hides minor ticks only under 480 px, and the right-hand label gutter leaves a 236 px plot at 500 px, so all five long labels (Dec 2021 ... Sep 2026, about 57 px each) overlap by 6–12 px. Fix in story.tsx: drop (not mark minor) ticks within 8 quarters of the last and keep every other year at all widths (Dec 2021, Dec 2023, Sep 2026); or raise the kit's hide-minor breakpoint and check /kit.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None from the last judge. This round's pass-1 must-fix ("Dec ’24" and "Sep ’26" overlapping at 375 px): FIXED BUT the fix causes a new must-fix (the overlap above, from 481 px).
