# CREW: Since 1995, home prices in England and Wales rose 467.5%. The best street rose 2,110%

*Run 2026-12-04 on v1 (50d567c). Five independent specialists worked from the screenshots in `.crew/screens/` (landing, bosworth, amhurst, dixons and notfound at 375 and 1440 px, plus the cards), story.tsx, result.tsx, lookup.ts, street.ts, project.json, THREAD.md, data/public and analysis/. None of them saw another's output. Their scratch work is in `.crew/<member>/` (gitignored). No changes have been applied; Kofi picks.*

*The skill asks for 3 to 4 members. This run used 5 because the brief named both a domain statistician and a UX researcher, as well as the editor.*

## Crew

- **investigative-journalist**: finds the people behind the leaderboard (why Hackney, why Teesside, what Bosworth Street is), works out who would dispute it, and checks whether the title states the plan's finding. Scripts are in `.crew/journalist/`.
- **data-viz-designer**: checks the street and landing charts, the band, the cards and the colour rule against `kit/CONVENTIONS.md`.
- **editor**: edits the copy, the title, hook and card, and the thread, and checks every number against the claims. Edited versions are in `.crew/editor/`.
- **House-price-index statistician** (generated domain expert): checks the Case-Shiller / empirical-Bayes implementation, the shrinkage and the bands against the standard method. Spot-checks streets' pairs and runs a split-half calibration. It reproduced the published build exactly (`replica.py`). Its replacement fit is in `.crew/statistician/`.
- **UX researcher for lookup tools** (generated, the unexpected field): ran task analysis and cognitive walkthroughs. Traced real inputs through the kit matcher with `.crew/ux/trace.mts`. Also covered WCAG 2.2.

## Headline risks

1. **The #1 street is a winner's-curse artefact, and the bands are too narrow** (statistician; journalist and editor separately on the overlap). The street noise model takes the district's Case-Shiller variance (a + b·h). Pairs whose first price is far below the district median scatter far more than that model allows:
   - At under 0.2× the median, residual variance is 11.2× the model variance. Bosworth's pairs are 12.3×.
   - A split-half refit finds that about 75% of the top-20 streets' excess over their district does not replicate: +0.72 log points on one half, +0.17 on the other.
   - The 80% bands cover 51–69%, not 80%.

   **What the corrected model gives:**
   - It adds a price-level noise term and per-street overdispersion, and drops first prices under 0.3× the district median.
   - Bosworth Street falls to about 7.3% a year (about 776%), rank about 7,600.
   - The top-10 house streets become all E5 (Clapton) at about 9.5% a year (about 1,530%), and they cannot be told apart.

   **Bosworth's sales and the overlap:**
   - Its 1995–2000 sales were £5,500–£7,750 terraces in a clearance-era street. It includes flips (×2.28, ×2.75 in about 16 months), and 13 new builds went up there in 2009–12. Its 12 pairs are the right homes.
   - Even under v1, its 80% range (9.8–11.5%) overlaps Beresford, Cowesby and Choumert Road.
   - So story.tsx's "Its range … clears every other street" is false (editor, journalist).
2. **The neighbour headline (Norton St vs King St, Salford, 5.4 points a year) measures demolition, not two markets** (journalist and statistician, independently). King Street's series is two different sets of homes:
   - Old terraces (M7 4AX/4AY) with resales 1995–2006 at £8k–£60k, under the 2005 Higher Broughton CPO, then demolished (Salford record of decision, March 2011).
   - 2 resales on a 2013–14 new-build estate (M7 4PU), which give it its 2016+ eligibility.

   The redevelopment rule misses this because the new homes have a new postcode. Under the corrected model the gap is 0.7–0.8 points and the intervals overlap. 8 of the 10 street sides in the top 5 house pairs are in Manchester or Salford Housing Market Renewal areas.
3. **The title does not state the plan's finding** (journalist, editor):
   - It leads with an extreme value resting on 12 sales.
   - The plan's finding is street-by-street divergence.
   - The landing page never states a finding at all. The lookup H1 is the question, and `title` reaches only the page `<title>`, OG and hub.
