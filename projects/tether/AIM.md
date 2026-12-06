# AIM: Tether, Sovereign Nation

**Outcome:** Journalists and Treasury-market analysts who cover stablecoins cite a like-for-like figure (Tether's T-bills against countries' T-bills) and stop treating Tether as something outside the official statistics: they learn it is already in TIC, as an unnamed Latin American holder.
**Durable leftover:** a small reusable dataset, `stablecoin_tbills.json` (Tether quarterly and Circle month-end directly held Treasuries, 2021 to 2026, each row with its report URL), plus the TIC Table 3 parser, which later days can reuse for any country question. Kit: a two-entity bar-chart race (highlight + comparison) and a `treasury` skin.

## Altitude

- **One level up:** the deliverable is a ranking. The outcome is a correct mental model: stablecoin issuers are now systemic buyers of T-bills, and the official data already counts them under offshore centres. That is what policy people (GENIUS Act reserve rules, Treasury borrowing advisers) and the BIS researchers who study stablecoin flows and bill yields care about.
- **Who shares it:** reporters on the Treasury market and crypto policy, the authors of BIS Working Paper 1270 (Ahmed & Aldasoro, "Stablecoins and safe asset prices"), TIC-watchers on X (Brad Setser's audience reads TIC country lines closely). The custodial-fingerprint chart is the part they cannot get elsewhere.

## Depth

Fields: international capital-flow statistics (TIC), and forensic reading of reserve attestations.

1. **What a top practitioner would add:** rank like for like (bills against bills: TIC Table 3 has a short-term column per country); refuse to count reverse repos as holdings; check whether Tether is already inside a country line before adding it as a new one; reconcile Table 3 against the published Major Foreign Holders table.
2. **Rawest material:** TIC Table 3 (every country, monthly, total / long-term / short-term from 2020-01), the BDO-assured Tether reserve PDFs themselves (not Tether's press releases), Circle's monthly examination PDFs, and the Circle Reserve Fund's N-MFP3 filings (CUSIP-level) as a cross-check.
3. **Methods and tools:** pdftotext extraction with row-sum checks (both issuers' PDFs extract with shifted columns), as-of-date matching (quarter-end to TIC month-end), residual calculation (Total Latin America minus listed countries), a structural-break check on the BVI series (Feb to Mar 2025), and a sensitivity ranking with and without removing Tether from its host line. Python with uv, standard library plus pdftotext on PATH; DuckDB optional.
4. **Independent check:** the custodial fingerprint itself. If BVI (to Feb 2025) then unlisted Latin America short-term holdings track Tether's attested T-bills, the two sources confirm each other. First look: BVI short-term fell $80.9 billion and Total Latin America short-term rose $87.6 billion from Feb to Mar 2025, the quarter Tether moved to El Salvador; unlisted Latin America short-term is about $104 billion at Sep 2026 against Tether's $122.8 billion. Second check: Circle Reserve Fund N-MFP3 against Circle's examination reports.
5. **Naive in the original plan:** (a) comparing Tether's bills with countries' *total* holdings, then caveating the maturity difference, instead of comparing bills with bills; (b) counting "direct and indirect" exposure (overnight repo, money market funds), which is Tether's own marketing figure and is not how TIC counts holdings; (c) adding Tether as a new entry without testing whether it is already in the table (a double count); (d) the Major Foreign Holders table alone, which hides BVI and the Latin America residual where Tether actually sits. Note: the kit's own demo (`kit/demo/scripts/treasury.mjs`) uses the $132.4 billion direct-plus-indirect figure against total holdings; Day 5 must not repeat it, and the demo's caption may want a fix later (outside this folder).

## Unreasonable target

The custodial reconciliation for every quarter from Q2 2021 to Q3 2026: Tether's attested T-bills against the TIC short-term figure of the line it sits in (BVI, then unlisted Latin America), 22 quarters, each with its report URL, published as the second chart and as a reusable dataset. Plus the hero race on all countries in TIC Table 3 (not the 40-odd major holders), quarter-ends from Q1 2020, ranked on bills.

## Changes to the plan

| Change | Lever | Why a top practitioner would do this | Effort |
| --- | --- | --- | --- |
| Rank on short-term Treasuries (bills) from TIC Table 3, total holdings as a secondary line | depth | Like for like: Tether holds only bills; first look moves it from about 19th (total) to about 2nd (bills) | S |
| Count only directly held Treasuries; repo and MMF shares excluded; $132.4 bn quoted once as Tether's own figure | depth | Repo collateral is not the lender's holding, in TIC or in accounting | S |
| New thesis: Tether is already in TIC (BVI to Feb 2025, unlisted Latin America since) | altitude | Turns "if it were a country" into a verifiable, surprising finding no one else has charted | M |
| Second chart: the custodial fingerprint, quarterly 2021 to 2026 | depth | Independent check between two unrelated sources | M |
| Remove Tether from its host line before ranking, with a sensitivity run | depth | Avoids double counting in the race | S |
| Quarter-end frames (27), not months; Tether from Q2 2021, Circle from its first itemised report | depth | Tether reports quarterly; never interpolate an attestation | S |
| Parse the PDFs, not press releases; check every table's rows sum to its total | depth | Both issuers' PDFs extract with shifted columns (seen in Circle Dec 2024 and Oct 2026, Tether Sep 2025) | M |
| Circle as the comparison entry (ink-2), not a second highlight | altitude | Kit chart grammar: one accent; keeps Tether the story | S |
| Publish `stablecoin_tbills.json` with per-row report URLs | altitude | Durable leftover others can reuse and update | S |
| `treasury` skin as a kit addition, colour-checked against `--k-good` | altitude | Kofi's design, without breaking the series' "green means good" rule | M (kit) |

## What the hero needs from the kit

`BarChartRace` (kit/numbers/bar-chart-race.tsx, documented at /kit/numbers) exists and the chart-story recorder already plays it for the video. Day 5 needs three additions, to be built in the kit, not in this folder:

1. **A `compare` entity** (Circle) drawn in `--k-ink-2` with an ink label, alongside the one `highlight`; and pinning for both when they rank below `top` (today only the highlight is pinned).
2. **A per-entity note for missing periods** (Tether before Q2 2021, Circle before its first itemised report), since `missingNote` is a single string for the highlight.
3. **One in-race annotation** (a marker on BVI / Latin America at Q1 2025), or else that note sits in the ChartFrame subtitle.

`holdMs` is already a prop: 600 ms × 27 frames ≈ 16 s, inside the 20 s video cap in `kit/cli/assets.mjs`. If the kit work slips, fall back to the existing single-highlight race (Tether only) and put Circle in the second chart.

## Treasury skin (kit addition; spec only, not built)

- **id / name:** `treasury` / Treasury Paper. Spirit: the paper and engraving of a banknote, restrained.
- **Paper and hero:** hero band in currency-paper off-white, about `oklch(0.965 0.012 95)`, ink stays the skeleton ink; page body unchanged.
- **Accent:** intaglio green, about `oklch(0.40 0.07 165)` (dark, low chroma; contrast about 8:1 on paper). `--k-accent-ink` the same or darker; `--k-accent-soft` a pale green tint for the hero stat ground.
- **Display face:** a serif with lining tabular figures, e.g. Source Serif 4 via next/font/google (no new npm dependency); not Newsreader, which Textile uses.
- **Motif (one):** a fine-line guilloche/engraved hatch as a data-URI SVG, in `--k-hero-texture` and carried into `--k-frame-rule-image` and `--k-card-bar`.
- **Risk: collision with `--k-good`.** `--k-good` is `oklch(0.52 0.14 150)`, also green. A rough OKLab estimate puts the proposed accent about 0.15 away from `--k-good` and about 0.2 from `--k-cat-3` teal `#009589`, above the 0.10 threshold, but this is an estimate, not the validator. The bigger risk is meaning: on this series green means "good", and a green Tether bar could read as approval. Required before use: run `validate_palette.js` with `--pairs all`, check it against every other skin's accent, and confirm the Day 5 page shows no good/bad colour (no `better` deltas). Fallback if it fails: keep banknote green only in the hero band, motif and card bar, and make the data accent a near-black engraving ink so the race highlight is not green.

## Considered and rejected

- Monthly frames: Tether has no monthly figures; interpolating an attestation would invent numbers.
- Starting Tether in Q1 2021: the Feb and Mar 2021 reports show the breakdown only as an image (no T-bill figure extracts); Q2 2021 is the first verified figure.
- Adding PayPal USD, Ethena and others: small or not comparable; adds rows, not truth.
- A yield-impact estimate: BIS Working Paper 1270 already does it with daily data and an instrument; cite it, do not redo it in a day.
- Ranking Tether's "direct and indirect" exposure: double counts repo collateral.

## Verified sources (opened 2026-12-04)

- TIC Table 3, all countries, monthly from 2020-01, latest 2026-09, with short-term column: https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table3.txt (BVI and Total Latin America rows confirmed; El Salvador is not listed separately).
- TIC Table 5 (latest 2026-09) https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt and history https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/mfhhis01.txt (2000 to 2025, monthly, with Treasury Bills sub-rows). Note: `kit/demo/.raw/mfh.txt` is an old file ending Jan 2023; do not use it.
- Tether reserves reports, list via https://tether.to/en/transparency/ (JS page; links in its Gatsby page data). Opened: 30 Jun 2021 (T-bills $15,279,528,705), 31 Dec 2021 (T-bills $34,527,886,113), 30 Sep 2025, 30 Sep 2026 (T-bills $122,839,738,995; overnight reverse repo $9,518,706,336; term reverse repo $7,177,537,907). Quarterly from Q2 2021 to Q3 2026 confirmed in the list.
- Tether's relocation to El Salvador, announced January 2025 (Tether news and wire coverage).
- Circle USDC monthly examination reports, https://www.circle.com/transparency: 98 USDC PDFs listed, monthly 2019 to October 2026 (2018 Oct to Dec only). Opened June 2021 (category breakdown) and October 2026 (Circle Reserve Fund itemised; report dates 23 and 30 Oct 2026).
- Circle Reserve Fund N-MFP3 filings by BlackRock Funds (CIK 844779) on EDGAR full-text search, 2024 to Nov 2026.
- BIS Working Paper 1270: https://www.bis.org/publ/work1270.htm

## Unverified

- BlackRock USDXX product page https://www.blackrock.com/cash/en-us/products/329365/ returned 403 to automated fetch; confirm in a browser that daily holdings download.
- Which Circle report first itemises Treasuries held directly (2021 to 2022 reports give categories only; the fund-level listing appears by 2023): check the 2022 PDFs.
- Whether TIC Table 3 short-term holdings for a custodian line match the issuer's T-bills at all dates; the Jun 2024 BVI jump (+$49.5 bn short-term in one month) is larger than Tether's growth that quarter and needs explaining before the fingerprint chart is trusted.
- Treasury bills outstanding (Monthly Statement of the Public Debt, Fiscal Data API): endpoint and field not opened.
- That El Salvador sits inside TIC's "Total Latin America" residual rather than another aggregate: confirm in the TIC country-code list.
