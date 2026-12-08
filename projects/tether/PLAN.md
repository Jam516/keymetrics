# Day 5: Tether, Sovereign Nation

*Rewritten by /aim on 2026-12-04. Kofi's original is in PLAN.v0.md; the reasons for each change are in AIM.md.*

## Story

If Tether were a country, it would sit in the table of the biggest foreign holders of US government debt. In fact it already does, without its name on it. The Treasury's own data counts Tether's T-bills under the place where it is based. When Tether moved from the British Virgin Islands to El Salvador in early 2025, about $80 billion of short-term Treasuries left the British Virgin Islands line in a single month, and a matching sum appeared in Latin America, which El Salvador is part of. A crypto company is now one of the largest foreign buyers of the US government's short-term debt, and the official statistics record it as an unnamed Latin American holder.

Single chart plus one supporting chart, and a thread. A lighter day after four builds, but the comparison has to be like for like.

## Finding to test (all numbers are DRAFT until build.py and the claims check have run)

1. **Like for like, Tether ranks near the top.** Tether holds almost only T-bills. Ranked against each country's *short-term* Treasury holdings (TIC Table 3, bills), Tether's directly held T-bills put it in the top 3 foreign holders (first look at Sep 2026: about 2nd, behind the Cayman Islands). Ranked against *total* holdings (bills, notes and bonds), it is around 19th. Report both; the headline uses the bills ranking and says so.
2. **It is already in the table.** Tether's T-bills show up in TIC under its home: British Virgin Islands until February 2025, then the unlisted remainder of "Total Latin America" (El Salvador is not listed separately). Test: does the TIC short-term figure for those lines track Tether's attested T-bills, quarter by quarter, from mid-2021 to Sep 2026?
3. **Growth.** Tether's T-bills went from about $15.3 billion (30 Jun 2021) to about $122.8 billion (30 Sep 2026), roughly 8×. Compare with the fastest-growing country lines over the same dates.
4. **Tether and Circle together.** Circle's USDC reserves (Circle Reserve Fund, managed by BlackRock) hold Treasuries directly plus overnight Treasury repo. Add Circle's directly held Treasuries to Tether's T-bills and rank the sum.

## What counts as "holding Treasuries"

