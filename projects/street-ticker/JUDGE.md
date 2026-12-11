---
verdict: PASS
tree: 36ca8c40cff43074268bb15b8d05cef2c76ee56f
mode: rerun
base: 7088b0e272beb5ee7753d8b55672e8e0a5ac116e
date: 2026-12-11
---

# JUDGE: Postcode Price League

Re-run after three copy should-fixes from the last judge (commit 87af37a): the hook anchors "postcode" at first mention ("2,136 postcodes like E5 (the first half of a full postcode)"), and THREAD.md tweet 1 mirrors it; the Methodology dialog's definition ("By postcode I mean the first half of a full postcode, the postcode district (E5 in E5 8AB).") now comes before its first use and is no longer circular; project.json `methods` uses the same wording and one voice ("I"); and the lookup no-exact message says "that full postcode is new or retired". No URLs, identifiers, data, claims or kit/app code changed. The social images draw on `card`, not the hook, so they were not regenerated. Design and copy were reviewed by independent subagents (data-viz-designer and editor, in review mode). They were given only the diff, the screenshots (`.judge/screens/should-fixes-2026-12-11/`), the assets and the previous must-fixes.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 17 of 17 claims PASS (12 claims plus 5 seeded data-row samples), 0 unclaimed. FACTCHECK.md verdict: PASS, and its tree 36ca8c40 matches this tree. 5 verified, 12 reused. Cost $5.22. |
| Design | PASS | 0 must-fix. The hook is one line longer at 375 px and the lookup still sits above the fold. The dialog definition precedes its first use. The no-exact message wraps cleanly at 375 and 1440. Should-fix: the edited lookup message opens with "We" while the hook and methods say "I" (so does noPartition); "like E5" is followed directly by "Hackney's E5"; tweet 1 is near the limit (267 of 280). Unchanged content: mixed 2- and 3-decimal ranges; the "See E5 and every street in it" link is redundant on the E5 page itself, and its underline should be checked in the DOM; the source line appears under the flats chart but not the houses chart on the postcode page. |
| Copy | PASS | 0 must-fix, no overclaim. The title is 3 words with no number. The hook states the finding (2,136; 16.2×; 2.8×; 2.1× CPI) and its inflation caveat. Tweet 1 stands alone. The dialog definition precedes its use and is not circular. Methods is all "I". The no-exact message reads correctly. Should-fix: tweet 1 could be trimmed below 200 characters. Unchanged content: noMatch calls "E8 4SH" a postcode (it is a full postcode); the lookup messages say "We" where the rest of the page says "I"; range precision is inconsistent. |
| Performance / a11y | PASS | Lighthouse mobile /trends/street-ticker: performance 1.0, 1.0 and 1.0; LCP 912 ms median (budget 1,200 ms); accessibility 1.0. All lhci assertions passed on 6 URLs. ci:budget: 156 KB of 210 KB (landing and result pages). ci:a11y: 29 passed. ci:links: 18 passed (85 internal URLs, 0 broken). |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None were open (previous verdict PASS, 0 must-fix).
