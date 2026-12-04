---
verdict: FAIL
tree: c72e5a2a6924d48564bb7bfa9c536bd7b233170f
date: 2026-12-04
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims verified, 0 unclaimed (FACTCHECK.md verdict: PASS, claude-opus-5-5, $8.14, tree c72e5a2a = this tree; reused) |
| Design | PASS | 0 must-fix, 9 should-fix (screens at 375 and 1440 px from dev server :3114 at fc0eba6, hero, portrait, live page) |
| Copy | FAIL | 1 overclaim (the only must-fix), 4 should-fix |
| Performance / a11y | PASS | /20/tether LCP median 946 ms (runs 946 / 954 / 943) vs 1,200 ms; Lighthouse performance 0.99, accessibility 1.0, best practices 1.0, SEO 1.0 (medians of 3); JS 152.2 KB of 210 KB; axe 26/26; links 0 broken, OG tags and card sizes pass (11/11). Built in a temporary worktree at b16c49f (same project content) with projects/day-02-street-ticker removed (Day 2’s committed state doesn’t typecheck). Not this project: /kit’s performance median was 0.93 (runs 1.0 / 0.93 / 0.93, TBT 74–336 ms on a busy machine), so `pnpm ci:lighthouse` exited 1 on /kit alone. |

## Failures to fix

- **Copy, overclaim (rubric 2): the line chart’s title says the Latin American line “has run just under Tether’s bills”** (story.tsx line 322). Claims `latam-unlisted-share-range` and `latam-unlisted-gap-2026-09` put it at 76% to 87% of Tether’s bills, $18.5bn short in Sep 2026, and the body itself says “The match is not perfect”. Fix: state the range, e.g. “Since Mar 2025, an unnamed Latin American line in the Treasury’s data has equalled 76% to 87% of Tether’s bills”, with the percentages computed from the data, then `pnpm check 5` and `/judge 5` again.

Should-fix items (not required to pass). Design: race label truncates to “Cayman Islan…” in the Q3 2026 frame at 375 px (fixed label width or “Cayman Is.”); dot chart arrowhead and end dot cover the ring on small changes (Bermuda, Canada, Hong Kong, France, Saudi Arabia); “Passed” column header reads ambiguously over “not yet” (“Tether passed in”); line chart “$18.5bn gap” label crowds the Tether peak, and no first x tick (Jun ’21); the El Salvador marker sits where the Latin Am. and BVI lines meet (anchor on Mar 2025, rule at Jan 2025); pull quote runs ~13 lines at 375 px; card source line doesn’t say bills; footer links tight as tap targets; ~600 px of empty page under the footer at 1440 px. Copy: “every country” is every country TIC Table 3 names (say so in title or hook); the sentence that Cayman, Ireland, Luxembourg and Belgium “largely stand for funds and custodians” has no claim or source; thread puts method (2/6) before the second finding (4/6); tweet 1 drops the many-holders caveat until 6/6.

## Cannot verify
- None.
