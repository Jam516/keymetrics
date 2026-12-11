---
verdict: PASS
tree: 81f28991ad3aa53c76f90b3eab12d8b344cda1df
mode: rerun
base: a630b5a58892eeb2368c9a131ea5482ebcf9c4e1
date: 2026-12-11
---

# JUDGE: Postcode Price League

Re-run after one hook edit (commit 62906a5). "like E5" is dropped, so the hook now reads "I ranked 2,136 postcodes (the first half of a full postcode) in England and Wales by how fast…", which matches THREAD.md tweet 1. Nothing else changed. Design and copy were reviewed by independent subagents (data-viz-designer and editor, review mode). They were given only the diff, the screenshots (`.judge/screens/hook-tighten-2026-12-11/` and `should-fixes-2026-12-11/`), the assets and the previous must-fixes.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | All 17 claims pass: 12 claims plus 5 seeded data-row samples, with 0 unclaimed. FACTCHECK.md says verdict: PASS, and its tree 81f28991 matches this tree. 5 verified, 12 reused. Cost $6.04. |
| Design | PASS | 0 must-fix. The hook runs to 9 lines at 375, and the lookup still sits above the fold. No legibility change. Dropping "like E5" removes the earlier repeat of E5. Optional should-fix: the gloss in brackets slows the first clause a little. |
| Copy | PASS | 0 must-fix, no overclaim. Every number in the hook matches a claim. The anchor follows the vocabulary rule and matches tweet 1. Should-fix: "how fast … rose" introduces multiples; "how much" would match them. Unchanged content: tweet 1 is 267 characters, over the editor's 200 ideal. |
| Performance / a11y | PASS | Lighthouse mobile /trends/street-ticker: performance 0.99, 0.98 and 1.0. LCP 911 ms median against a 1,200 ms budget. Accessibility 1.0. All lhci assertions passed on 6 URLs. ci:budget 156 KB of 210 KB. ci:a11y 29 passed. ci:links 18 passed (85 internal URLs, 0 broken). |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None were open (previous verdict PASS, 0 must-fix).
