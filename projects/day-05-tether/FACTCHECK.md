---
checked: 2026-12-04
claims: 29
pass: 29
fail: 0
cannot_verify: 0
unclaimed: 0
verdict: PASS
---

# Fact-check: Among foreign holders of US Treasury bills, only the Cayman Islands has more than Tether’s $122.8 billion

| id | claim | status | value found | how it was re-derived |
|---|---|---|---|---|
| tether-tbills-2026q3 | Tether held $122.8 billion of US Treasury bills directly at 30 September 2026. | PASS | 122,839,738,995 → $122.8bn | Tether 30 Sep 2026 BDO Advisory ISAE 3000R report (tether.to transparency), line "U.S. Treasury Bills". |
| tether-tbills-2021q2 | Tether held $15.3 billion of US Treasury bills at 30 June 2021. | PASS | 15,279,528,705 → $15.3bn | Tether 30 Jun 2021 Moore Cayman consolidated reserves report, line "Treasury Bills". |
| tether-growth | Tether's T-bills grew about eightfold between June 2021 and September 2026. | PASS | 8.04× | 122,839,738,995 / 15,279,528,705. |
| tether-rank-bills | Ranked against countries' holdings of short-term Treasuries, Tether would be 2nd in September 2026, behind only the Cayman Islands. | PASS | 2nd | TIC Table 3, 2026-09, for_st_treas_pos, individual countries: Cayman 225,492 > Tether 122,840 > Ireland 105,915 ($m). |
| tether-rank-total | Ranked against countries' total Treasury holdings, Tether would be 19th in September 2026. | PASS | 19th | TIC Table 3, 2026-09, for_treas_pos: 18 countries above 122,840 (18th Saudi Arabia 135,904; next Bermuda 108,516). |
| bvi-drop-2025-03 | British Virgin Islands short-term Treasury holdings fell by $80.9 billion between February and March 2025. | PASS | −80,928m | TIC Table 3, BVI for_st_treas_pos: 19,694 (2025-03) − 100,622 (2025-02). |
| latam-rise-2025-03 | Latin America's short-term Treasury holdings rose by $87.6 billion between February and March 2025. | PASS | +87,633m | TIC Table 3, Total Latin America for_st_treas_pos: 136,977 − 49,344. |
| latam-unlisted-rise-2025-03 | Short-term Treasuries held in Latin American countries TIC does not list separately, which include El Salvador, rose from $1.7 billion in February 2025 to $85.5 billion in March 2025. | PASS | 1,705m → 85,539m | Total Latin America minus the 12 listed countries, TIC Table 3, 2025-02 and 2025-03. |
| latam-unlisted-2026-09 | Latin American holders not named in the TIC table held $104.4 billion of short-term Treasuries in September 2026. | PASS | 104,362m | TIC Table 3, 2026-09: 159,555 − 55,193 (12 listed countries). |
| latam-unlisted-share-2026-09 | That remainder equals 85% of Tether's attested T-bills in September 2026. | PASS | 85.0% | 104,362 / 122,840. |
| bvi-jump-2024-06 | British Virgin Islands short-term Treasury holdings jumped by $49.5 billion in June 2024, when Tether's bills rose by $6.9 billion over the whole quarter. | PASS | +49,506m; Tether +6,903,357,681 | TIC Table 3 BVI 70,863 − 21,357; Tether reports 80,948,647,984 (Jun 2024) − 74,045,290,303 (Mar 2024). |
| circle-treasuries-2026-09 | Circle's USDC reserves held $27.1 billion of Treasuries directly at 30 September 2026. | PASS | 27,119,256,688 → $27.1bn | Circle Sep 2026 USDC examination report (Deloitte), 30 Sep 2026: fund Treasuries 25,361,578,416 (p.4) + other reserve Treasuries 1,757,678,272 (p.5); repo 36,654,000,000 excluded. |
| combined-rank-bills | Tether and Circle together, $150.0 billion, would also be 2nd among holders of short-term Treasuries in September 2026. | PASS | 149,959m → 2nd | 122,840 + 27,119; between Cayman 225,492 and Ireland 105,915 (TIC Table 3, 2026-09). |
| tether-headline-2026q3 | Tether reports $132.4 billion of direct and indirect US Treasury exposure at 30 September 2026, counting overnight reverse repos. | PASS | 132,358,445,331 | Tether 30 Sep 2026 report: bills 122,839,738,995 + overnight reverse repo 9,518,706,336. |
| cayman-ireland-bills-2026-09 | In September 2026 the Cayman Islands held $225.5 billion of short-term Treasuries and Ireland $105.9 billion. | PASS | 225,492m; 105,915m | TIC Table 3, 2026-09, for_st_treas_pos. |
| tether-rank-bills-2021q2 | In June 2021, at its first figure, Tether would have ranked 14th among holders of short-term Treasuries: 13 countries held more. | PASS | 14th | TIC Table 3, 2021-06: 13 countries above 15,280 (lowest Canada 17,754); next Mexico 13,437. |
| tether-passed-countries | Of the 13 countries ahead of Tether in June 2021, it had passed 12 by September 2026; only the Cayman Islands is still ahead. | PASS | 12 | TIC Table 3, 2026-09: of the 13, only Cayman (225,492) exceeds 122,840. |
| latam-unlisted-share-range | At every quarter-end from March 2025 to September 2026, short-term Treasuries held in unlisted Latin America equalled between 76% and 87% of Tether's attested T-bills. | PASS | 76.48%–86.82% | Remainders (TIC Table 3) / Tether bills, 7 quarter-ends 2025-03 to 2026-09. |
| bvi-share-2024 | At the three quarter-ends from June to December 2024, the British Virgin Islands' short-term Treasuries equalled between 80% and 88% of Tether's attested T-bills. | PASS | 80.3%–87.5% | BVI 70,863/80,949; 68,483/84,548; 75,836/94,472. |
| latam-unlisted-gap-2026-09 | In September 2026 the unlisted Latin America remainder was $18.5 billion smaller than Tether's T-bills. | PASS | 18,478m | 122,840 − 104,362. |
| tether-rank-history | Tether ranked 3rd on short-term Treasuries, behind the Cayman Islands and Japan, at every quarter-end from June 2025 to March 2026, and has been 2nd since June 2026. | PASS | 3rd ×4, then 2nd ×2 | TIC Table 3 quarter-ends vs Tether bills; only Cayman and Japan above 2025-06 to 2026-03; only Cayman 2026-06 and 2026-09. |
| japan-bills-2026 | Japan's short-term Treasury holdings fell from $151.8 billion in March 2026 to $32.4 billion in September 2026, six months later. | PASS | 151,794m → 32,373m | TIC Table 3, Japan for_st_treas_pos 2026-03 and 2026-09. |
| tether-reserves-2026q3 | Tether's reserves totalled $191.5 billion at 30 September 2026, of which $122.8 billion was US Treasury bills (weighted average maturity under 90 days), its only US Treasury holding; the rest includes reverse repo, Bitcoin, gold, public equities and secured loans. | PASS | 191,451,091,374 | Tether 30 Sep 2026 report Total Assets. Text correct; derivation note mislabels category amounts (report: Precious Metals 19,084,651,736; Bitcoin 8,367,170,264; Public Equities 4,177,803,686; Other Investments 6,004,074,506; Secured Loans 14,175,117,624). |
| tether-relocation-2025-01 | Tether's reports say its group moved from the British Virgin Islands to El Salvador in January 2025, two months before the March 2025 shift in the TIC lines. | PASS | "relocated … to El Salvador in January 2025" | Tether 31 Dec 2024 BDO report (repeated in 30 Sep 2025 report); TIC shift 2025-03. |
| tether-assurance-type | Tether's figures carry an accountant's reasonable-assurance opinion under ISAE 3000 (Revised) on one day's reserves report, from Moore Cayman and MHA Cayman up to March 2022 and from BDO since June 2022; it is not an audit. | PASS | ISAE 3000 (Revised), reasonable assurance, point in time | Signers checked in sampled reports: Moore Cayman Jun/Sep 2021, MHA Cayman Dec 2021, BDO Italia Jun 2022–Sep 2025, BDO Advisory Dec 2025–Sep 2026 (Mar 2022 report not opened). |
| shl-elsalvador-2025-06 | The Treasury's June 2025 annual survey counts $88 billion of short-term Treasuries held in El Salvador, up from under $0.5 billion in the June 2024 survey. | PASS | 88bn; 2024 '*' | shl2025r Table A7 El Salvador Treasury ST Debt 88; shl2024r Table A7 El Salvador ST '*' (<$500m). |
| shl-bvi-2024-06 | The June 2024 annual survey counts $22 billion of British Virgin Islands short-term Treasuries, against $70.9 billion in the monthly line for the same month. | PASS | 22bn; 70,863m | shl2024r Table A7 BVI Treasury ST Debt 22; TIC Table 3 BVI 2024-06 70,863. |
| bahamas-tracks-tether-2021-22 | The Bahamas' short-term Treasury holdings rose $16.0 billion in the last quarter of 2021, when Tether's bills rose $15.1 billion, and $10.6 billion in the third quarter of 2022, when Tether's rose $10.8 billion. | PASS | +15,985m / +15,093,605,624; +10,578m / +10,822,031,489 | TIC Table 3 Bahamas quarter-ends; Tether Sep/Dec 2021 and Jun/Sep 2022 reports. |
| tether-self-rank-2026-03 | Tether's release of 1 May 2026 called it the 17th-largest holder of US Treasuries, counting $141.1 billion of bills and repo at 31 March 2026. | PASS | 17th; 141,116,007,461 | tether.io release 1 May 2026 ("17th largest holder", "approximately $141 billion"); 31 Mar 2026 report bills 117,035,732,050 + reverse repos 19,334,717,169 + 4,745,558,242. |

## Numbers not in claims

- None

## Scan notes

- None
