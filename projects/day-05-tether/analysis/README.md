# Analysis: Day 5, tether

Notebooks, SQL and scripts that explore the data. The fact-checker never
reads this folder: every number the page states must also be a claim in
`project.json`, re-derivable from the raw source alone.

- `../fetch.py` recreates `../data/raw/` (gitignored, never committed).
- `../build.py` writes `../data/public/` (committed; budget 200 KB). Needs `pdftotext` on PATH.
- `tic.py`: TIC Table 3 parser, the SHL survey Table A7 reader (`shl_table_a7`), region membership (from the TIC country-code list), the
  Latin America remainder, and the Table 5 / MFH history reconciliation.
- `tether.py`: Tether's quarterly figures, read by hand from each PDF, with the page; `verify()`
  re-checks on every build that each figure is on its page and that the cash-and-equivalents
  lines add to the subtotal (the PDFs extract with a shifted value column, so the row-sum check
  is what ties each number to its label).
- `circle.py`: Circle's quarter-end Treasuries from the USDC examination reports (`pdftotext -raw`;
  CUSIP rows must add to the totals) and the Circle Reserve Fund N-MFP3 cross-check.

## What the reconciliation shows (built 2026-12-04)

Tether's attested T-bills against the TIC short-term (bills) line that should contain them,
US$ billion. Host line: British Virgin Islands (BVI) to Feb 2025, then "Latin America, unlisted"
(Total Latin America minus the 12 listed countries; El Salvador, code 31089, is in it).

| Quarter | Tether bills | BVI bills | LatAm unlisted bills | Host / Tether |
| --- | ---: | ---: | ---: | ---: |
| 2021-06 | 15.3 | 5.2 | 0.5 | 0.34 |
| 2022-06 | 28.9 | 7.8 | 0.8 | 0.27 |
| 2023-06 | 55.8 | 21.9 | 1.3 | 0.39 |
| 2024-03 | 74.0 | 20.3 | 1.1 | 0.27 |
| 2024-06 | 80.9 | 70.9 | 1.4 | 0.88 |
| 2024-12 | 94.5 | 75.8 | 1.8 | 0.80 |
| 2025-03 | 98.5 | 19.7 | 85.5 | 0.87 |
| 2025-12 | 122.3 | 21.2 | 94.2 | 0.77 |
| 2026-09 | 122.8 | 29.3 | 104.4 | 0.85 |

(Every quarter is in `../data/public/reconciliation.json`.)

- **Mar 2025 onward: the thesis holds.** In one month BVI bills fell $80.9bn and the unlisted
  Latin America remainder rose $83.8bn (from $1.7bn to $85.5bn); since then that remainder is
  77-87% of Tether's attested bills every quarter. Tether's reports name the reserve holder as
  Tether International Limited (BVI) to Dec 2024 and Tether International, S.A. de C.V.
  (El Salvador) from Mar 2025.
- **Jun 2024 to Feb 2025: mostly holds.** BVI bills jumped $49.5bn in June 2024 (and the Bahamas
  $25.9bn) with no matching fall in any other country line; foreign bill holdings as a whole rose
  $83.5bn. Tether's bills rose only $6.9bn that quarter. So the jump is holdings *entering* the
  foreign data (a custodian's classification change or a new reporter), not Tether buying.
  After it, BVI holds 80-88% of Tether's bills.
- **Jun 2021 to Mar 2024: not in BVI.** BVI bills were $4.5-22bn while Tether reported $15-74bn.
  In 2021-22 the Bahamas line moved with Tether's bills instead (Q4 2021 +$16.0bn vs Tether
  +$15.1bn; Q3 2022 +$10.6bn vs +$10.8bn; `bahamasSteps` in reconciliation.json); from 2023 it
  falls while Tether's bills rise, so 2023-24 remains under-counted in the lines we can identify.
- **The annual survey (SHL, Table A7; `benchmark` in reconciliation.json).** June 2025: El Salvador
  $88bn of short-term Treasuries (monthly unlisted Latin America remainder $90.2bn; Tether $105.5bn),
  up from under $0.5bn in June 2024: independent confirmation of the Latin America reading. June
  2024: BVI only $22bn against the monthly line's $70.9bn, so the survey does not confirm the June
  2024 BVI step; the BVI removal before ranking is kept only as a sensitivity (it changes no rank).
- **Not all of Tether is there even now.** At Sep 2026 the remainder is $18.5bn below Tether's
  bills: some bills are booked elsewhere, or under another entity.

## Rule for removing Tether before ranking

Only where the evidence supports it: for Jun 2024 to Feb 2025, BVI's short-term (and total)
holdings are reduced by the amount above BVI's May 2024 short-term level, capped at Tether's
bills ($47-54bn). From Mar 2025 the Latin America remainder is not a country and is not ranked,
so nothing needs removing. Before Jun 2024 nothing is removed. Sensitivity: ranking the
remainder as if it were a country (double-counting Tether) leaves Tether 2nd on bills in Sep 2026.

## Circle

Circle Internet Financial and the Circle Reserve Fund are US residents, so TIC never counts their
Treasuries as foreign: Circle is a comparison entry only. Its directly held Treasuries swing with
the fund's mix of bills and repo ($5.4bn in Jun 2023, $27.1bn in Sep 2026); repo, at $36.7bn in
Sep 2026, is excluded. Reports before Sep 2022 do not itemise Treasuries.
