---
verdict: FAIL
tree: 722a51980f22f113d42e2ff71d42301729611fa2
date: 2026-12-04
---

# JUDGE: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 31 of 31 claims PASS, 0 unclaimed (FACTCHECK.md verdict: PASS, tree 722a5198 = this tree; reused). 0 verified this run and 31 reused from 6d8964d, where every claim PASSed and every fingerprint is unchanged. The rendered-page scan found no unclaimed number. Cost: $0. |
| Design | FAIL | 1 must-fix, 7 should-fix (screens at 375 and 1440 px from dev server :3116 at eee1aa5, plus hero, portrait and the live page) |
| Copy | FAIL | 2 overclaims (must-fix), 5 should-fix |
| Performance / a11y | PASS | /20/tether: LCP 1,063 / 1,064 / 1,063 ms vs 1,200 ms; Lighthouse performance 1.0, accessibility 1.0, best practices 1.0, SEO 1.0 (all 3 runs); JS 152.5 KB of 210 KB; axe 27/27; links and OG: no broken link from /20/tether. Built in a temporary worktree at eee1aa5. Not this project: `pnpm ci:links` failed on 213 404s from /20/street-ticker to /20/street-ticker/<district> pages, and `pnpm ci:lighthouse` failed on /20/street-ticker LCP (1,215 ms). Both are Day 2's committed state. |

## Failures to fix

- **Design, rubric 4 (legibility: text hidden):** at 375 px the bar race cuts the rank-1 label to "Cayman Islan…", so the one country still ahead of Tether isn't named in full. Fix: widen the label column, let the label wrap, or use "Cayman Is." with the full name in the row's accessible text.
- **Copy, rubric 2 (overclaim), story.tsx ~line 378 and methods:** "In 2021 and 2022, the Bahamas line moved with Tether's bills" makes a two-year pattern out of two quarters. Claim `bahamas-tracks-tether-2021-22` covers only Q4 2021 and Q3 2022. Fix: "In two quarters of 2021 and 2022, the Bahamas line moved with Tether's bills…", and the same in methods.
- **Copy, rubric 2 (overclaim / unsupported attribution), story.tsx ~lines 288–291:** the page calls $132.4bn "Tether's own headline figure" and quotes "direct and indirect". But claim `tether-headline-2026q3` adds bills and overnight repo itself rather than quoting a Tether figure for September 2026, and Tether's 1 May 2026 release ($141.1bn) also counts term repo. Fix: cite a Tether Q3 2026 statement of $132.4bn, or reword ("Add the overnight reverse repos … and the figure is $132.4 billion") and change the claim text to match.

Should-fix items (not required to pass). Design: the "Tether" label on the hero and portrait is the same grey as the other countries (make it ink and bold); Circle's darker grey bar in the race competes with Tether's; the line chart's "Tether moves to El Salvador" leader crosses both grey lines at 375 px and the marker sits on March, not January 2025; the "$18.5bn gap" label nearly touches Tether's peak; the dumbbell's "Passed / not yet" header is ambiguous ("Tether passed in"); the standfirst runs 13 lines at 375 px; the portrait leaves dead space right of "2nd"; the skeleton's back and byline links are 16–19 px tall (a kit-level issue). Copy: tweet 1 says "held" (use "reported holding") and lacks the note that a country's line sums every holder there; "largely stand for funds and custodians" has no claim or source; the El Salvador annotation's date; "Japan made the last step, not Tether" reads as a quip.

## Cannot verify
- None.
