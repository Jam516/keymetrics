---
verdict: FAIL
tree: 79cca2f493005971617bb908cea527d5d916df51
date: 2026-12-04
---

# JUDGE: Among foreign holders of US Treasury bills, only the Cayman Islands has more than Tether’s $122.8 billion

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims verified, 0 unclaimed (FACTCHECK.md verdict: PASS, claude-opus-5-5, tree 79cca2f4 = this tree; reused) |
| Design | FAIL | 1 must-fix, 12 should-fix (screens at 375 and 1440 px from dev server :3111 with kit commit 3eafdee, hero, portrait, live page) |
| Copy | FAIL | 2 overclaims, 3 must-fix, 5 should-fix |
| Performance / a11y | PASS | /20/tether LCP median 927 ms (runs 916 / 927 / 934) vs 1,200 ms; Lighthouse performance 1.0, accessibility 1.0, best practices 1.0, SEO 1.0 (medians of 3), all assertions pass; JS 152.2 KB of 210 KB; axe 26/26; links 0 broken, OG tags and card sizes pass (11/11). Built in a temporary worktree at 3eafdee’s content with projects/day-02-street-ticker removed (Day 2 breaks the main tree’s build). |

## Failures to fix

- **Design, must fix: “2nd” on hero.png and portrait.png mixes two typefaces.** The “2” sets in the light display serif and the “nd” in Geist 700 (the card’s `suffix` slot, kit/share/card-fit.ts), so the first thing the eye lands on reads as a font-fallback bug. Fix: set `card.big` to “2nd” and drop `suffix`, or give alphabetic suffixes a display-serif face in the kit; then `pnpm assets 5` and look at both images.
- **Copy, overclaim: “foreign holders” treats TIC country lines as holders.** The ranking claims are against countries’ holdings; a country line sums every holder its custodians report, and individual holders are not in the data. Fix in all seven places (project.json title, hook, card.before, card.alt; story.tsx finding and race chart title; THREAD.md 1/6 and 6/6), e.g. “Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands”, then regenerate the cards.
- **Copy, overclaim: THREAD 4/6 “The Treasury’s annual survey agrees”.** The survey counts $88bn in El Salvador but does not tie it to Tether. Fix: “points the same way”, as the page says.
- **Copy, must fix: like-for-like caveat at the lede.** That a country line adds up many holders arrives only in body paragraph 4; put it in the finding sentence and trim the repeat in paragraph 4.
- **Copy, must fix: THREAD 1/6 must work alone.** Say what Tether is (“Tether, the stablecoin company, …”); move the 19th-on-all-Treasuries sentence to 2/6 if it needs to be under 200 characters.
- **Copy, must fix: BVI step (story.tsx ~line 360).** “The survey does not confirm that step” understates it: the June 2024 survey’s $22bn against the line’s $70.9bn cuts against the reading. Say so once, without the duplicated clause.

Should-fix items (not required to pass). Design: dumbbell, rows with a small change (Saudi Arabia, France, Hong Kong, Bermuda, Canada) merge ring, dot and arrowhead into one glyph; add a reference line at Tether’s $122.8bn so “passed 12 of 13” is visible; draw the Latin America line in ink-2 and bracket its gap to Tether; the line chart title’s 76–87% share is not drawn; ~70–80 px dead space under the race; race slider 16 px tall at 375 px (44 px target); race may open with no Tether row for Q1 2020–Q1 2021; Tether and Circle bars too close in colour; race note typo “Q4 2024(taken” and “no rank of Tether’s changes”; “Cayman Is.” vs “Cayman Islands”; dumbbell period heads read as table columns; race resets to Q1 2020 on hydration before autoplay. Copy: “a match in size, not proof” repeated in 4/6 and 5/6; no method line in the thread; “on that basis … 19th” mixes bases; lead “The last step was not Tether’s doing” with Japan; “at 30 September 2026” instead of “in September 2026”.

## Cannot verify
- None.
