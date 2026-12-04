---
verdict: FAIL
tree: a401a76862438a7fa7dc74e23f70841ef818d48f
date: 2026-12-04
---

# JUDGE: Among foreign holders of US Treasury bills, only the Cayman Islands has more than Tether’s $122.8 billion

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 29 of 29 claims verified, 0 unclaimed (FACTCHECK.md verdict: PASS, claude-opus-5-5, tree a401a768 = this tree; reused) |
| Design | FAIL | 1 must-fix, 11 should-fix (screens at 375 and 1440 px from dev server :3107, hero, portrait, live page at 375 px) |
| Copy | FAIL | 1 overclaim (project.json hook), 1 must-fix contradiction (BVI line) |
| Performance / a11y | PASS | /20/tether LCP median 929 ms (runs 943 / 947 / 925 / 929 / 920) vs 1,200 ms; Lighthouse performance 0.99, accessibility 1.0, best practices 1.0, SEO 1.0 (medians of 5); JS 152.2 KB of 210 KB; axe 26/26; links 0 broken, OG tags and card sizes pass. Built in a temporary worktree at ca60796 with projects/day-02-street-ticker removed (Day 2 is mid-rebuild and breaks the main tree's build). |

## Failures to fix

- **Copy, overclaim: `hook` in project.json.** "Tether is the 2nd-largest foreign holder of US Treasuries, behind only the Cayman Islands (19th on total holdings)" says 2nd on Treasuries overall, where the page ranks it 19th; 2nd holds only for bills. The hedge used by the title, card, hero and tweet 1 is dropped. Restate as 2nd among foreign holders of short-term Treasuries (bills), 19th on total holdings.
- **Copy, must fix: story.tsx, paragraph beginning "The match is not perfect".** "So that jump looks like a change in what a custodian reported, not Tether arriving" contradicts the race note (Tether's part removed from the BVI line for Q2–Q4 2024 "so it is not counted twice"), the line chart's alt (BVI holding 80% to 88% of Tether's bills until Mar 2025) and the central $80.9bn BVI drop. Say plainly whether Tether's bills are thought to be in the BVI line from Q2 2024, e.g. a custodian starting to book bills Tether already owned under the BVI, not new buying.
- **Design, must fix: dumbbell chart, both widths, Saudi Arabia and France rows (also Hong Kong, Bermuda, Luxembourg where dots touch).** The filled Sep 2026 dot covers the hollow Jun 2021 dot and the two labels are styled alike and ordered low-to-high, so Saudi Arabia (fell, $23.9bn → $23.1bn) reads the same as France (rose); column heads appear only over the Cayman row. Style the Sep 2026 label in ink semibold and the Jun 2021 label muted on every row, and where the dots are under ~2 diameters apart draw the hollow dot on top as a ring or add an ink ▲/▼ to the 2026 label.

Should-fix items (not required to pass): race chart x-domain rescales each frame (pin to the all-period max so growth shows); the "† Tether moves to El Salvador" note reads as current at Q3 2026; empty space under the race rows; race slider/button under 44 px touch targets at 375 px; dumbbell plot squeezed to ~300 px at 1440 px; dumbbell header layout; Latin America line hidden on the x-axis rule 2021–2024; show the 76–87% match as a mark on the line chart; "$0bn" tick touching the BVI line at 375 px; hero/portrait grey-bar labels as strong as the accent's; long notes block under the race chart at 1440 px. Copy: tweet 3 should say "from the British Virgin Islands"; move the custody caveat into the finding; "Tether reported holding" for the self-reported $122.8bn; cut "(TIC Table 3)" from tweet 1; hedge tweet 4 on its own; note TIC revisions; cut the repeated custody sentence; "which names El Salvador separately".

Not part of this project's gate: the full Lighthouse run's /20 (hub) LCP is 2.6 s (5 runs 2,601–2,650 ms). The LCP element there is Day 5's hub card image; see the kit note in the report, not a Day 5 failure.

## Cannot verify
- None.
