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
| Design | FAIL | 1 must-fix, 8 should-fix (screens at 375 and 1440 px from dev server :3110, hero, portrait, live page at 375 px) |
| Copy | PASS | 0 overclaims, 0 must-fix, 7 should-fix |
| Performance / a11y | PASS | /20/tether LCP median 921 ms (runs 920 / 921 / 924) vs 1,200 ms; Lighthouse performance 1.0, accessibility 1.0, best practices 1.0, SEO 1.0 (medians of 3); JS 152.2 KB of 210 KB; axe 26/26; links 0 broken, OG tags and card sizes pass (11/11). Built in a temporary worktree at 14b15a0 with projects/day-02-street-ticker removed (Day 2 breaks the main tree's build). |

## Failures to fix

- **Design, must fix: dumbbell chart ("Tether has passed 12 of the 13 countries…"), both widths.** The ▲/▼ glyphs (`k-ch-db-dir`) appear before the Sep 2026 value on only 5 of 14 rows (Luxembourg ▼, Bermuda ▲, Hong Kong ▲, Saudi Arabia ▼, France ▲); Ireland and Japan also fell with no ▼, and rows that rose have no ▲. The reader cannot know the glyph marks only near-overlapping dots, so it reads as an undefined third encoding, and at 375 px it is 9 px, under the 12 px label rule. Fix: drop the glyph on this chart and resolve overlaps another way (offset the hollow dot's label, or print the change), or show it on every row at 12 px or more and define "▲/▼ = rose/fell" in the subtitle.

Should-fix items (not required to pass). Design: the Treasury skin's near-black accent barely separates Tether from Circle's ink-2 bar in the race and from the other countries' dark Sep 2026 dots in the dumbbell; the dumbbell is squeezed into ~200 px at 1440 px (the cause of the overlaps); race footnote missing a space ("Q4 2024(taken out") and "no rank of Tether’s changes" is opaque; race scrubber 16 px tall at 375 px (44 px target, kit level); line chart title's 76–87% share is not drawn; "2" and "nd" in different faces on hero and portrait; ~70 px dead space under the race at 1440 px; line chart x-axis at 375 px has no Sep ’26 end tick. Copy: tweet 1 should say what Tether is and be shorter; tweet 4 "agrees" is stronger than the page's "points the same way", and tweet 5 repeats "not proof"; "where the Treasuries belong to the borrower" is legally loose for a reverse repo; time-limit the Bahamas sentence to 2021–22 (the lines diverge from 2023); the self-rank paragraph's "on that basis" and "against countries’ total holdings" (an inference from the release); consider dating the hook (September 2026); "foreign holders" means country lines.

## Cannot verify
- None.
