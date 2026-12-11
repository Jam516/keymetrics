---
verdict: PASS
tree: c69ef17a29cd5eb064c2728eb5234417bcab0785
mode: rerun
base: 559ef2dfb24f56245162bcdaa07d9d5ed1736bde
date: 2026-12-11
---

# JUDGE: Postcode Price League

Re-run after the rename (commit 7be11e3): title "House Prices by Street" became "Postcode Price League", and reader-facing copy now calls an outward code (E5, TS1, the postcode district) a "postcode", defined once in the Methodology dialog and in project.json methods ("the first half of a postcode, the postcode district (E5 in E5 8AB)"). Places that mean a full postcode say "full postcode". Streets, URL slugs, identifiers, data keys and claims are unchanged. Social images regenerated with the new title. Design and copy were reviewed by independent subagents (data-viz-designer and editor, review mode) given only the diff, the screenshots, the assets and the previous must-fixes.

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS | |
| CREW.md present | PASS | |
| Numbers | PASS | 17 of 17 claims PASS (12 claims plus 5 seeded data-row samples), 0 unclaimed (FACTCHECK.md verdict: PASS, tree c69ef17a = this tree): 5 verified, 12 reused. Cost $4.65. |
| Design | PASS | 0 must-fix. New title renders cleanly at 375 and 1440; no reader-visible "district" left; table header, captions and "Postcode E5 · Hackney" fit at 375; regenerated og/hero/portrait carry the new title. Should-fix: lookup copy "that postcode is new or retired" could say "full postcode", and noMatch could say "a full postcode or its first half"; the hook's "2,136 postcodes" has no definition in view (e.g. "postcodes like E5", or a note under the boards); hero and portrait carry no number; the boards heading could echo the title ("league"). Unchanged content: houses vs flats chart framing on the postcode page; mixed precision in ranges; sparse x ticks on the 375 street chart; card fan mixes smooth curves with real index paths. |
| Copy | PASS | 0 must-fix, no overclaim. Title 3 words, no number, accurate; hook states the finding (2,136; 16.2×; 2.8×; 2.1× CPI) with its inflation caveat; tweet 1 stands alone; every full-postcode use says so; "street" only means a street; no sentence became false. Should-fix: put the definition before its first use in the dialog and avoid the circular "first half of a postcode"; optionally anchor "2,136 postcodes, like E5" in the hook, tweet 1 and card; methods' new sentence says "I" where the rest says "We". Unchanged content: the /e5-district slug no longer matches the vocabulary (a routing change; keep a redirect if ever changed). |
| Performance / a11y | PASS | Lighthouse mobile /trends/street-ticker: performance 0.94/0.96/0.95 (median passes 0.95), LCP 970 ms median (budget 1,200 ms), accessibility 1.0. ci:budget 156 KB of 210 KB (landing and result pages); ci:a11y 29 passed; ci:links 18 passed (85 internal URLs, 0 broken). Outside this project: lhci still flags /trends/london-rent (0.90) and /trends/tether (0.88) performance, and ci:visual fails 2 /kit snapshots (/kit/live @375, /kit/templates/lookup/remote @1440); none is a street-ticker URL or touched by this diff. |

## Failures to fix
- None.

## Cannot verify
- None.

## Previous must-fixes (re-run only)
- None were open (previous verdict PASS, 0 must-fix).