- **Count:** T-bills (and any notes or bonds) the issuer owns outright. For Tether, the "U.S. Treasury Bills" line of each BDO reserves report. For Circle, "Total U.S. Treasury securities" in the Circle Reserve Fund plus any held outside it, from each monthly USDC examination report.
- **Do not count:** overnight or term reverse repos (cash lent against Treasury collateral; the Treasuries belong to the counterparty, and TIC does not count them as the lender's holdings either) or money market fund shares (Tether, 2021 to 2023). Tether's own headline "direct and indirect exposure" ($132.4 billion at Sep 2026) adds overnight repos; quote it once, labelled as Tether's figure, and never rank it.
- **Dates:** Tether reports quarter-ends (30 Jun 2021 onward with a T-bill line). Circle reports two dates a month; use the date closest to month-end. TIC is end-of-month. Compare like dates only, never interpolate.
- **Double counting:** because Tether is already inside a TIC line, the race shows Tether as its own bar *and* marks the TIC line it sits in. A note under the chart says the two overlap. The ranking of "if Tether were a country" removes Tether's attested T-bills from the BVI / Latin America line before ranking (sensitivity: rank with and without that subtraction).

## Data (primary sources, all verified 2026-12-04 unless marked)

- **TIC Table 3, US Treasury securities held by foreign residents, every country, monthly, from 2020-01**: total, long-term and short-term holdings. https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table3.txt (latest month 2026-09). This replaces the Major Foreign Holders table as the main source because it has every country (including British Virgin Islands and Total Latin America) and splits bills from notes and bonds.
- **TIC Major Foreign Holders (Table 5) and its history**: https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt and https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/mfhhis01.txt (monthly, 2000 to 2025). Used to reconcile: Table 3 totals for the major holders should match Table 5.
- **Tether reserves reports with the BDO Italia assurance opinion**, quarterly, listed on https://tether.to/en/transparency/ (Reports tab; PDFs on assets.ctfassets.net). Available: Feb, Mar, Jun, Sep, Dec 2021 (Moore Cayman, then BDO), every quarter 2022 to Q3 2026. T-bill line present from 30 Jun 2021 ($15.28 billion) and in the 30 Sep 2026 report ($122.84 billion). The Feb and Mar 2021 reports give no machine-readable T-bill figure (the breakdown is an image); Tether enters the race at Q2 2021.
- **Circle USDC monthly examination reports**, https://www.circle.com/transparency (PDFs on 6778953.fs1.hubspotusercontent-na1.net), monthly 2018 to October 2026. From 2023 they list every Treasury in the Circle Reserve Fund with its maturity and fair value; 2021 reports give a category breakdown (e.g. June 2021: US Treasuries 3.7 billion). The PDFs are protected against editing and their tables extract with shifted columns: parse each with a check that the rows add to the stated totals.
- **Circle Reserve Fund (USDXX) SEC Form N-MFP3**, monthly CUSIP-level holdings, filed by BlackRock Funds (CIK 844779) on EDGAR. Independent check on Circle's figures.
- **Treasury bills outstanding** (to express Tether's holdings as a share of the bill market): Monthly Statement of the Public Debt via the Fiscal Data API. UNVERIFIED: confirm the endpoint and the bills field before use.

Not committed: data/raw/ (PDFs and TIC files) is rebuilt by fetch.py.

## Format

Chart story.

- **Hero: bar-chart race of short-term Treasury holdings (bills), quarter-ends, Q1 2020 to Q3 2026** (27 frames), top 12, every country from TIC Table 3. Tether is the one highlight; Circle is the comparison entry (ink-2, labelled, no second accent). Tether and Circle are absent until their first T-bill figure (Tether Q2 2021, Circle when its reports first itemise Treasuries) and the pinned row says so. At 600 ms per frame the race runs about 16 s, inside the 20 s video cap. The British Virgin Islands and "Latin America, unlisted" rows get a one-line marker when Tether moves (Q1 2025). Export the race as the X video (pnpm assets) and its final frame as the OG image.
- **Second chart: the fingerprint.** Two lines, quarterly, mid-2021 to Q3 2026: Tether's attested T-bills, and TIC short-term holdings of British Virgin Islands + unlisted Latin America. If they track, that is the proof that Tether is already in the table. If they do not, the chart says so and the story leans on finding 1.
- 3 to 5 short paragraphs, the total-holdings ranking in one sentence, the repo caveat, and a sources drawer.

## Skin

Treasury paper: banknote-green and off-white, fine-line engraved-style details, serif figures for the numbers. Restrained, so the chart does the work. This skin does not exist yet: it is a kit addition (spec in AIM.md), with a colour check against the green that means "good" across the series. The project stays on `instrument` until the skin lands.

## Claims to verify

Every number the headline, card or thread relies on. Values marked DRAFT are not computed yet.

1. Tether's directly held US T-bills at 30 Sep 2026: $122.84 billion (BDO-assured reserves report).
2. Tether's T-bills at 30 Jun 2021: $15.28 billion (reserves report).
3. Growth multiple Jun 2021 to Sep 2026 (DRAFT, derived from 1 and 2).
4. Tether's rank among foreign holders of short-term Treasuries, Sep 2026 (DRAFT).
5. Tether's rank among foreign holders of total Treasuries, Sep 2026 (DRAFT).
6. Change in British Virgin Islands short-term holdings, Feb to Mar 2025 (DRAFT; first look −$80.9 billion).
7. Change in Latin America short-term holdings, Feb to Mar 2025 (DRAFT; first look +$87.6 billion).
8. Unlisted Latin America short-term holdings, Sep 2026 (DRAFT; first look about $104 billion).
9. Circle's directly held Treasuries at end Sep 2026 (DRAFT).
10. Tether + Circle combined rank, short-term, Sep 2026 (DRAFT).
11. Tether's headline "direct and indirect" figure at 30 Sep 2026: $132.4 billion (Tether's own figure; quoted, never ranked).

## Scope cut

- No monthly race: Tether reports quarterly, so quarter-end frames are the honest cadence.
- No yield-impact analysis (BIS Working Paper 1270 covers it); cited in one line only.
- No other stablecoins (PayPal USD, Ethena and others are small or report differently).

## Decisions

- Tether and Circle appear as two separate entries in the race (Circle as the comparison, not a second accent).
- The race starts in 2020 (Q1 2020), so the countries are in place before the stablecoins arrive.
- Cleared under my employer's social media policy.
