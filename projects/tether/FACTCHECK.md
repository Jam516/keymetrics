---
checked: 2026-12-06
claims: 20
pass: 20
fail: 0
cannot_verify: 0
unclaimed: 0
verified: 0
reused: 20
verdict: PASS
tree: db3243d39d6d838bf54f9025efcc774341f4e579
---
# Fact-check: Tether Sovereignty

| id | claim | status | value found | how it was re-derived | checked |
| --- | --- | --- | --- | --- | --- |
| tether-tbills-2026q3 | Tether held $122.8 billion of US Treasury bills directly at 30 September 2026. | PASS | 122.84 | Tether 30 Sep 2026 ISAE 3000R report (BDO Advisory), PDF p.9, 'U.S. Treasury Bills' 122,839,738,995 / 1e9 = 122.84 → $122.8bn. 'Directly' fits: repo is on separate lines. | reused (2026-12-04, commit 6d8964d) |
| tether-tbills-2021q2 | Tether held $15.3 billion of US Treasury bills at 30 June 2021. | PASS | 15.28 | Tether 30 Jun 2021 report (Moore Cayman), 'Treasury Bills' 15,279,528,705 / 1e9 = 15.28 → $15.3bn. | reused (2026-12-04, commit 6d8964d) |
| tether-rank-bills | Ranked against countries' holdings of short-term Treasuries, Tether would be 2nd in September 2026, behind only the Cayman Islands. | PASS | 2 | TIC Table 3, 2026-09, for_st_treas_pos (9th column), 60 individual countries after removing aggregate codes. Cayman 225,492 > Tether 122,840 > Ireland 105,915 → 2nd. | reused (2026-12-04, commit 6d8964d) |
| tether-rank-total | Ranked against countries' total Treasury holdings, Tether would be 19th in September 2026. | PASS | 19 | TIC Table 3, 2026-09, for_treas_pos: 18 countries above 122,840 (18th Saudi Arabia 135,904; next Bermuda 108,516) → 19th. | reused (2026-12-04, commit 6d8964d) |
| bvi-drop-2025-03 | British Virgin Islands short-term Treasury holdings fell by $80.9 billion between February and March 2025. | PASS | -80.928 | TIC Table 3, BVI (35807), for_st_treas_pos: 2025-02 100,622, 2025-03 19,694; change −80,928m → fell $80.9bn. | reused (2026-12-04, commit 6d8964d) |
| latam-unlisted-rise-2025-03 | Short-term Treasuries held in Latin American countries TIC does not list separately, which include El Salvador, rose from $1.7 billion in February 2025 to $85.5 billion in March 2025. | PASS | 85.539 | Total Latin America minus the 12 listed countries: 2025-02 1,705m ($1.7bn), 2025-03 85,539m ($85.5bn). fctry-nov2022 lists EL SALVADOR 31089 in the Latin America block, and it is not one of the 12 listed countries. | reused (2026-12-04, commit 6d8964d) |
| circle-treasuries-2026-09 | Circle's USDC reserves held $27.1 billion of Treasuries directly at 30 September 2026. | PASS | 27.12 | Circle Sep 2026 examination report: p.4 Circle Reserve Fund TOTAL U.S. TREASURY SECURITIES 25,361,578,416, plus p.5 Other reserve assets 1,757,678,272, = 27,119,256,688 → $27.1bn. Repo (36,654,000,000) is excluded. I did not check the N-MFP3 cross-check (25,361,578,415) because it is not a reader-facing number. | reused (2026-12-04, commit 6d8964d) |
| circle-first-itemised | Circle: no itemised figure before Q3 2022 | PASS | 2022 | The Jun 2022 Grant Thornton report has 3 pages, and its p.3 assertion (Caesar-shifted text) gives only USDC in circulation and the fair value of assets, with no Treasury line. Jul 2022 p.4: TOTAL U.S. TREASURY SECURITIES OWNED 42,373,557,970. Sep 2022: 38,266,665,983. The first itemised figure falls in Q3 2022. | reused (2026-12-04, commit 6d8964d) |
| race-period | US Treasury bills held, US$ billion: every country in the US Treasury’s figures against Tether’s own reports, quarter-ends, Q2 2021 to Q3 2026 | PASS | 22 quarter-ends (Q2 2021 to Q3 2026) | Downloaded slt_table3.txt from ticdata.treasury.gov. The date column runs 2020-01 to 2026-09 (81 months), so Sep 2026 is the latest month. I filtered dates to the months 03/06/09/12 between 2021-06 and 2026-09 inclusive and got 22: 2021-06, 2021-09, 2021-12, then 4 each for 2022 to 2025, then 2026-03, 2026-06, 2026-09. The subtitle in PAGE.txt, 'quarter-ends, Q2 2021 to Q3 2026', describes this period correctly, and the slider endpoints read 'Q2 2021' and 'Q3 2026'. | reused (2026-12-06, claude-opus-5-5) |
| tether-headline-2026q3 | Tether's release of 30 October 2026 puts its direct and indirect holdings of US Treasury bills at $132.4 billion at 30 September 2026; in its reserves report, that is its bills plus overnight reverse repos. | PASS | US$132.4 billion | I downloaded sources[9], the Tether press release (tether.io/news/tether-generates-1-5-billion-in-q3-net-operating-profit-as-reserve-buffer-doubles-to-almost-8-billion/), as dl/pr.html. Its paragraph on reserves at quarter-end reads: 'Total reserve assets at quarter-end were $191.5 billion ... Direct and indirect holdings of U.S. Treasury bills total $132.4 billion.' The claim gives 132.4, so it matches exactly. The release also names 'U.S. Treasury bills and reverse repurchase agreements' as the main source of income, which fits the sentence's description that the figure is bills plus overnight reverse repos. | reused (2026-12-05, claude-opus-5-5) |
| cayman-ireland-bills-2026-09 | In September 2026 the Cayman Islands held $225.5 billion of short-term Treasuries and Ireland $105.9 billion. | PASS | 225.492 | TIC 2026-09 for_st_treas_pos: Cayman 225,492 → $225.5bn; Ireland 105,915 → $105.9bn. | reused (2026-12-04, commit 6d8964d) |
| tether-rank-bills-2021q2 | In June 2021, at its first figure, Tether would have ranked 14th among holders of short-term Treasuries: 13 countries held more. | PASS | 14 | TIC 2021-06 for_st_treas_pos: 13 countries above 15,280. The list matches the derivation exactly (Ireland 130,042 … Canada 17,754). Next below is Mexico 13,437 → 14th. | reused (2026-12-04, commit 6d8964d) |
| tether-passed-countries | Of the 13 countries ahead of Tether in June 2021, it had passed 12 by September 2026; only the Cayman Islands is still ahead. | PASS | 12 | Of the 13 countries, only Cayman (225,492) is above 122,840 at 2026-09. The 2026-09 values of the other 12 all match the derivation (Ireland 105,915 … France 21,421). | reused (2026-12-04, commit 6d8964d) |
| latam-unlisted-share-range | At every quarter-end from March 2025 to September 2026, short-term Treasuries held in unlisted Latin America equalled between 76% and 87% of Tether's attested T-bills. | PASS | 76.48 | Remainder as a share of Tether bills, 2025-03 to 2026-09: 86.82, 85.5, 79.31, 77.04, 78.11, 76.48, 84.96 → 76% to 87%. Every Tether quarterly figure matches its report. | reused (2026-12-04, commit 6d8964d) |
| tether-rank-history | Tether ranked 3rd on short-term Treasuries, behind the Cayman Islands and Japan, at every quarter-end from June 2025 to March 2026, and has been 2nd since June 2026. | PASS | 3 | Ranks recomputed at each quarter-end: 2025-03 4th (Cayman 144,776, Japan 123,439, Ireland 103,863). 2025-06, 2025-09, 2025-12 and 2026-03: 3rd, with only Cayman and Japan above. 2026-06: 2nd (Cayman 173,419; next Ireland 108,811). 2026-09: 2nd. | reused (2026-12-04, commit 6d8964d) |
| japan-bills-2026 | Japan's short-term Treasury holdings fell from $151.8 billion in March 2026 to $32.4 billion in September 2026, six months later. | PASS | 32.373 | TIC Japan for_st_treas_pos: 2026-03 151,794 ($151.8bn); 2026-06 70,452; 2026-09 32,373 ($32.4bn). Mar to Sep is six months. | reused (2026-12-04, commit 6d8964d) |
| tether-reserves-2026q3 | Tether's reserves totalled $191.5 billion at 30 September 2026, of which $122.8 billion was US Treasury bills (weighted average maturity under 90 days), its only US Treasury holding; the rest includes reverse repo, Bitcoin, gold, public equities and secured loans. | PASS | 191.45 | 30 Sep 2026 report p.9: Total Assets 191,451,091,374 → $191.5bn; bills 122.8bn. Footnote 4 gives WAM < 90 days. The other lines are reverse repo, precious metals, Bitcoin, public equities, secured loans and others, and none of them is a US Treasury security. | reused (2026-12-04, commit 6d8964d) |
| tether-relocation-2025-01 | Tether's reports say its group moved from the British Virgin Islands to El Salvador in January 2025, two months before the March 2025 shift in the TIC lines. | PASS | 2025 | 31 Dec 2024 report (BDO Italia): 'successfully relocated from the British Virgin Islands to El Salvador in January 2025'. Jan to Mar 2025 is two months, matching the TIC shift in bvi-drop and latam-unlisted-rise. | reused (2026-12-04, commit 6d8964d) |
| tether-assurance-type | Tether's figures carry an accountant's reasonable-assurance opinion under ISAE 3000 (Revised) on one day's reserves report, from Moore Cayman and MHA Cayman up to March 2022 and from BDO since June 2022; it is not an audit. | PASS | 3000 | Signers: Moore Cayman (Jun and Sep 2021), MHA Cayman (Dec 2021 and Mar 2022), BDO Italia from Jun 2022, BDO Advisory from Dec 2025 to Sep 2026. Every report cites ISAE 3000 (Revised) and reasonable assurance at a point in time. It is not an audit. | reused (2026-12-04, commit 6d8964d) |
| shl-elsalvador-2025-06 | The Treasury's June 2025 annual survey counts $88 billion of short-term Treasuries held in El Salvador, up from under $0.5 billion in the June 2024 survey. | PASS | 88 | shl2025r Appendix Table A7, El Salvador: Total 89, Treasury ST Debt 88. shl2024r Table A7, El Salvador: Total 1, ST Debt '*' (under $500m). | reused (2026-12-04, commit 6d8964d) |

## Numbers not in claims

Found by the deterministic scan of the rendered page, the card text and THREAD.md (kit/cli/check.mjs scanNumbers); it alone decides `unclaimed`.

- None

## Reused claims

- 18 from 2026-12-04, commit 6d8964d, fingerprint unchanged: tether-tbills-2026q3, tether-tbills-2021q2, tether-rank-bills, tether-rank-total, bvi-drop-2025-03, latam-unlisted-rise-2025-03, circle-treasuries-2026-09, circle-first-itemised, cayman-ireland-bills-2026-09, tether-rank-bills-2021q2, tether-passed-countries, latam-unlisted-share-range, tether-rank-history, japan-bills-2026, tether-reserves-2026q3, tether-relocation-2025-01, tether-assurance-type, shl-elsalvador-2025-06
- 1 from 2026-12-06, claude-opus-5-5, fingerprint unchanged: race-period
- 1 from 2026-12-05, claude-opus-5-5, fingerprint unchanged: tether-headline-2026q3

## Reviewer notes

Advisory: numbers the reviewer flagged and its other remarks. The scan above decides what is unclaimed.

- None
