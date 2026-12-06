# Day 2: Street Ticker

_Rewritten by /aim on 2026-12-04. Kofi's original is `PLAN.v0.md`; the reasons for each change are in `AIM.md`._

## Story

Every street in England and Wales, priced like a stock. Type your postcode and see your street's chart since 1995: how it has performed, how it compares with the rest of your postcode district, your borough and England and Wales, and whether it has beaten them. Then the leaderboard: the best- and worst-performing streets in the country.

The point: house prices are the biggest investment most people will ever make, yet we talk about them at the level of "London" or "the North". The real returns happen street by street, and the data to see that has been public for 30 years.

What changes from v0: a street with 10 resales is a noisy stock, and the honest version shows the noise. Each street's line is estimated with the field's standard repeat-sales method, pulled toward its district's index in proportion to how little data it has, and drawn with an uncertainty band. The leaderboard ranks those honest estimates, so the "best street in the country" is a street whose result survives its own error bars, not the luckiest ten sales.

## Outcome

People buying or selling a home in England and Wales look up their own street's 30-year return, with its uncertainty, instead of a regional average; local reporters cite the street leaderboard; and the street-level index is published as an open dataset others reuse.

## Finding I hope is true

- The best-performing street since 1995 returned X% (Y× its 1995 value), and it is somewhere people wouldn't guess. Ranked on the shrunk estimate, so it is not a small-sample fluke.
- Streets a few hundred metres apart (ONSPD coordinates, at most 400 m between street centroids) have had very different returns. One neighbouring pair differs by Z percentage points a year, with intervals that do not overlap.
- N streets (share S%) did not beat CPI inflation over the period they are indexed.
- The street index predicts 2025–26 resale prices better than the district index (holdout test). If it doesn't, the street-level story is mostly noise and the page says so.

All numbers are placeholders until the analysis is done. Each one is a claim in `project.json` (placeholder values and text until measured).

## Data (all opened and checked on 2026-12-04; see AIM.md for what is unverified)

- **HM Land Registry Price Paid Data, complete file** (`pp-complete.csv`, 5,557,070,694 bytes, last modified 27 Nov 2026): https://price-paid-data.publicdata.landregistry.gov.uk/pp-complete.csv (page: https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads). 15 columns, no header: id, price, date, postcode, property type (D/S/T/F/O), old/new, duration (F/L), PAON, SAON, street, locality, town, district, county, PPD category. OGL v3.0, attribution "Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0." The address fields carry Royal Mail PAF / Ordnance Survey rights; Land Registry's terms allow display "for the purpose of providing residential property price information services", which is what this is. Credit both on the page.
- **ONS CPI index, D7BT** (CPI INDEX 00: ALL ITEMS 2015=100, monthly from Jan 1988, latest Oct 2026): CSV at https://www.ons.gov.uk/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7bt/mm23. Use CPI, not CPIH: CPIH contains owner-occupier housing costs, so deflating house prices by it is partly circular.
- **ONS Postcode Directory, November 2026** (ONSPD_NOV_2026.zip, 254,225,335 bytes, public, OGL): https://www.arcgis.com/sharing/rest/content/items/c30935856807445cb57da840abf54b29/data. Fields used: `pcds`, `doterm` (terminated postcodes are kept, which matters for 1995 sales), `lad26cd` (local authority), `rgn26cd`, `lat`, `long`. Attribution: "Contains OS data © Crown copyright and database right 2026; Contains Royal Mail data © Royal Mail copyright and database right 2026; Source: Office for National Statistics licensed under the Open Government Licence v.3.0."
- **UK House Price Index, full file, September 2026** (35 MB CSV): https://publicdata.landregistry.gov.uk/market-trend-data/house-price-index-data/UK-HPI-full-file-2026-09.csv. Monthly, by local authority (`AreaCode`), with `Index` and `FlatIndex`, `DetachedIndex`, `SemiDetachedIndex`, `TerracedIndex`. Used only for reconciliation, never on the page as our number.

### Cleaning rules (fixed before looking at results)