4. **The Dixons Bank card contradicts its page** (data-viz, editor, UX, journalist):
   - The card says "down 8.9% since 2001, 2.8 points behind".
   - The page and the `worst-flat-street` claim say "+2.5% since 1995, 2.3 points behind".
   - The PNG (16:16) predates the last street.ts edit (16:34), so it is probably stale. Regenerate it and diff it against the page before posting anything.
5. **"Since 1995" for streets that had no homes in 1995** (journalist, data-viz). Dixons Bank is one retirement block (Marton Dale Court), built 1999–2001. Its 1995–2001 movement is borrowed from the district. The chart shows a fall while the title says "rose 2.5%".
6. **The lookup silently answers for the wrong street** (UX). Only about 43% of live E&W residential postcodes (652,250 of 1,521,132) are in the search list. For the rest, typo-tolerant matching auto-selects a "close match":
   - "M11 1AA" opens Capital Road.
   - The retired postcode "M11 3AX" opens Goole Street.
   - "M11" + Enter opens Old Lane.

   After a no-match, Enter wipes both the message and the input.

What held up:
- Case-Shiller stages 1–3, the E&W → LA → district hierarchy, and Paule-Mandel τ² (statistician).
- Street variance does include the district's.
- Every published count reproduces exactly.
- The worst flat street (Dixons Bank) stays last under every variant. Limetrees Close's LA (Stockton-on-Tees, Port Clarence) is correct; only the "Middlesbrough" postal town label confuses.
- "Cheap in 1995" does not explain returns: the journalist's rank correlation is 0.06 across 18,824 streets.
- The UK HPI reconciliation holds for all types and houses (r 0.93–0.95).
- The holdout licenses only "a little better than the district" (street wins on 52.5% of pairs).
- The lookup sits above the fold at 375. Charts are framed, and no table scrolls horizontally.

## Ranked changes

