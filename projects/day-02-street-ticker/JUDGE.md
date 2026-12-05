---
verdict: FAIL
tree: d2ee9da2b80a5a5097999b192bec933a0b9f4cea
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (5 verified, 28 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | FAIL | 1 must-fix (rubric 3), 14 should-fix |
| Copy | FAIL | 1 must-fix (rubric 3); no overclaims; 9 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 100/100/100/100 (3 runs), LCP 1.1 s, CLS 0, TBT 60–80 ms; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken |

## Failures to fix

- **Board ranges contradict the joint markers (rubric 3; both reviewers, independently).** The captions say each range is shown "to two decimals so a tie shows" and that joint first/last means the range overlaps the leader's. At two decimals E9 shows 9.05–9.35% against E5's 9.35–9.71% (houses, best board) and is not marked joint first; FY1 shows 2.02–2.38% against SR2's 1.40–2.02% (flats, worst board) and is not marked joint last. The published data (leaderboard.json, district-ranks.json) stores those endpoints equal at that precision too, so a reader applying the stated rule puts E9 and FY1 in the tie. To pass, either (a) store and show enough precision where an endpoint meets the leader's (e.g. a third decimal) so the rule is visible, or (b) reword the caption to state the rule exactly (compared before rounding; ranges that only meet at two decimals are not tied), or (c) count touching ranges as tied and re-derive the joint counts and the claims that use them, then re-run pnpm check. Applies to every board, regional ones included.

## Should fix (not blocking)

- Design: region accordions show no disclosure marker; district page buries its 3 break-away streets in the A-to-Z list; "from YYYY" street rows lack the district's same-years rate; "Street | Street | Gap" headers; Mare Street line hidden under E8; E&W line encoded differently across charts; "(1 districts in all)"; capital "Joint" after a colon on result pages; ×/% units mixed between landing and result pages; long result pages; faint link underlines; portrait card spacing; BEST/WORST label rows.
- Copy: tweet 1 and hero don't say E5 and TS1 are the top and bottom; nominal/inflation (2.1×) not stated at the claim; tweet 1 mixes the house count (2,136) with all-types pairs (11.1 million); tweet 5 answers only half its question; lede "a house in E5" means the district index; "rose 16.2 times" ambiguous; singular for 1-district captions; "the leaders" covers both ends; two method clauses lean on indirect support.

## Cannot verify

- None. The five street-model claims now rebuild from the raw Price Paid file plus data/public/street_model.json, on a seeded sample of districts, as their text and methods say.
