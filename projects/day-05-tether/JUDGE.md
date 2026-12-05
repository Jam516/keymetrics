---
verdict: PASS
tree: 0d101810d3f765a1afdae37f742ed7b2b25b826c
mode: rerun
base: 49afec2d86ae8aaf7276f1684bb218352dc4b0bf
date: 2026-12-05
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

Re-run after the fix for the last judge's one must-fix: the Latin America chart now shows the same three x ticks at every width (Dec 2021, Dec 2023, Sep 2026), and the card alt opens with the headline. Reviewers saw fresh full screenshots at 375 and 1440 px, og, hero and portrait, and measured the live page from 375 to 1440 px.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 0d101810 = this tree): 0 verified, 31 reused. Cost $0. |
| Design | PASS | 0 must-fix. Tick gaps measured from 375 to 1440 px: tightest 18.8 px at 375 px and 20.1 px at 481 px, 12 px labels, no horizontal scroll. Should-fix: no axis date near the March 2025 jump (the note and title carry it); the alt's "The picture:" bridge. |
| Copy | PASS | 0 must-fix. The alt checked against race_bills.json: ranks 14 to 2 with setbacks in 2022–23, only the Cayman Islands ahead at Sep 2026, 13 grey lines. Should-fix: "The picture:" reads like a stage direction; "country lines" is ambiguous on the card; tweet 1 could carry the many-holders-versus-one-company caveat (unchanged content). |
| Performance / a11y | PASS | Lighthouse mobile LCP for /20/tether 1,126 ms median (1,106 / 1,126 / 1,168; budget 1,200 ms), lhci exit 0. ci:budget, ci:a11y and ci:links passed this phase (unchanged by this fix). |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- Design, rubric 4: the third chart's x tick labels overlapping between 481 and about 570 px: FIXED.
