---
verdict: FAIL
tree: 3ae25f61c2b16c4f8b542350985591e8ce687d2d
date: 2026-12-05
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 3ae25f61 = this tree): 1 verified this run, 30 reused. Cost $2.79 (plus $2.60 for the interrupted run of 2026-12-04, verdict ERROR). |
| Design | FAIL | 1 must-fix, 8 should-fix (screens at 375 and 1440 px from pnpm dev at 3ae0018, hero, portrait, live page) |
| Copy | FAIL | 1 must-fix (factual error in a chart note), 5 should-fix; headline, hook, caveats and overclaims PASS |
| Performance / a11y | PASS | /20/tether: LCP 1,060 / 1,066 / 1,060 ms vs 1,200 ms; Lighthouse performance 0.99-1.0, accessibility, best practices, SEO 1.0; JS 152.8 KB of 210 KB; axe 30/30; links: 0 broken, OG and card sizes pass for /20/tether. Not this project: ci:lighthouse fails on /20/street-ticker LCP (1,216 ms), and ci:links stopped at its 2,000-page cap on street-ticker's lookup links (0 broken). |

## Failures to fix

- **Design, rubric 4 (contrast):** chart 3's dashed British Virgin Islands line is drawn in `--k-grey`, about 1.6:1 on paper, under the 3:1 for graphics a reader must see; the text relies on its June 2024 jump and its drop in March 2025. Fix: draw it in `--k-muted` (4.6:1) at 1.5 px, keeping the dash.
- **Copy, rubric 1 (factual error), story.tsx line 196 (bar race note):** "Tether's bills appear to sit in the British Virgin Islands line, so they are taken out of it there" says all of Tether's bills were removed, but the method removes only the line's rise above its May 2024 level, capped at Tether's bills (about $49.5bn in June 2024, not $80.9bn). Fix: "…so the line's rise above its May 2024 level (at most Tether's bills) is taken out of it there".

Should-fix items (not required to pass). Design: the bracket says "$18.5bn gap" while its end labels ($122.8bn, $104.4bn) give $18.4bn; "Tether moves to El Salvador" marks the March 2025 jump, not the January move; the dumbbell's dashed "Tether, Sep 2026" rule runs into value labels (no digit hidden); the "Jun 2021 / Sep 2026" key sits between the Cayman and Tether rows; chart 3's x ticks "Dec '24" and "Sep '26" crowd at 375 px; check the race under reduced motion; the back link is 17 px tall; the cards say "every country's T-bills" without the one-company caveat. Copy: tweet 1 lacks the "each a sum of many holders" caveat; "largely stand for funds and custodians" has no claim or source; tweet 5 needs tweet 4 for context; tweet 4 wording ("held from", "unnamed Latin American holders"); tweet 6 is near 280 characters.

## Cannot verify
- None.