| # | Change | Raised by | Impact | Effort | Apply? |
| --- | --- | --- | --- | --- | --- |
| 1 | Replace the street fit with the statistician's robust version (`.crew/statistician/street_fit_robust.py`, `build_patch.diff`): a price-level stage-2 noise term, per-street overdispersion, and dropping pairs whose first price is < 0.3× the district-year median. Widen bands by the split-half calibration (`BAND_CAL` ≈ 1.35) and write the split-half coverage into summary.json each build. Rebuild, re-upload the district files, and re-derive every claim. Add the methods sentence from the report. | statistician (journalist's sales evidence supports it) | high | M | **Yes**. Every leaderboard number and band depends on it. Do it before any copy work, because the titles below change with it. |
| 2 | Leaderboard rule: rank on the corrected posterior mean, and show as "joint first" every street whose 80% range overlaps the #1's (or show P(top 1%)). Delete "clears every other street" and "a street needs its whole 80% range to be high" (the ranking is on the point estimate). | statistician, editor, journalist | high | S | **Yes**. |
| 3 | Neighbours: exclude series whose pairs change postcodes across an 8+ year gap with no sales, or whose 2016+ pairs come from postcodes with no pre-2008 pairs. Drop Norton/King from `neighbour-gap`, the page and THREAD 3/7 (or keep it as an explained demolition case). Add the share of within-400 m pairs whose ranges don't overlap (v1: 54,856 of 1,428,697 house pairs, 3.8%) as a new claim `neighbour-separation`, so the reader sees how rare the big gaps are. | journalist, statistician, editor | high | S | **Yes**. |
| 4 | New title, hook, card and tweet 1 stating divergence, chosen **after** #1–3 are rebuilt (the numbers move). The candidates are below under Conflicts. Add a landing lede (story.tsx, no `resultKey`) that states the finding with numbers, since the lookup H1 only asks the question. | editor, journalist, statistician | high | S | **Yes**. Recommend: "Since 1995 the best streets in England and Wales rose about 10% a year and the worst under 2%" or similar, from the rebuilt leaderboard. |
| 5 | Postcode lookup: for a postcode-shaped query, accept only exact (tier 0) matches. Otherwise show "We don't have a line for that postcode's street…" plus that district's streets, alphabetical, never labelled "close match". A district alone + Enter opens the list rather than a street. RemoteLookupIsland reads `?q` on mount so the no-match message survives. (kit `remote-island.tsx`, `remoteFindHandler`) | UX | high | S | **Yes**. The tool currently shows a confident chart for someone else's street. These are kit changes, so check the Day 0 rent-finder too. |
| 6 | Remove `better="up"` from the three excess-return DeltaBadges in result.tsx and replace the footer's "Green: ahead… red: behind" with "Past rises say nothing about future ones." A faster rise is good for a 1995 owner and bad for today's buyer, and in a ticker frame green reads as "buy". | data-viz | high | S | **Yes**. |
| 7 | Regenerate all street cards (`pnpm assets 2`) and add a CLI test that card text equals `meta()`/the page title. Add the pair count to the street card source ("HM Land Registry · 12 repeat sales · 1995–2026") and the street chart subtitle. | data-viz, editor, UX | high | S | **Yes**. |
| 8 | Streets that start after 1995: say on the page and in the leaderboard column "since 1995 (own sales from 2001)". Either store the series from 1995 so the line starts at 100, or annotate "First repeat sale Jul 2001". Use the difference variance for the interval on non-1995 spans (street.ts uses Var(S_latest)). | journalist, data-viz, statistician | medium | S | **Yes**. |
| 9 | Lead the street page with the answer: a plain-case `<h2>` above the toggle with the title sentence. The ticker level becomes "Index 2,210 (1995 = 100)" or moves down, because at 375 px it reads as £2,210. Drop the borough badge that repeats the title. | UX, data-viz | medium | S | **Yes**. |
| 10 | Show "in line with {area}" instead of a signed figure when \|excess\| is under the band's half-width (e.g. Amhurst Road ▲0.3 pts on 10 sales). Add an interval to excess return, which methods promises. | data-viz, statistician | medium | S | **Yes**. |
| 11 | District fallback page (e.g. `/20/street-ticker/m11-district`): the district, borough and E&W lines from the existing file plus an alphabetical street table. It becomes the target for unmatched postcodes, the 58 zero-street files, and a "See all of M11" link. | UX | high | M | **Recommend**. It answers the 57% of readers whose street has no line. Could follow #5 if time is short. |
| 12 | Name Scotland (Registers of Scotland) and Northern Ireland outright in lookup.ts no-match copy. Rewrite the `noPartition` message. | UX | medium | S | Yes. |
| 13 | Comparison lines in `--k-ink-2`, not grey: a `compare` prop on `kit/charts/line.tsx`. The district and borough lines can't be told apart on Bosworth and Dixons. | data-viz | medium | S (kit) | Yes. A kit change, so coordinate with the Day 5 agent, which is editing kit/charts. |
| 14 | Neighbour gap as a DumbbellChart in a ChartFrame above the neighbour table (top 5 house pairs). | data-viz | medium | M | Yes, after #3 decides which pairs survive. |
| 15 | Annotate the last resale on the street chart ("Last resale Apr 2019: after it, the line follows M11"). Drop "Shaded: 80% range" from the landing chart subtitle, where the band is sub-pixel. | data-viz | medium | S | Yes. |
| 16 | Copy cuts and overclaims: drop "priced like a stock" (use "built a price index for every street"), "honest estimates", and "beat" in claims. Use "the street's true change is likely inside it". Cut "How the numbers are made" by about 35% and methods to about 370 words with a two-line plain summary (`.crew/editor/story-copy.md`). Thread reshaped to 6 tweets (`.crew/editor/THREAD.edited.md`, which needs its numbers refreshed after #1). | editor | medium | M | Yes. |
| 17 | Add claims for every unclaimed number on the page: 445,965 holdout pairs, regional eligible counts, the E&W annualised rates on street pages, the index levels/end labels, and Bosworth "vs M11 3.6 pts". | editor | medium | S | **Yes**. `pnpm check` will fail without them. |
| 18 | Landing tape: split into "Since 1995 · best" and "Worst". At the moment "TS7-DIXONS BANK ▲2.5%" reads as a winner. | data-viz, editor | medium | S | Yes. |
| 19 | Explain missing property types on a street ("Not enough repeat sales of flats on {street}; flats in {district} rose x% a year"). E8 4SH lands on a flats-only street. | UX | medium | S | Yes. |
| 20 | Disambiguate same-named streets with the locality ("High Street, AL3 (Redbourn)"; 3,551 repeats). Accept outward code + street name ("E8 Amhurst"). Make keys stable across rebuilds. | UX | medium | S–M | Yes for the locality and the outward+name rule. Stable keys later. |
| 21 | Accessibility: label "Postcode or district", `autocomplete="postal-code"`, `aria-invalid`, and the error id in `aria-describedby`. | UX | medium | S | Yes (kit). |
| 22 | Log y-axis option for index charts (d3 `scaleLog`, already pinned), so equal slopes read as equal yearly rates. | data-viz | medium | M (kit) | Later; worth it if the rebuilt top streets still show 15× lines. |
| 23 | Flats caveat: the flat LA indices run 7.9 points below UK HPI at the median (Manchester 302% vs 546%), so flat-street figures are less validated. Say so in methods and next to the flats board. | statistician | medium | S | Yes. |
| 24 | Place labels: ONSPD LA plus locality ("Port Clarence, Stockton-on-Tees"), and compare place and LA case-insensitively ("Newcastle Upon Tyne, Newcastle upon Tyne"). | statistician, journalist, data-viz | low | S | Yes. |
| 25 | Human case for the worst board: Dixons Bank is Marton Dale Court, a 47-flat over-60s leasehold retirement block. Bought new at £59k–£88k (1999–2001), median £60.5k in 2025. Present it as leasehold retirement-flat economics, not "Teesside". Cite the CMA leasehold investigation or the Law Commission's 2017 event-fees report as primary sources. | journalist | medium | S | Recommend, as a one-paragraph box with claims. |
| 26 | Stats grid 2×2 / 4-across (orphan at 1440). Neighbour table shows the district once. Portrait card dead space. Apostrophes ("St James's Street"). | data-viz, UX | low | S | Yes. |

Follow-up stories (not for this page):
- **"The streets the state chose."** Housing Market Renewal (2002–11) shows up in the data: most of the largest street gaps sit in Pathfinder districts (Salford M7, Manchester M8/M11/M12/M40, Burnley BB10). Match CPO and clearance areas to Price Paid data (journalist).
- **"Cheap in 1995 didn't decide it; place did."** Among the cheapest tenth of 1995 streets, returns range from about 1.7% to 11.3% a year. The slow ones are in BB/DN/TS/FY/BD/ST, the fast ones in S/NG/M/DE/CV/LE (journalist, `q6_cheap1995.py`). This could also become the page's second finding if it goes into build.py as a claim.

## Conflicts

- **What the title should say.**
  - The editor proposes the Salford pair ("Two Salford streets 166 m apart: one rose 1,300%, the other 192%").
  - The journalist and the statistician independently show that pair is a demolition artefact.
  - Resolution: do **not** use Norton/King. Choose between the journalist's spread title ("the best streets rose about 10% a year, the worst under 2%") and the statistician's "on the best streets, in Clapton (E5), prices rose about 15-fold". Use the rebuilt numbers from #1.
  - Recommendation: the spread title. It states divergence, which is the plan's finding, and it survives the winner's curse because it describes a tail rather than crowning one street.
- **Keep 2,110% with a caveat, or drop it.**
  - The editor and the data-viz designer would keep a Bosworth figure with "on 12 resales of £6,500 terraces".
  - The statistician shows that the figure itself moves to about 776% under a correct noise model.
  - Resolution: drop it from the title and card. Keep Bosworth as a "why the raw #1 was a fluke" box if Kofi wants the story.
- **Band calibration.** Even the corrected model covers only 63–69% in split-half, and the statistician's ×1.35 widening is an approximation. The alternative is to call the band a "likely range" without a stated percentage (UX suggests "8 in 10 chance"). Recommendation: apply the calibration and keep "80%" only if the post-rebuild split-half coverage is within about 5 points of 80. Otherwise state the measured coverage in methods.