- Category A only (Kofi's decision, kept). Note the break: category B exists only from October 2013, so before then repossessions and company sales sit inside A. Run the district index once with A+B after Oct 2013 as a sensitivity check and report the difference in `methods`.
- Property identity: normalised SAON + PAON + street + town, with postcode as a tiebreak, not the key (UNVERIFIED whether old sales carry their as-at-sale or current postcode; matching on the address avoids the question).
- Repeat-sale pairs: consecutive sales of the same property. Drop pairs held under 6 months (flips and refurbishments), pairs whose property type changed between sales, and pairs whose duration changed (freehold/leasehold, e.g. a house split into flats). Keep pairs whose first sale was a new build but flag them; run the index with and without them.
- Trim pairs whose annualised log return is beyond 5 median absolute deviations of their district-period distribution (typos, non-market sales that slipped into A).
- Flats (F) and houses (D, S, T) indexed separately (Kofi's decision, kept). Other (O) dropped.
- Registration lag: UK HPI says first estimates rest on about 40% of eventually registered sales. End the index at the last month with complete registration (measure where monthly counts fall off; expect about 6 months before the file date) and say so on the page.
- Street identity: normalised street name + postcode district (outward code). A street spanning two districts becomes two series, each labelled with its district; that matches how the reader searches (by postcode).

## Method

1. **District index (the market).** Case–Shiller weighted repeat sales (Case and Shiller 1987, 1989), annual periods 1995 to the last complete year plus the current partial year, per postcode district and property group. Stage 1 is Bailey–Muth–Nourse (1963) OLS of log price ratios on time dummies; stage 2 regresses squared residuals on holding interval; stage 3 reweights by 1/(a + b·interval). The same estimator gives local-authority and England-and-Wales indices. Districts with few pairs in some years get a ridge penalty on year-to-year changes (smoothing toward the neighbouring years), and their rows say so.
2. **Street index (the ticker).** Within each district, one sparse weighted regression with the district's time dummies plus, for each street, piecewise-linear deviations from the district over four fixed periods (1995–2001, 2002–2007, 2008–2015, 2016–latest), with a ridge penalty on the deviations. The penalty is the empirical-Bayes variance ratio (residual variance / between-street variance of the deviations, estimated per region), so a street with 10 pairs sits close to its district and a street with 200 pairs follows its own data (the same partial pooling as Goetzmann's 1992 Bayesian repeat-sales estimator and Francke's hierarchical trend models). Each street gets its index, an 80% interval from the posterior variance, its pair count and the number of distinct homes.
3. **What the reader sees per street.** Index line (1995 = 100, or first indexed year), total and annualised return over the street's indexed span and over the common 1995–latest span, excess return over its district and borough per year with an 80% interval, and the nominal/real toggle (deflated by CPI D7BT, month-matched).
4. **Leaderboard.** Ranks the shrunk annualised return over the common span, separately for flats and houses, nationally and by region. A street enters only with ≥10 repeat sales (Kofi's rule) and pairs covering both the first and last periods. "Closest neighbours, biggest gap": pairs of streets with centroids (mean ONSPD lat/long of their postcodes) within 400 m whose 80% intervals do not overlap, ranked by the gap.
5. **Checks a stranger can rerun.**
   - Reconciliation: our local-authority repeat-sales index vs UK HPI (`Index`, and `FlatIndex` for flats) for every LA, cumulative growth Jan 2005–latest. Report the correlation across LAs and the median gap; explain the gap (repeat sales exclude first sales of new builds and count improvements as growth; UK HPI is a hedonic index that includes new builds).
   - Holdout: refit with sales up to Dec 2024, then predict the second price of every 2025–26 repeat sale from its first price using (a) the England and Wales index, (b) the district index, (c) the street index. Report median absolute log error for each. This is the test of whether street-level numbers carry information.
   - Sanity: the England and Wales index from our pairs should track UK HPI England and Wales within a few points; if not, stop and find out why before building the page.

Tools: Python with uv, DuckDB (parse and pair 30m rows), Polars, SciPy sparse least squares (`lsqr`) for the per-district regressions. No new npm dependencies.

## Format

Lookup app, terminal skin.

- A postcode box above the fold. The reader types a postcode (or an outward code); the outward code names the partition, so the app fetches one district file from R2 and lists that postcode's streets. No national name index (one would be about 15 MB). Street-name search goes through the district file once the district is known.
- The result is the street's index as a **line with an 80% band**, the district and borough lines in grey for comparison, the street's total and annualised return, and its excess return over the borough with its interval. No candlesticks (there is no open/high/low/close for a street; it would imply precision that isn't there) and no "beta" (a street's sensitivity to its borough cannot be estimated from 10 resales; excess return with an interval says the same thing honestly).
- Every leaderboard street gets a prerendered URL and its own social image ("Acacia Road is up 412% since 1995, 3.1 points a year ahead of Hackney"). Other streets get a shareable URL rendered on demand.
- Leaderboard page: best and worst streets nationally and by region, flats and houses, plus "closest neighbours, biggest gap".
- An "about these numbers" block: pair counts, the interval, the holdout result, and the reconciliation with UK HPI.

### Storage and sizes (estimates from the file size and national totals; measure in build.py and replace)

- About 30m rows (5.56 GB at about 180 bytes a row), about 28.5m category A; about 16m distinct homes, so about 12m consecutive repeat-sale pairs before filters, about 11m after.
- About 2,300 postcode districts in England and Wales; about 700k street–district combinations with a sale; an estimated 200k to 400k street series (flats and houses together) with ≥10 repeat sales, central guess 300k.
- Per street, compact JSON: key, name, group, pair and home counts, annual index for up to 32 years (integers, ×10), 80% band as one half-width per period, summary returns: about 400 bytes. Per district file: its streets plus the district and borough index lines plus a postcode→streets map (about 480 postcodes a district): average about 60 KB raw, about 15 KB gzipped; the largest districts about 4 to 5 times that (about 300 KB raw, about 70 KB gzipped).
- Total on R2: about 130 MB raw JSON (about 35 MB gzipped) across about 2,300 files, plus the open dataset (Parquet, one row per street-year, about 40 MB). Well inside the R2 free tier (10 GB-month storage, 1m writes, 10m reads a month, free egress).
- Committed under `data/public/` (1 MB lookup budget): the district list, the leaderboards and the headline figures only.
- Bucket `street-ticker-bucket`: needs a public custom domain (a DNS change: Kofi), a CORS rule for keymetrics.world, and an upload token (Kofi). Upload gzipped files with `Content-Encoding: gzip`.

### Kit work this needs (outside the project folder; not done by /aim)

- `lookupKeys` prerenders every key as a page and a card: 300k streets would not build. Prerender leaderboard keys only and render the rest on demand.
- `readPartitionedIndex` / `readPartitionedRow` read from local `public/`; R2-hosted partitions need a fetch-based reader with an absolute partition URL.
- `LookupRow` carries one `value`; a street needs a series with a band and comparison lines.
- The partitioned matcher loads a national name index on first focus; this project needs postcode → outward code → partition instead.

## Skin

Trading terminal: mono numerals, green and red, a ticker-style header ("SW1A-DOWNING ST ▲ 4.2%"). Still clean and readable, not a Bloomberg cosplay. Green and red only on excess return against the borough (good/bad for an owner), per the kit's colour rule.

## Decisions

- A street needs at least 10 repeat sales to get a chart or a leaderboard place. (Kept. AIM.md argues the leaderboard also needs the precision rule above; with shrinkage, 10 is a reasonable floor for a chart.)
- Show nominal returns by default, with a toggle for real (inflation-adjusted, CPI D7BT) returns. (Kept.)
- Split flats and houses: separate charts, indices and leaderboards. (Kept.)
- Category A only. (Kept, with the 2013 break documented and tested.)

## Cut to fit one day

- Annual periods only for streets (no quarterly street lines).
- No map on day one: coordinates are used for the neighbour pairs, not drawn.
- No live monthly refresh: the build is rerunnable, and a refresh is a later day's job.

## Claims to verify

Every number the headline, page, card or thread relies on. Mirrored in `project.json` `claims`.

1. `pairs-total`: repeat-sale pairs used, after filters.
2. `streets-indexed`: street series with ≥10 repeat sales (flats and houses).
3. `ew-return`: England and Wales repeat-sales index change, Jan 1995 to the last complete month, nominal.
4. `cpi-change`: CPI D7BT change over the same months.
5. `best-street-return`: the top street's shrunk total return over the common span.
6. `best-street-excess`: the top street's annual excess return over its borough.
7. `neighbour-gap`: the biggest gap in annualised return between two streets within 400 m, both intervals non-overlapping.
8. `below-cpi-share`: share of indexed streets whose real return over their indexed span is below zero.
9. `hpi-reconciliation`: correlation across local authorities between our index and UK HPI, cumulative growth 2005–latest.
10. `holdout-error-street` and `holdout-error-district`: median absolute log error predicting 2025–26 resales.

## Reframe (Kofi, 2026-12-05)

After the crew's statistics fixes, the v3 data showed that street-level returns mostly can't be told apart: 694 house streets are joint first, and only 0.15% of pairs of house streets within 400 m have 80% ranges that don't overlap. Kofi's decision: Day 2 is about the best and worst postcode districts.

- The story, title, card, boards and thread are about districts: best and worst nationally and by region, houses and flats separately, ranked on the district repeat-sales index's annualised change 1995 to April 2026, each with an 80% interval (pairs bootstrap of the whole E&W → local authority → district chain), a minimum-pairs rule and joint ranks where intervals overlap the leader's bound.
- The street lookup stays as the app: type your postcode, see your street's line inside its district, with its band and whether it clearly differs from its district. A district's own page answers postcodes whose street has no line.
- "Streets that clearly break away": streets whose 80% interval of excess over their own district excludes zero, best and worst, with counts; the share that moves with its district is a headline.
- Unchanged: the data, the street model (v3), the real-terms toggle, the checks.
