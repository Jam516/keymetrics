---
verdict: FAIL
tree: 6a18c76b3d165945b2027e8e0a3a29c763aa2957
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | FAIL | 28 of 33 claims PASS (28 project claims plus 5 sampled data rows, all 5 PASS), 0 FAIL, 5 CANNOT VERIFY, 0 unclaimed (FACTCHECK.md verdict: FAIL, tree 6a18c76b = this tree): 21 verified this run, 12 reused. Checks: $2.88 + $10.49 + $15.81 |
| Design | FAIL | 4 must-fix, 8 should-fix (screens of the landing page, E5 district and E8 Mare Street at 375 and 1440 px from pnpm dev, hero, portrait, live pages) |
| Copy | FAIL | headline and hook PASS; caveats and overclaims FAIL; 3 must-fix, 9 should-fix |
| Performance / a11y | PASS | /20/street-ticker: LCP 1,060 / 1,064 / 1,062 ms vs 1,200 ms; Lighthouse 1.0 in all four categories; JS 152.9 KB of 210 KB; axe 30/30; visual 28/28; links 375 URLs, 0 broken, OG tags and card sizes pass. (A first Lighthouse run on a busy machine gave 2.5-3.1 s on every page including /20; the re-run is above.) |

## Failures to fix

- **Numbers, CANNOT VERIFY (5):** moves-with-district, breakaway-counts, neighbour-separation, band-calibration and holdout-errors depend on the street model (shrinkage prior, noise model, band scale k, split seeds), which the derivations do not specify fully enough for an independent rebuild. To pass: write each derivation so a stranger can refit the street model (prior variances, noise model, band scale and split rule), or take the claims off the page, or Kofi accepts them with a reason.
- **Design, rubric 3, street result pages (e.g. E8 Mare Street) at 375 px:** the line chart's end labels are pushed out of order, so "Street 1,197" sits by Hackney's end dot and "E8 1,210" by the street's. Fix in LineChart's label collision (keep label order equal to end-value order, or add leaders).
- **Design, rubric 3, leaderboards (landing and every result page):** the "#" column mixes "=1" into ordinal ranks (1, =1, =1, 4, =1; TS26 3 and TS3 =1 at the same 3.7%). Keep a plain rank and mark the tie with the leader in its own column or marker.
- **Design, rubric 3, "furthest ahead / behind" boards:** bounds print as "0.0 to 1.1" and "−2.4 to −0.0" for streets presented as clearly ahead or behind. Show two decimals when a bound is under 0.05; never "−0.0".
- **Design and copy, rubric 2, the feed line:** "Your street almost certainly moved with its district" (story lede, card.after, hero and portrait, THREAD tweet, hook "move with theirs", share.ts, result.tsx "the rest move with it") says more than the claim, which is that the data cannot tell the street apart from its district (and street lines are shrunk toward it). Reword to "can't be told apart from its district" everywhere, then re-run pnpm assets.
- **Copy, rubric 2, card.alt:** "the best and worst of 2,136 postcode districts": E5 is joint first with three others and TS1 joint last with two. Say "joint top and joint bottom".
- **Copy, rubric 1, story.tsx chart subtitle:** "Shaded: each district's 80% range", but only E5 has a band. Say "Shaded: E5's 80% range".

Should-fix items (not required to pass). Design: pin a district's breakaway streets above its A-Z street list; "124 street lines" vs "89 streets" wording; the region accordions have no disclosure marker; whole-row tap targets in tables; style the no-match state as a result; empty lower third of the portrait; a rule between a result and the landing story below it; the E5 header wraps at 375 px. Copy: a flats caveat in tweet 3; "is now worth about" is a model estimate (and £1,136,000 is falsely precise); "rests on thousands of resales" (E8 has 1,095, minimum 300); "derelict or clearance-era" needs "often"; the thread has 7 tweets (target 4-6) and "consumer prices rose 109.4%" lacks its comparison; "since 1995: Joint first" capital; round "1,097%" street headlines; the street table caption says "first repeat sale"; tweet 1 could say "top and bottom".

The regional boards show 3 rows each without the "Since 1995" column (commit 67dcb05, for LCP); Kofi has not confirmed that trim yet.

## Cannot verify
- moves-with-district, breakaway-counts, neighbour-separation, band-calibration, holdout-errors: see above. Not accepted by Kofi.
