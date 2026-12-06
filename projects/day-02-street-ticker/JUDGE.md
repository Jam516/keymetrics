---
verdict: FAIL
tree: 783437898147108911461f8fd93c09d9f394cde6
mode: rerun
base: d9b405c41e3332802a11a98e403512642d20bcfa
date: 2026-12-06
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

Re-run after the one-thing redesign and its trims: the Methodology dialog cut to about half (street-model and holdout detail moved to a link to the code), seven unused claims dropped, and district pages folding their A–Z street table behind a closed details. The diff is large, so the reviewers saw fresh full-page screenshots of the landing, E5 district (street list closed and open) and E5 Woodmill Road pages at 375 and 1440 px with the dialog open, og, hero and portrait, the diff and the live pages.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 17 of 17 claims PASS (12 claims plus 5 data-row samples), 0 unclaimed (FACTCHECK.md verdict: PASS, tree 78343789 = this tree): 7 verified, 10 reused. Cost $5.29. |
| Design | FAIL | 1 must-fix (rubric 1, the ranking rule below). Should-fix: the GitHub code link 404s until the project is on master; no CPI source when "After inflation" is on; worst tables don't say # counts from the bottom; "best/worst" is a value judgement ("fastest/slowest"); the joint-first wording is looser than the rule; the three-decimals caveat is hard to read; "Streets in E5 (89)" against 124 price lines; h3 inside summary; "likely" in the range note is vague. Unchanged content: the rebased street chart's y-axis starts at 0; card lines end on the partial-2026 dip. |
| Copy | FAIL | 2 must-fix (rubric 1, below). Should-fix: restore "no clear evidence of a difference, not an identical path" for the 264,404 line; say street ranges were tuned on held-back sales; tweet 2's flats line lost its "less certain" note; the three-decimals caveat; a no-forecast line by result stats; streets versus lines count. |
| Performance / a11y | PASS | Lighthouse mobile LCP for /20/street-ticker 912 ms median (budget 1,200 ms), performance 0.99 to 1, accessibility 1, lhci exit 0. ci:budget within 210 KB, ci:a11y 29 passed, ci:visual 26 passed, ci:links 18 passed. |

## Failures to fix
- Methodology dialog (story.tsx methodology()): "A district is ranked once it has 300 repeat sales of that kind of home" is wrong as a rule; it also needs at least 30 first sold before 2002 and 30 resold since 2016 (claim districts-ranked). State all three conditions. (Rubric 1; design and copy.)
- District page street table caption (result.tsx StreetTable): "or since the street's first repeat sale, if later" is wrong for streets first sold 1996 to 2001, whose figure runs from 1995 (claim page-figures). Restore "if that was after 2001". (Rubric 1; copy.)

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None (the previous judge listed no failures).
