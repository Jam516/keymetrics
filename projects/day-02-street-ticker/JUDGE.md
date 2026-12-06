---
verdict: PASS
tree: 57b7af034aad69f55b9f12d2a3c54f599c8f6e80
mode: rerun
base: 163295bf0c3fe7d849ce3daadfb833742e2e4669
date: 2026-12-06
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

Re-run after the fixes for the last judge's two must-fixes: the Methodology dialog now states all three ranking conditions, and the district street table caption says a street's figure starts at its first repeat sale only if that was after 2001. Reviewers saw fresh screenshots of the landing and E5 district pages at 375 and 1440 px (dialog open, street list closed and open), the diff and the live pages.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 17 of 17 claims PASS (12 claims plus 5 data-row samples), 0 unclaimed (FACTCHECK.md verdict: PASS, tree 57b7af03 = this tree): 5 verified, 12 reused. Cost $6.99. |
| Design | PASS | 0 must-fix; both previous must-fixes FIXED, rendering cleanly at 375 and 1440 px. Should-fix: split the ranking sentence (three conditions plus two counts); "first repeat sale" could read as the first resale. The previous judge's should-fixes stand (GitHub code link 404s until the project is on master, CPI source when "After inflation" is on, "# from bottom", fastest/slowest wording, streets versus price lines count, h3 inside summary). |
| Copy | PASS | 0 must-fix; both previous must-fixes FIXED. Should-fix: "at least ... with at least" repeats; "30 or more" reads plainer. |
| Performance / a11y | PASS | Lighthouse mobile LCP for /20/street-ticker 912 ms median (budget 1,200 ms), lhci exit 0; ci:budget, ci:a11y 29, ci:visual 26 and ci:links 18 passed on this phase's build. The fixes are two copy lines. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- Methodology dialog ranking rule omitted the 30-before-2002 and 30-since-2016 conditions: FIXED (design and copy).
- District street table caption "if later" wrong for 1996 to 2001 first sales: FIXED (design and copy).
