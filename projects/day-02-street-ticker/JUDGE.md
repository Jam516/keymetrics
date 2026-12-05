---
verdict: FAIL
tree: 4acd058917e4582a1ce640263b9e9c7ffc1a3a90
date: 2026-12-05
---

# JUDGE: Since 1995, house prices rose 16.2 times in Hackney’s E5 and 2.8 times in Middlesbrough’s TS1

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 33 of 33 claims pass (5 verified, 28 reused), 0 unclaimed; FACTCHECK.md verdict PASS, tree matches |
| Design | PASS | 0 must-fix, 13 should-fix |
| Copy | FAIL | 1 must-fix (rubric 2), 7 should-fix |
| Performance / a11y | PASS | Lighthouse mobile 99–100/100/100/100 (3 runs), LCP 1,062–1,065 ms, TBT 60–120 ms, document 43,486 B; JS 152.9 KB of 210 KB; axe 30/30; links 375 URLs, 0 broken; visual 28/28 |

## Failures to fix

- **Street finding scoped to the wrong set (rubric 2).** "Almost every street with enough sales can’t be told apart from its district" (project.json card.after, so hero/OG/portrait; story.tsx lede; THREAD.md 4/6). Claim moves-with-district covers streets measured since 1995 (264,426 house and 40,252 flat streets), not every street with a line (322,319, streets-indexed), and it mixes houses (99.99%) and flats (95.5%). To pass: scope it to the measured set, e.g. "Almost every street measured since 1995 can’t be told apart from its district" (card, lede, tweet 4), then `pnpm assets 2`.

## Should fix (not blocking)

- Design: E5 page buries its 3 break-away streets in a 124-row A–Z list ("124 lines on 89 streets"); joint flags out of rank order (E9 / SE22, TS26 / TS3) need a visible cue; "gap of 6.1 points" vs rounded 9.5% and 3.5%; × vs % between landing and result pages; hero/portrait lack "before inflation", forced break, en dash in 1995–2026; long method text repeated in national captions; period wording on result pages ("to April 2026"); end-dot colours; "Hackney (borough)" label; flats caveat at body size; section top margins before "By region" and methods; district heading wrap at 375; result-page weight.
- Copy: card lacks "before inflation"; "can’t be told apart" gloss in lede and tweet 4; tweet 3 "less validated" without why; "Three checks on the ends of the board" (the HPI check is not about the ends) and "since 1995" vs 1995 to 2025; "ends" vs joint places; "rose 16.2 times" ambiguity; tweet 1 length.

## Cannot verify

- None.
