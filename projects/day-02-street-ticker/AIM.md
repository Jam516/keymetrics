# AIM: Street Ticker

**Outcome:** People buying or selling a home in England and Wales look up their own street's 30-year return, with its uncertainty, instead of a regional average, and local reporters cite the street leaderboard.
**Durable leftover:** An open street-level repeat-sales index for England and Wales (one row per street, property group and year, with intervals and pair counts) as Parquet and CSV on R2 under the source licences, plus a rerunnable district- and LA-level repeat-sales pipeline that later days (and anyone) can reuse.

## Altitude

- **After it ships:** a reader checks their street before an offer or a sale; a local paper writes "the best-performing street in Leeds"; a housing economist downloads the street file.
- **One level up:** the deliverable is a lookup; the outcome is that street-level price history becomes a normal thing to check, like a school's Ofsted rating. That only lasts if the numbers survive scrutiny from the first estate agent or economist who looks, hence the depth changes below.
- **Who would share it:** local press and property journalists (the leaderboard and "neighbours, biggest gap" are ready-made local stories), housing economists on X (only if the method is named and the uncertainty is shown; a raw 10-sale street index would get the opposite kind of attention), and estate agents who would quote a street's figure.

## Fields and what a top practitioner would do

**1. House price index construction (real estate economics).**
1. Would not compute a per-street index from 10 pairs on its own; would estimate a market (district) index with Case–Shiller weighted repeat sales and model streets as shrunk deviations from it, with intervals.
2. Rawest material: the full Price Paid file, every transaction since 1995, not the UK HPI aggregates. Already in hand.
3. Methods: Bailey–Muth–Nourse (1963) repeat-sales regression; Case–Shiller (1987, 1989) three-stage weighted repeat sales with interval-dependent heteroskedasticity; partial pooling of small samples (Goetzmann 1992 Bayesian repeat sales; Francke's hierarchical trend models), implemented as a ridge penalty set by empirical Bayes; standard pair filters (short holds, type changes, outliers).
4. Independent checks: reconcile LA-level indices with UK HPI (a hedonic index built by ONS and Land Registry, so a different method on the same transactions); a holdout test predicting 2025–26 resales.
5. Naive in v0: ranking streets on 10 sales (the leaderboard would be the luckiest small samples: the winner's curse); "beta" against the borough (not estimable per street); candlesticks (no OHLC exists for a street); comparing an asset-price change with "the market" without saying it excludes rent, costs, and improvements; ignoring the registration lag in the latest months.

**2. Spatial lookup at national scale (web data engineering).**
1. Would key the partition on the postcode outward code the reader types, so one small file answers a lookup, and prerender only the pages that will be shared.
2. Rawest material: ONSPD (every postcode, live and terminated, with LA and coordinates), not a geocoding API.
3. Tools: DuckDB for the 30m-row pairing, sparse least squares per district, gzipped JSON on object storage with a CDN.
4. Check: measure the largest district file and the cold fetch time from R2 at 375 px on a throttled connection.
5. Naive in v0: assuming the kit's partitioned lookup scales to 300k keys (it prerenders every key and loads a national name index).

## Changes to the plan

| Change | Lever | Why a top practitioner would do this | Effort |
| --- | --- | --- | --- |
| Outcome stated: readers check their street with its uncertainty; press cites the leaderboard; open dataset | altitude | Sets the bar the numbers must clear (scrutiny by economists and agents) | S |
| Publish the street index as an open dataset (Parquet/CSV on R2) | altitude | Leaves something reusable; nobody publishes a street-level repeat-sales index for E&W | S |
| District index by Case–Shiller weighted repeat sales (BMN first stage), same estimator for LA and E&W | depth | The field's standard; v0 named "repeat sales" but no estimator | M |
| Street index as ridge-shrunk piecewise deviations from the district (empirical Bayes), with 80% intervals | depth | 10 pairs cannot support an independent 30-year index; partial pooling is the standard fix | L |
| Leaderboard ranks the shrunk estimate over a common span; neighbours must be within 400 m with non-overlapping intervals | depth | Removes the winner's curse; otherwise the "best street" is noise | S |
| Drop "beta" and candlesticks; show excess return over district/borough with an interval, and a line with a band | depth | Beta and OHLC imply precision that 10 resales cannot give | S |
| Pair filters fixed in advance: <6-month holds, type or tenure changes, MAD outlier trim, new-build first sales flagged and tested | depth | Flips, conversions and typos dominate small samples | S |
| Match properties on address (SAON+PAON+street+town), not postcode | depth | Postcodes are recoded over 30 years; matching on them loses pairs | S |
| End the index at the last fully registered month | depth | UK HPI says first estimates use about 40% of eventual registrations; the latest months are biased | S |
| Document and test the Oct 2013 category B break | depth | Category A means different things before and after 2013 | S |
| Deflate with CPI D7BT, not CPIH (month-matched) | depth | CPIH includes housing costs, partly circular for house prices | S |
| Reconcile LA indices with UK HPI; holdout test street vs district vs E&W on 2025–26 resales | depth | A second source and an out-of-sample test are the only proof the street numbers carry information | M |
| Partition by outward code on R2, gzipped; prerender leaderboard keys only; postcode-first search | altitude | Makes "every street" deployable; 300k prerendered pages and a 15 MB index would not ship | M |
| Unreasonable target: every street with ≥10 resales in E&W (est. 200k–400k series), one ≤ ~70 KB gz fetch per lookup, holdout-tested | altitude | The national version is the story; a city sample would not be | — |

## Unreasonable target

Every street in England and Wales with at least 10 repeat sales, flats and houses separately (an estimated 200k to 400k series), each with a 30-year shrunk index and an 80% interval; any of about 1.1m postcodes answered by one gzipped R2 file (about 15 KB on average, at most about 70 KB) in under 300 ms; and a published holdout test showing whether the street index predicts 2025–26 resale prices better than the district index.

## Argument against one of Kofi's decisions (kept in the plan)

**"≥10 repeat sales" as the leaderboard rule.** As a floor for showing a chart, 10 is fine once the line is shrunk toward the district and drawn with its band. As the rule for a national leaderboard, it is not enough: among 300k streets, the top of a list ranked on raw 10-pair returns is dominated by sampling noise (a single refurbishment flip can add several points a year). The plan keeps ≥10 as the entry rule and adds two things: rank on the shrunk estimate (which already discounts small samples), and require pairs in both the first and last periods. If Kofi wants a simpler rule, ≥30 pairs for the leaderboard is the alternative; it costs coverage in rural areas.

A second, smaller point on **category A only**: before October 2013, category B did not exist, so repossessions and company sales are inside A. Category A only is still right for "what did ordinary sales do", but the series changes definition in 2013; the plan tests the size of that break.

## Considered and rejected

- Hedonic street index: PPD has property type, new-build and tenure only (no floor area, rooms or condition), so a hedonic model at street level would be mostly mix noise. Repeat sales controls for the home itself; that is why it is the right tool here. Hedonic stays in as the UK HPI cross-check.
- Joining EPC floor area to adjust for extensions (improvement bias): the right move for a research paper, but the address match is a project of its own and EPC data needs registration to download. Stated as a caveat instead.
- Quarterly street lines: too few pairs per street-quarter; annual only.
- Total return (rental yield plus price): no public street-level rent data; the page says "price return" and does not compare with stocks.
- A national street-name index for search: about 15 MB; postcode-first search avoids it.
- A map of every street on day one: coordinates are used for the neighbour test; the map is a later day.
- Comparing with the FTSE as "the market": different asset, different costs and leverage; the comparison is with the district, borough and England and Wales.

## Verified (opened 2026-12-04)

- Price Paid Data complete file: https://price-paid-data.publicdata.landregistry.gov.uk/pp-complete.csv (5,557,070,694 bytes, Last-Modified 27 Nov 2026); columns and category A/B definitions (B from October 2013): https://www.gov.uk/guidance/about-the-price-paid-data; OGL attribution and the PAF/OS address-rights terms: https://www.gov.uk/government/statistical-data-sets/price-paid-data-downloads.
- CPI D7BT, monthly from Jan 1988, latest Oct 2026 = 144.9 (2015=100), released 18 Nov 2026: https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7bt/mm23; CSV via `/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7bt/mm23` (fetched).
- ONSPD November 2026: ArcGIS item c30935856807445cb57da840abf54b29, public, ONSPD_NOV_2026.zip, 254,225,335 bytes (HEAD on the download). Field names (`pcds`, `doterm`, `lad26cd`, `rgn26cd`, `lat`, `long`) confirmed on the August 2026 hosted table. Licence and attribution lines: https://www.ons.gov.uk/methodology/geography/licences.
- UK HPI full file September 2026: https://publicdata.landregistry.gov.uk/market-trend-data/house-price-index-data/UK-HPI-full-file-2026-09.csv (35,237,659 bytes; header includes `AreaCode`, `Index`, `FlatIndex`, `DetachedIndex`, `SemiDetachedIndex`, `TerracedIndex`). Method: hedonic regression, LA level with a 3-month moving average below region, first estimates on about 40% of registrations: https://www.gov.uk/government/publications/about-the-uk-house-price-index/quality-and-methodology.
- R2 free tier: 10 GB-month, 1m Class A, 10m Class B, free egress: https://developers.cloudflare.com/r2/pricing/.

## Unverified

- ONSPD November 2026 field names: confirmed on the August 2026 edition; check the Nov 2026 user guide in the zip (column names change with boundary years, e.g. `lad26cd`).
- Whether Price Paid postcodes on old sales are as at sale or current: test by counting addresses that appear under more than one postcode. The plan matches on address either way.
- The pre-2016 Land Registry HPI being a repeat-sales index (would allow a like-for-like reconciliation for 1995–2015): not confirmed on any page opened; the current UK HPI methodology page does not describe it.
- All size figures (30m rows, 12m pairs, 300k series, 15 KB per district gz, 130 MB total): estimates from the file size and national totals, not measured. The download was still running; build.py must measure and report them.
- Number of postcode districts in England and Wales (about 2,300): count from ONSPD.
- Whether R2 behind a custom domain compresses on the fly: the plan uploads pre-gzipped files with `Content-Encoding: gzip` so it does not depend on it. r2.dev URLs are not meant for production traffic (Cloudflare docs; not reopened today): use a custom domain.
- Whether ONSPD lat/long for terminated postcodes is good enough for street centroids in 1995-era estates: check the share of matched sales with `doterm` set.

## Blockers (need Kofi or a kit change; /aim did not make them)

- R2: public custom domain (DNS change, Kofi), CORS rule for keymetrics.world, upload token (Kofi).
- Kit lookup template, outside this folder: prerender only leaderboard keys (on-demand for the rest), fetch partitions from an absolute R2 URL at build and run time, allow a series with a band on a row, and postcode-first partition lookup instead of a national name index.
