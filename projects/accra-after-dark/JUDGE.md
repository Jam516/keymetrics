---
verdict: PASS
tree: 4f53c0bcfd582d9cf98bdb0cd678fa9ac2a0c8e8
mode: rerun
base: 55e9ac78ac7fa5dbf26683d7829d71f140b44335
date: 2026-12-14
---

# JUDGE: Accra After Dark

A re-run after the three design should-fixes from the last judge were applied:
- a label on the dip in the social cards;
- a taller phone sheet peek;
- no dead band between the hook and the map.

Two independent subagents graded the diff since 55e9ac7 in review mode, with the severity rubric and re-run scope. They were data-viz-designer and editor, and neither had seen analysis/, AIM.md, CREW.md or the previous JUDGE.md.

Both passed it, and both raised the same should-fix: the dip label could be read as the gap below the expected line (−30%) rather than the drop from July 2014 (−27%). That fix was applied after their review and is described below.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 34 of 34 PASS (4 verified, 30 reused), 0 unclaimed. FACTCHECK.md verdict: PASS, tree 4f53c0bc matches this tree. An earlier run in this round failed one sample (details below); the fix is in 4fe0dda. Spend this round: $9.57. Project total: $47.66. |
| Design | PASS | 0 must-fix. All three changes check out at 375 and 1440 px, at the top and when scrolled, with hit-tests (details below). Should-fixes it raised, applied after its review: the label's meaning and the label's size. |
| Copy | PASS | 0 must-fix and no overclaim. The label is drawn from summary.json accra_yoy_deepest (−26.59, 2015-07), the same figure as claim accra-yoy-deepest. Title, hook, card text and thread 1/6 were re-checked unchanged, all PASS. Should-fixes it raised, applied after its review: the label states its comparison; the alt says the line runs 2012 to 2018; the month line is 0.7 of the label size. |
| Performance / a11y | PASS | Lighthouse mobile on /trends/accra-after-dark: performance 1.0/1.0/0.99, LCP 1,061–1,128 ms, TBT 30–110 ms, CLS 0. ci:budget 164.6 KB of 210 KB. ci:a11y 30 passed. ci:links 20 passed. ci:visual /kit/maps and /kit/share pass, with the /kit/maps @375 baseline updated for the taller peek (25dbf07). Production build with STREET_TICKER_DATA_URL unset. |

**Numbers.** The sample that failed was Okaikwei North, which the district overlay showed as −22% for −22.54%. The cause was double rounding. build.py wrote the overlay values to one decimal, giving −22.5, and JavaScript's Math.round(−22.5) gives −22. Commit 4fe0dda fixes both ends. build.py now writes two decimals, and the kit's formatPct rounds halves away from zero. The fix also corrects Accra Metropolis, which showed −8% for −8.53%. Both values were confirmed on the rendered page (−23%, −9%).

**Design.** The designer checked each of the three changes:
- The dip label sits clear of the line in all three card sizes.
- On a phone, the "Dumsor" heading shows above the sheet's edge.
- The map slides up under the description. The description overlaps only the map's solid band. The fly-to buttons stay clickable at every scroll position, and the sticky site header stays on top.

## Changes made after the reviewers' pass

The reviewers did not see these. Each was taken from their own should-fix list or verified independently.
- **Card label** (eb64140), from both reviewers.
  - The second line reads "July 2015 vs 2014".
  - The label is larger at feed size. The font is the clamp of 28 px, 0.075 × line width and 0.14 × chart height, capped at 60 px. The cap keeps the portrait label clear of the 2015–16 shaded rebound; this was checked in the regenerated og, hero and portrait images.
  - The card alt says "labelled −27%, July 2015 vs 2014" and "a line of its night light from 2012 to 2018".
- **District rounding** (4fe0dda). This one-line build.py change plus the kit formatPct change were verified by the fact-check run above.

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None. The previous judge passed with no failures to fix.

## Should-fix left open (unchanged content, not graded)
- On this dark page the site's nav pill is 72% opaque, with no blur behind it. When the page scrolls, the hook text shows through behind "Home Projects Writing". This is the site header, not this diff; any fix belongs in the kit's dark-theme switch.
- At 375 px the second step's text is cut mid-line at the sheet's edge. A short fade to the page colour would make the cut look intended.
