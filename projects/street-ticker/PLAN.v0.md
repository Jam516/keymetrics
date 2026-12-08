# Day 2: Street Ticker

## Story

Every street in England and Wales, priced like a stock. Type your postcode and see your street's chart since 1995: how it's performed, how it compares with the rest of your borough, and whether it's beaten the market. Then the leaderboard: the best- and worst-performing streets in the country.

The point: house prices are the biggest investment most people will ever make, yet we talk about them at the level of "London" or "the North". The real returns happen street by street, and the data to see that has been public for 30 years.

## Finding I hope is true

- The best-performing street since 1995 returned X% (or Y× its 1995 value), and it's somewhere people wouldn't guess.
- Streets a few hundred metres apart have had wildly different returns. One pair of neighbouring streets differs by Z percentage points.
- Some streets have barely beaten inflation in 30 years.

All numbers are placeholders until the analysis is done.

## Data

- **HM Land Registry Price Paid Data**: every residential sale in England and Wales since January 1995. It's the complete file (about 30m rows), with price, date, postcode, street, property type, new-build flag and tenure. Published monthly under the Open Government Licence.
- Keep standard market sales only (category A). Drop the additional price paid entries (category B, e.g. repossessions, buy-to-let company sales).
- **ONS CPI** for the real (inflation-adjusted) returns toggle.
- **Postcode lookup** (ONS Postcode Directory or similar) to map postcodes to boroughs and get coordinates for maps.

Method: use a repeat-sales index (the same homes sold more than once) rather than average prices, so a street's "return" isn't distorted by what mix of homes happened to sell. Set a minimum number of repeat sales before a street gets a chart or a leaderboard place.

## Format

Lookup app.

- A postcode box above the fold. The result is your street as a candlestick or line chart since 1995, its total and annualised return, its "beta" against the borough, and a comparison with the borough and England and Wales.
- Every result has its own shareable URL and its own social image ("My street is up 412% since 1995").
- A leaderboard page: best and worst streets nationally and by region, plus a "closest neighbours, biggest gap" list.
- Data is partitioned by postcode district so a lookup loads one small file. No database.

## Skin

Trading terminal: mono numerals, green and red, a ticker-style header ("SW1A-DOWNING ST ▲ 4.2%"). Still clean and readable, not a Bloomberg cosplay.

## Decisions

- A street needs at least 10 repeat sales to get a chart or a leaderboard place.
- Show nominal returns by default, with a toggle for real (inflation-adjusted, using CPI) returns.
- Split flats and houses: separate charts, indices and leaderboards.
