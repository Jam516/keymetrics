---
verdict: PASS
tree: db3243d39d6d838bf54f9025efcc774341f4e579
mode: rerun
base: 2ce635978bde969e3d9677c68166df8d24361304
date: 2026-12-06
---

# JUDGE: Tether Sovereignty

Re-run after the 0xTrends reframe. The folder moved from projects/day-05-tether to projects/tether, and the base was found with `node kit/cli/tree.mjs tether --judge-base`, which locates it by JUDGE.md's content, so the rename commit does not hide anything. What changed:
- the short title "Tether Sovereignty", with the finding moved into the hook (Kofi's wording);
- the back row "← 0xTrends · 6 December 2026";
- the cards' head "0xTrends · 6 December 2026";
- "Day 5 of 20" dropped from the alt text;
- the thread's sign-off is now "0xTrends: <link>".

The reviewers saw fresh full-page screenshots at 375 and 1440 px, og, hero and portrait, and the rename-aware diff.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 20 of 20 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree db3243d3 = this tree): 0 verified, 20 reused. Cost $0.00. |
| Design | PASS | 0 must-fix. Back row, title, hook and cards checked against the chart's Q3 2026 frame. Should-fix: the hook gives no date for $122.8 billion; the hook dropped the climb from 14th that the race shows; the cards now carry no number (kit-level: a direct label at the blue dot, Kofi's call); tie "Sovereignty" to the comparison in words. Unchanged content: "in the Treasury's own figures" can read as Tether's bills being in them; the † note sits above the bars at 375 px; empty band under the credit row; screenshots with JS run show the dialog closed. |
| Copy | PASS | 0 must-fix, no overclaim. Title 2 words, no number; hook states the finding with its claims ($122.8bn, 2nd, most of reserves = 64%); tweet 1 stands alone; caveats in the dialog and tweet 4. Should-fix: date the hook (September 2026); put the one-company-versus-many-holders caveat in the hook; sign-off "0xTrends: Tether Sovereignty"; THREAD.md heading still the old long title; alt describes the finding rather than the visible title; the cards no longer carry the finding. Unchanged content: the BVI adjustment period differs between the dialog (June to December 2024) and `methods` (June 2024 to February 2025), both true for the race's quarter-ends; the Q1 2025 annotation could add "a match in size, not proof". |
| Performance / a11y | PASS | Lighthouse mobile LCP for /trends/tether 1,060 ms median (budget 1,200 ms), lhci exit 0 on 6 URLs. ci:budget 156 KB of 210 KB; ci:a11y 29 passed, ci:visual 26 passed, ci:links 18 passed. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None (the previous judge listed no failures).
