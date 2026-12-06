# CREW: Tether's $122.8 billion of US Treasury bills is more than any country holds except the Cayman Islands

*Run 2026-12-04 on v1 (4f51291). Four independent specialists. Each worked from the screenshots in `.crew/screens/` (tether-1440, tether-375, card-og/hero/portrait, video-last-frame), plus story.tsx, project.json, THREAD.md and data/public. None saw another's output. Their scratch work is in `.crew/<member>/` (gitignored). No changes have been applied; Kofi picks.*

## Crew

- **investigative-journalist**: works out who would dispute a "Tether out-ranks countries" claim (Tether's own rank claims, Treasury/TIC staff, Fed custodial-bias research, BIS) and whether the headline survives a hostile reply on X.
- **data-viz-designer**: the page has three charts, a race video and three cards. Checked them against kit/CONVENTIONS.md and the treasury skin's green-means-good risk.
- **Treasury-market / TIC data specialist** (generated domain expert): the second finding rests on reading TIC custodial lines (BVI, the unlisted Latin America remainder). Checked them against the annual SHL benchmark survey, revisions and the other Caribbean lines. Scripts are in `.crew/tic/tic_check.py`.
- **forensic-accountant, plus the checks of a stablecoin reserve analyst** (unexpected field): re-added every ratio and checked the figures against the Tether and Circle attestation PDFs and the N-MFP3 filing. Ran the short thesis and a rank sensitivity table. Scripts are in `.crew/forensic/`.

## Headline risks

1. **"Now 2nd" is recent, and Japan selling caused it, not Tether buying** (forensic accountant). Tether was 3rd behind Japan at every quarter-end from Jun 2025 to Mar 2026. It has been 2nd only at Jun 2026 and Sep 2026. Japan's bills fell from $151.8bn (Mar 2026) to $32.4bn (Sep 2026), while Tether's were roughly flat ($122.3bn in Dec 2025, $122.8bn in Sep 2026). "2nd" is true at Sep 2026 under every sensitivity tested (repo in or out, revisions, valuation basis). But "passed 12 of 13" reads as a climb, and the page never tells the reader about Japan.
2. **The BVI half of the "already in TIC" finding is not confirmed by the benchmark** (TIC specialist). The June 2024 annual survey (shl2024r.pdf, Table A7) counts **$22bn** of BVI short-term Treasuries. The monthly line shows $70.9bn. The +$49.5bn June 2024 step looks like a reporting or classification change at the custodian, not a purchase. The page treats Jun 2024 to Feb 2025 as Tether's BVI period, and methods uses it to remove Tether's part of the BVI line before ranking.
3. **The El Salvador half is much stronger than the page says** (TIC specialist). The June 2025 survey (shl2025r.pdf, Tables A4 and A7) names **El Salvador with $88bn of short-term Treasuries**, up from under $0.5bn a year earlier. That is independent confirmation, and the page doesn't use it.
4. **"The data does not show where the rest was counted" is wrong** (TIC specialist; THREAD 5/7 and the story). From 2021 to early 2023 the Bahamas short-term line moved with Tether's bills: Q4 2021 +$16.0bn vs Tether +$15.1bn, and Q3 2022 +$10.6bn vs +$10.8bn.
5. **The title's "more than any country holds" will be read as all Treasuries** (journalist). Expect replies saying "Japan holds $1 trillion". Three other things are never said: the comparison is among foreign holders only; the "countries" near Tether are custody and fund hubs; and Tether's own releases claim 17th to 19th.
6. **The copy has factual errors** (forensic accountant):
   - "Tether holds almost nothing else" (THREAD 2/7) is false. Bills are $122.8bn of $191.5bn of reserves; the rest includes Bitcoin, gold, repo, equities and loans.
   - "March 2025, the first month Tether's report names its El Salvador company" is wrong. Tether reports quarterly, and the Dec 2024 report already says the group relocated in January 2025.
   - The caveat calls the assurance limited. It is BDO **reasonable** assurance under ISAE 3000 (Revised).

What tied out (forensic accountant and TIC specialist, independently):
- every ratio and difference on the page (76–87%, 80–88%, ≤41%, $18.5bn, 8.04×, $150.0bn, $132.4bn);
- every TIC value in reconciliation.json;
- Tether's rank at all 22 quarter-ends;
- the Tether PDF figures and page numbers for 7 quarters;
- Circle's $27.12bn, against both the CUSIP rows and N-MFP3;
- the 19th rank on total holdings.

## Ranked changes

| # | Change | Raised by | Impact | Effort | Apply? |
| --- | --- | --- | --- | --- | --- |
| 1 | Say when and why Tether reached 2nd. Add after "Only the Cayman Islands is still ahead.": "Tether only reached 2nd in June 2026. From June 2025 to March 2026 it was 3rd, behind Japan, whose short-term holdings then fell from $151.8 billion to $32.4 billion in six months." Change the race title to "…has been second only to the Cayman Islands since June 2026". Add claims for Japan 2026-03 / 2026-09 and the rank of 3rd from 2025-06 to 2026-03. | forensic accountant | high | S | **Yes**: the main honesty fix. Without it the headline is attackable. |
| 2 | Add the SHL benchmark as proof. New source shl2025r.pdf and claim `shl-elsalvador-2025-06` ($88bn El Salvador short-term, from under $0.5bn). Add a story sentence and replace THREAD 5/7 para 2 with "The Treasury's own annual survey confirms it: in June 2025 it names El Salvador with $88 billion of short-term Treasuries, up from almost nothing." | TIC specialist | high | S | **Yes**: turns a residual inference into a named official figure. |
| 3 | Rewrite the "match is not perfect" paragraph (story.tsx ~273–282), methods and THREAD 5/7 for the BVI and Bahamas evidence. The June 2024 survey counts only $22bn in BVI vs the monthly $70.9bn. The Bahamas line tracked Tether in 2021–22. Remove "the data does not show where the rest was counted". Say "monthly BVI line" in methods. Replacement text is in the TIC specialist's report (item 2b/2c). | TIC specialist | high | S | **Yes**. Also review the BVI subtraction in methods; it no longer changes any Sep 2026 rank. |
| 4 | Make the comparison explicit in the title, hook and card. Options for the title: "Only the Cayman Islands holds more US Treasury bills than Tether", or keep $122.8bn and add "among foreign holders". Card `before`: "Ranked against countries on T-bills, Tether is", or `after`: "among foreign holders, behind only the Cayman Islands". Hook: "the 2nd-largest foreign holder". | journalist; data-viz designer (card) | high | S | **Yes**. Pick one wording for the title, card and tweet 1/7 together. |
| 5 | Fix the recording's last frame. It currently has no title, no Day mark and no credit, has a Replay button and empty gap, and cuts the footnote off mid-line. In record.mjs, hide the subtitle, note, play button and scrubber for the recording, scroll to `.k-chart:has(.k-numbers-race)`, and raise the final hold from 1200 to 2000 ms (≈18.5 s, under the 20 s cap). Re-check after `pnpm assets`. | data-viz designer | high | S | **Yes**. Confirms the builder's "19.6 s near the cap" concern; the fix also brings it to ≈18.5 s. |
| 6 | Make the two grey lines in the fingerprint chart distinguishable. Quick fix: `dashed: true` on BVI. Kit fix: a `compare` prop on LineChart drawn in `--k-ink-2`. Do not shade the gap with `band` (pale green reads as "good"). | data-viz designer | high | S (dashed) / M (kit) | **Yes, dashed now**. The kit `compare` prop can wait. Confirms the builder's BVI / Latin America concern. |
| 7 | Fix factual copy errors. THREAD 2/7: "Tether's Treasuries are all bills (average maturity under 90 days), so the fair comparison is with each country's bills…". El Salvador timing: "Tether's reports say it moved its token issuer to El Salvador in January 2025. Two months later, in March 2025…". Caveat: "a reasonable-assurance opinion (ISAE 3000) on one day's reserves report, not an audit". | forensic accountant | medium | S | **Yes**. These are errors, not choices. |
| 8 | Name custodian bias and Tether's own rank claims. Add a paragraph: the lines near Tether are fund and custody hubs, Cayman is mostly hedge funds, and Tether's releases (17th to 19th, counting repo, total holdings) vs this page's 19th on total. Each number needs a claim (Tether releases via CoinDesk/Cointelegraph; Fed FEDS Note 15 Oct 2025 for the Cayman undercount), or drop that number. | journalist | high | M | **Yes, short version**: one sentence on custody hubs and one on Tether's 17th–19th. Drop the $1.4tn Fed figure unless it is claimed. |
| 9 | Replace chart 2 (RankedBars, which repeats the race's final frame) with a DumbbellChart, Jun 2021 → Sep 2026, Tether plus the 13 countries ahead of it then, labelled "passed Qn YYYY". This also removes the empty space above its rows. | data-viz designer | high | M | **Recommend**. It would also show Japan's fall (change 1) visually. Needs a 375 px check. |
| 10 | Race pinned area: about 60 px is blank at the final frame. Try `top={14}` so Circle sits in the plot and only the missing-figure notes reserve space. Keep rows ≥ 12 px at 375 px. | data-viz designer | medium | S | Yes, if 375 px rows stay ≥ 12 px. Confirms the builder's empty-pinned-rows concern. |
| 11 | Chart 3 polish: `endWidth={124}` (the "Latin Am. $104.4bn" label overruns at 1440 px) and `domain={[0, 125]}`. | data-viz designer | medium | S | Yes |
| 12 | Portrait card: "2026" is left alone on its own line. Set `card.source` to "US TIC · Tether · Sep 2026". | data-viz designer | medium | S | Yes |
| 13 | "Direct and indirect $132.4bn": do not present it as Tether's quote unless a Tether statement is cited. Write "bills plus overnight reverse repo, $132.4 billion". | forensic accountant (journalist raised the labelling question) | medium | S | Yes |
| 14 | Scale context: "That is 1.7% of all US Treasury bills outstanding" (MSPD Table 1, bills $7,118,145m at 30 Sep 2026; endpoint verified). | TIC specialist | low | S | Optional; a good thread line. |
| 15 | "Why it matters" sentence on BIS WP 1270 (stablecoin inflows lower 3-month bill yields; USDT the largest contributor). | journalist | medium | S | Optional; no new number if worded without figures. |
| 16 | Caveat additions: "compares Tether only with foreign holders; US money funds and the Fed are not in TIC", and "the unnamed Latin American line TIC itself records, $104.4 billion, would rank 4th". | journalist; TIC specialist | low | S | Yes for "foreign holders only" (overlaps with 4). Optional for the 4th rank. |
| 17 | Human case: El Salvador's 2025 GDP is about $36.7bn (IMF), and its TIC line holds about 2.8× that in bills. | journalist | medium | S | Optional; needs a GDP claim. Strong for the thread. |
| 18 | Data label: the 2021-06 "Reverse Repo Notes" are structured notes, not overnight repo. Rename the field or add a note in stablecoin_tbills.json. | forensic accountant | low | S | Yes (dataset hygiene; it is the reusable leftover). |
| 19 | Race title wording: "second only to" rather than "2nd only to". | data-viz designer | low | S | Yes (folds into 1). |
| 20 | Card bars: put Tether's label in accent ink at weight 700 (kit `kit/share/og.tsx`). | data-viz designer | low | S | Later; this is a kit change outside this folder. |

Not raised by anyone: the builder's note that race bars start at the fold on phones. Leave it unless Kofi sees it in the 375 px screenshot.

Follow-up stories (not for this page):
- **Tether leaving the foreign column.** USAT under the GENIUS Act would book bills as domestic, as Circle's are (journalist).
- **Cantor Fitzgerald as the custodian whose TIC filings place Tether** (journalist).
- **2023–24 TIC under-reporting.** BVI plus Bahamas held only 50–66% of Tether's bills (TIC specialist).

## Conflicts

- **Title (journalist vs forensic accountant).** The journalist wants the title rewritten for "foreign holders / bills". The forensic accountant says the headline can stay and the fix belongs in the chart title and body (Japan, since June 2026). *Resolution:* do both. Add "foreign" or "bills" clarity to the title and card (change 4), and add the timing and the Japan cause to the race title and body (change 1). The two fixes don't conflict.
- **"Directly held" (journalist vs forensic accountant).** The journalist worried that the $122.8bn line may include indirect holdings, based on a trade-press description. The forensic accountant read the 30 Sep 2026 PDF (p9 footnotes): the bills line excludes repo and MMFs. *Resolution:* keep "directly held"; the primary source beats the press.
- **BVI subtraction in the methods (TIC specialist vs v1 methods).** v1 removes Tether's part of the BVI line for Jun 2024 to Feb 2025. The survey doesn't confirm that BVI jump. *Resolution:* keep the subtraction as a sensitivity, but describe it as "monthly line, not confirmed by the June 2024 survey". It doesn't move the Sep 2026 headline.
- **Chart 2 (designer vs scope).** The dumbbell is an M-effort swap on a "lighter day". *Resolution:* recommend it, because it carries change 1 visually. If time is short, keep RankedBars and add the Japan annotation in text.

## Blocks to shipping

- None from the numbers: every figure on the page reconciles, and "2nd at Sep 2026" survives every sensitivity.
- Changes 1, 3 and 7 fix statements that are misleading or false. Apply them before `pnpm check`: the fact-checker would likely catch the "almost nothing else" and "data does not show where" lines, and a hostile reader the Japan omission.
- Ship-time item outside this folder (designer): the "Previous · Day 2/20" link shows a card still marked `DRAFT:`. Day 2's hub entry must be finished, or the link must point at the real previous day.
