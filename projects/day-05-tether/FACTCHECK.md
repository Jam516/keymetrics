---
checked: 2026-12-04
claims: 31
pass: 31
fail: 0
cannot_verify: 0
unclaimed: 0
verdict: PASS
tree: c72e5a2a6924d48564bb7bfa9c536bd7b233170f
---
# Fact-check: Ranked against every country’s US Treasury bills, Tether’s $122.8 billion is second only to the Cayman Islands

| id | claim | status | value found | how it was re-derived |
| --- | --- | --- | --- | --- |
| tether-tbills-2026q3 | Tether held $122.8 billion of US Treasury bills directly at 30 September 2026. | PASS | $122,839,738,995 = $122.8bn | Tether ISAE 3000R report 30 Sep 2026, p9 US Treasury Bills line |
| tether-tbills-2021q2 | Tether held $15.3 billion of US Treasury bills at 30 June 2021. | PASS | $15,279,528,705 = $15.3bn | Tether assurance report 30 Jun 2021, p5 Treasury Bills |
| tether-growth | Tether's T-bills grew about eightfold between June 2021 and September 2026. | PASS | 8.04x | 122,839,738,995 / 15,279,528,705 |
| tether-rank-bills | Ranked against countries' holdings of short-term Treasuries, Tether would be 2nd in September 2026, behind only the Cayman Islands. | PASS | 2nd; only Cayman 225,492m ahead (Ireland 105,915, UK 105,567) | TIC Table 3 for_st_treas_pos 2026-09, 60 individual countries, aggregate rows excluded, compared with 122,840m |
| tether-rank-total | Ranked against countries' total Treasury holdings, Tether would be 19th in September 2026. | PASS | 19th; 18 countries above (Saudi 135,904 lowest above; Bermuda 108,516 next below) | TIC Table 3 for_treas_pos 2026-09 ranked against 122,840m |
| bvi-drop-2025-03 | British Virgin Islands short-term Treasury holdings fell by $80.9 billion between February and March 2025. | PASS | 100,622 -> 19,694 (-80,928m) | TIC Table 3 BVI for_st_treas_pos 2025-02 vs 2025-03 |
| latam-rise-2025-03 | Latin America's short-term Treasury holdings rose by $87.6 billion between February and March 2025. | PASS | 49,344 -> 136,977 (+87,633m) | TIC Table 3 Total Latin America ST 2025-02 vs 2025-03 |
| latam-unlisted-rise-2025-03 | Short-term Treasuries held in Latin American countries TIC does not list separately, which include El Salvador, rose from $1.7 billion in February 2025 to $85.5 billion in March 2025. | PASS | 1,705 -> 85,539m | Total Latin America minus 12 listed countries, 2025-02 and 2025-03 |
| latam-unlisted-2026-09 | Latin American holders not named in the TIC table held $104.4 billion of short-term Treasuries in September 2026. | PASS | 104,362m | Total LatAm 159,555 minus 12 listed countries, 2026-09 |
| latam-unlisted-share-2026-09 | That remainder equals 85% of Tether's attested T-bills in September 2026. | PASS | 84.96% | 104,362 / 122,840 |
| bvi-jump-2024-06 | British Virgin Islands short-term Treasury holdings jumped by $49.5 billion in June 2024, when Tether's bills rose by $6.9 billion over the whole quarter. | PASS | 21,357 -> 70,863 (+49,506m) | TIC Table 3 BVI ST 2024-05 vs 2024-06 |
| circle-treasuries-2026-09 | Circle's USDC reserves held $27.1 billion of Treasuries directly at 30 September 2026. | PASS | 25,361,578,416 + 1,757,678,272 = 27,119,256,688 ($27.1bn) | Circle USDC exam report Sep 2026, p4 and p5 TOTAL U.S. TREASURY SECURITIES as of 30 Sep 2026 |
| circle-first-itemised | Circle: no itemised figure before Q3 2022 | PASS | Jun 2022 has no Treasury line; Jul 2022 first itemised 42,373,557,970; Sep 2022 38,266,665,983 | Circle Grant Thornton reports Jun/Jul/Sep 2022 from circle.com/transparency |
| race-period | Short-term US Treasury holdings (bills), US$ billion, every country in TIC Table 3 against Tether’s directly held T-bills, quarter-ends, Q2 2021 to Q3 2026 | PASS | 22 quarter-ends, 2021-06 to 2026-09 | Counted quarter-ends; TIC and Tether reports cover both ends |
| combined-rank-bills | Tether and Circle together, $150.0 billion, would also be 2nd among holders of short-term Treasuries in September 2026. | PASS | 149,959m; 2nd (between Cayman 225,492 and Ireland 105,915) | 122,840 + 27,119 ranked in TIC 2026-09 ST list |
| tether-headline-2026q3 | Tether reports $132.4 billion of direct and indirect US Treasury exposure at 30 September 2026, counting overnight reverse repos. | PASS | $122.8bn, 2nd | Same as tether-tbills-2026q3 and tether-rank-bills |
| cayman-ireland-bills-2026-09 | In September 2026 the Cayman Islands held $225.5 billion of short-term Treasuries and Ireland $105.9 billion. | PASS | Cayman 225,492m; Ireland 105,915m | TIC Table 3 ST 2026-09 |
| tether-rank-bills-2021q2 | In June 2021, at its first figure, Tether would have ranked 14th among holders of short-term Treasuries: 13 countries held more. | PASS | 14th; 13 countries above 15,280m (Mexico 13,437 next below) | TIC Table 3 ST 2021-06 ranking |
| tether-passed-countries | Of the 13 countries ahead of Tether in June 2021, it had passed 12 by September 2026; only the Cayman Islands is still ahead. | PASS | 12 of the 13 now below Tether; only Cayman ahead | 2026-09 ST values of the 13 countries above Tether in 2021-06 |
| latam-unlisted-share-range | At every quarter-end from March 2025 to September 2026, short-term Treasuries held in unlisted Latin America equalled between 76% and 87% of Tether's attested T-bills. | PASS | 76.48%-86.82% (2025-03 to 2026-09) | Unlisted LatAm / Tether bills at each quarter-end: 86.82, 85.50, 79.31, 77.04, 78.11, 76.48, 84.96 |
| bvi-share-2024 | At the three quarter-ends from June to December 2024, the British Virgin Islands' short-term Treasuries equalled between 80% and 88% of Tether's attested T-bills. | PASS | 87.5%, 81.0%, 80.3% | Tether bills / BVI ST at 2024-06, 2024-09, 2024-12 |
| latam-unlisted-gap-2026-09 | In September 2026 the unlisted Latin America remainder was $18.5 billion smaller than Tether's T-bills. | PASS | 18,478m | 122,840 - 104,362 |
| tether-rank-history | Tether ranked 3rd on short-term Treasuries, behind the Cayman Islands and Japan, at every quarter-end from June 2025 to March 2026, and has been 2nd since June 2026. | PASS | 2025-03 4th; 2025-06 to 2026-03 3rd (behind Cayman, Japan); 2026-06 2nd; 2026-09 2nd | Tether quarterly bills vs TIC ST rankings at each quarter-end |
| japan-bills-2026 | Japan's short-term Treasury holdings fell from $151.8 billion in March 2026 to $32.4 billion in September 2026, six months later. | PASS | 151,794 / 70,452 / 32,373m (2026-03/06/09) | TIC Table 3 Japan ST |
| tether-reserves-2026q3 | Tether's reserves totalled $191.5 billion at 30 September 2026, of which $122.8 billion was US Treasury bills (weighted average maturity under 90 days), its only US Treasury holding; the rest includes reverse repo, Bitcoin, gold, public equities and secured loans. | PASS | Total assets 191,451,091,374; ON RRP 9,518,706,336; term RRP 7,177,537,907; other lines as claimed | Tether report 30 Sep 2026, p9 |
| tether-relocation-2025-01 | Tether's reports say its group moved from the British Virgin Islands to El Salvador in January 2025, two months before the March 2025 shift in the TIC lines. | PASS | Relocated from BVI to El Salvador in January 2025 | Tether report 31 Dec 2024, p6 |
| tether-assurance-type | Tether's figures carry an accountant's reasonable-assurance opinion under ISAE 3000 (Revised) on one day's reserves report, from Moore Cayman and MHA Cayman up to March 2022 and from BDO since June 2022; it is not an audit. | PASS | ISAE 3000 (Revised) reasonable assurance, point in time; BDO | Opinion pages of the Tether reports, 2021-2026 |
| shl-elsalvador-2025-06 | The Treasury's June 2025 annual survey counts $88 billion of short-term Treasuries held in El Salvador, up from under $0.5 billion in the June 2024 survey. | PASS | 2025: ST 88, total 89; 2024: ST '*' (<$0.5bn) | shl2025r.pdf p76 and shl2024r.pdf p74, Table A7 El Salvador |
| shl-bvi-2024-06 | The June 2024 annual survey counts $22 billion of British Virgin Islands short-term Treasuries, against $70.9 billion in the monthly line for the same month. | PASS | SHL ST 22bn vs TIC 70,863m | shl2024r.pdf p74 Table A7 BVI; TIC Table 3 BVI 2024-06 |
| bahamas-tracks-tether-2021-22 | The Bahamas' short-term Treasury holdings rose $16.0 billion in the last quarter of 2021, when Tether's bills rose $15.1 billion, and $10.6 billion in the third quarter of 2022, when Tether's rose $10.8 billion. | PASS | Bahamas +15,985 (2021-09 to 12) vs Tether +15,094m; +10,578 (2022-06 to 09) vs Tether +10,822m | TIC Table 3 Bahamas ST; Tether reports 2021-09/12 and 2022-06/09 |
| tether-self-rank-2026-03 | Tether's release of 1 May 2026 called it the 17th-largest holder of US Treasuries, counting $141.1 billion of bills and repo at 31 March 2026. | PASS | '17th largest', ~$141bn; 117,035,732,050 + 19,334,717,169 + 4,745,558,242 = 141,116,007,461 | Tether release dated May 1, 2026; Tether report 31 Mar 2026, p9 |

## Numbers not in claims
- None

## Scan notes
- S1: '30' in story.tsx line 229 is the day in the date '30 September 2026', so it is excluded as a date.
- combined-rank-bills: the rank of 2nd holds for any Circle figure below ~102.7bn; the Circle figure is also verified.
