---
checked: 2026-12-04
claims: 29
pass: 29
fail: 0
cannot_verify: 0
unclaimed: 1
verdict: FAIL
tree: b3fd1f1824b0f01595bd4ad047387efe1aa999be
---

# Fact-check: Among foreign holders of US Treasury bills, only the Cayman Islands has more than Tether’s $122.8 billion

| id | claim | status | value found | how it was re-derived |
| --- | --- | --- | --- | --- |
| tether-tbills-2026q3 | Tether held $122.8 billion of US Treasury bills directly at 30 September 2026. | PASS | 122.84 | Downloaded the 30-09-2026 BDO Advisory opinion (link from tether.to page-data.json) and extracted it with pypdf. PDF page 9: "U.S. Treasury Bills 122,839,738,995". |
| tether-tbills-2021q2 | Tether held $15.3 billion of US Treasury bills at 30 June 2021. | PASS | 15.28 | tether_assuranceconsolidated_reserves_report_2021-06-30.pdf (Moore Cayman): Treasury Bills 15,279,528,705. |
| tether-growth | Tether's T-bills grew about eightfold between June 2021 and September 2026. | PASS | 8.04 | 122,839,738,995 / 15,279,528,705 = 8.04. |
| tether-rank-bills | Ranked against countries' holdings of short-term Treasuries, Tether would be 2nd in September 2026, behind only the Cayman Islands. | PASS | 2 | TIC slt_table3.txt, 2026-09, for_st_treas_pos. Counted individual countries only (76 rows, 60 with values). Cayman 225,492 > 122,840 > Ireland 105,915. |
| tether-rank-total | Ranked against countries' total Treasury holdings, Tether would be 19th in September 2026. | PASS | 19 | Same rows, for_treas_pos: 18 countries above Tether. The 18th is Saudi Arabia (135,904); next below is Bermuda (108,516). |
| bvi-drop-2025-03 | British Virgin Islands short-term Treasury holdings fell by $80.9 billion between February and March 2025. | PASS | -80.93 | TIC Table 3, British Virgin Islands: 100,622 → 19,694 = -80,928 million. |
| latam-rise-2025-03 | Latin America's short-term Treasury holdings rose by $87.6 billion between February and March 2025. | PASS | 87.63 | Total Latin America: 49,344 → 136,977 = +87,633 million. |
| latam-unlisted-rise-2025-03 | Short-term Treasuries held in Latin American countries TIC does not list separately, which include El Salvador, rose from $1.7 billion in February 2025 to $85.5 billion in March 2025. | PASS | 1.705 → 85.539 | Total Latin America minus the 12 Latin American countries Table 3 lists (Table 3 has no other Latin American country row). Feb 2025: 1,705; Mar 2025: 85,539. fctry-nov2022.pdf p.4 lists El Salvador 31089 under Latin America. |
| latam-unlisted-2026-09 | Latin American holders not named in the TIC table held $104.4 billion of short-term Treasuries in September 2026. | PASS | 104.36 | 159,555 − 55,193 (12 listed countries; each value matches the derivation) = 104,362 million. |
| latam-unlisted-share-2026-09 | That remainder equals 85% of Tether's attested T-bills in September 2026. | PASS | 84.96% | 104,362 / 122,839.7. |
| bvi-jump-2024-06 | British Virgin Islands short-term Treasury holdings jumped by $49.5 billion in June 2024, when Tether's bills rose by $6.9 billion over the whole quarter. | PASS | 49.51; 6.90 | TIC BVI: 21,357 → 70,863 = +49,506. Tether reports: 80,948,647,984 (30 Jun 2024) − 74,045,290,303 (31 Mar 2024) = 6,903,357,681. |
| circle-treasuries-2026-09 | Circle's USDC reserves held $27.1 billion of Treasuries directly at 30 September 2026. | PASS | 27.12 | Downloaded "2026 USDC_Examination Report September 26.pdf" from circle.com/transparency. Page 4: Circle Reserve Fund TOTAL U.S. TREASURY SECURITIES 25,361,578,416. Page 5: other reserves 1,757,678,272. Sum 27,119,256,688. Repo of 36,654,000,000 is excluded. I did not check the N-MFP3 cross-check. |
| combined-rank-bills | Tether and Circle together, $150.0 billion, would also be 2nd among holders of short-term Treasuries in September 2026. | PASS | 149.96; rank 2 | 122,839.7 + 27,119.3 = 149,959. That sits between Cayman (225,492) and Ireland (105,915). |
| tether-headline-2026q3 | Tether reports $132.4 billion of direct and indirect US Treasury exposure at 30 September 2026, counting overnight reverse repos. | PASS | 132.36 | 30-09-2026 report, p.9: 122,839,738,995 + Overnight Reverse Repurchase Agreements 9,518,706,336 = 132,358,445,331. |
| cayman-ireland-bills-2026-09 | In September 2026 the Cayman Islands held $225.5 billion of short-term Treasuries and Ireland $105.9 billion. | PASS | 225.49; 105.92 | TIC Table 3, 2026-09: 225,492 and 105,915. |
| tether-rank-bills-2021q2 | In June 2021, at its first figure, Tether would have ranked 14th among holders of short-term Treasuries: 13 countries held more. | PASS | 14 | TIC Table 3, 2021-06: the 13 named countries are above 15,280; next below is Mexico 13,437. |
| tether-passed-countries | Of the 13 countries ahead of Tether in June 2021, it had passed 12 by September 2026; only the Cayman Islands is still ahead. | PASS | 12 | At 2026-09 only Cayman (225,492) is above 122,840. I recomputed each country's "passed for good" quarter from all 22 quarterly Tether figures against TIC, and all 12 match the derivation (Canada/France Q3 2021 … Japan Q2 2026). |
| latam-unlisted-share-range | At every quarter-end from March 2025 to September 2026, short-term Treasuries held in unlisted Latin America equalled between 76% and 87% of Tether's attested T-bills. | PASS | 76.48%–86.82% | Remainder over Tether bills by quarter: 86.82, 85.50, 79.31, 77.04, 78.11, 76.48, 84.96. |
| bvi-share-2024 | At the three quarter-ends from June to December 2024, the British Virgin Islands' short-term Treasuries equalled between 80% and 88% of Tether's attested T-bills. | PASS | 80.27%–87.54% | BVI 70,863 / 68,483 / 75,836 against Tether 80,948.6 / 84,548.0 / 94,471.7. |
| latam-unlisted-gap-2026-09 | In September 2026 the unlisted Latin America remainder was $18.5 billion smaller than Tether's T-bills. | PASS | 18.48 | 122,839.7 − 104,362 = 18,477.7. |
| tether-rank-history | Tether ranked 3rd on short-term Treasuries, behind the Cayman Islands and Japan, at every quarter-end from June 2025 to March 2026, and has been 2nd since June 2026. | PASS | 3 | Ranked each quarter-end against the Tether report figures. It is 3rd at 2025-06, 2025-09, 2025-12 and 2026-03, with Cayman and Japan above (in Mar 2026 Japan 151,794 is above Cayman 148,868). It is 2nd at 2026-06 and 2026-09. It was 4th at 2025-03. |
| japan-bills-2026 | Japan's short-term Treasury holdings fell from $151.8 billion in March 2026 to $32.4 billion in September 2026, six months later. | PASS | 151.79 → 32.37 | TIC Japan: 151,794 / 70,452 / 32,373. |
| tether-reserves-2026q3 | Tether's reserves totalled $191.5 billion at 30 September 2026, of which $122.8 billion was US Treasury bills (weighted average maturity under 90 days), its only US Treasury holding; the rest includes reverse repo, Bitcoin, gold, public equities and secured loans. | PASS | 191.45 | Page 9 has Total Assets 191,451,091,374, and footnote 4 gives the bills' WAM as <90 days. The claim text is correct. However, the derivation attaches the wrong amounts to the other lines. The PDF has Precious Metals 19,084,651,736, Bitcoin 8,367,170,264, Public Equities 4,177,803,686, Other Investments 6,004,074,506 and Secured Loans 14,175,117,624. The derivation gives Bitcoin 19.08bn, Precious Metals 14.18bn, Public Equities 8.37bn, Secured Loans 6.00bn and Other 4.18bn. The derivation should be fixed. |
| tether-relocation-2025-01 | Tether's reports say its group moved from the British Virgin Islands to El Salvador in January 2025, two months before the March 2025 shift in the TIC lines. | PASS | Jan 2025 | The 31.12.2024 BDO opinion says "certain members of the Group successfully relocated from the British Virgin Islands to El Salvador in January 2025". The 2025–26 reports repeat this. "Its group moved" slightly overstates "certain members of the Group". |
| tether-assurance-type | Tether's figures carry an accountant's reasonable-assurance opinion under ISAE 3000 (Revised) on one day's reserves report, from Moore Cayman and MHA Cayman up to March 2022 and from BDO since June 2022; it is not an audit. | PASS | ISAE 3000 | Text scan of all 22 reports found ISAE 3000 Revised, "reasonable assurance" and "point in time" in every one. Signers: Moore for Jun and Sep 2021; MHA (MacIntyre Hudson) for Dec 2021 and Mar 2022; BDO Italia from Jun 2022 to Sep 2025; BDO Advisory from Dec 2025 to Sep 2026. The derivation cites page 1 and page 8; in the 30-09-2026 file the phrases fall on PDF pages 2 and 3. |
| shl-elsalvador-2025-06 | The Treasury's June 2025 annual survey counts $88 billion of short-term Treasuries held in El Salvador, up from under $0.5 billion in the June 2024 survey. | PASS | 88 | shl2025r.pdf Table A7, El Salvador row: "89 1 1 * * 88". shl2024r.pdf Table A7: "1 1 1 * * *" (ST = *). |
| shl-bvi-2024-06 | The June 2024 annual survey counts $22 billion of British Virgin Islands short-term Treasuries, against $70.9 billion in the monthly line for the same month. | PASS | 22; 70.86 | shl2024r.pdf Table A7, BVI row: "61 38 33 5 * 22". TIC 2024-06 BVI: 70,863. |
| bahamas-tracks-tether-2021-22 | The Bahamas' short-term Treasury holdings rose $16.0 billion in the last quarter of 2021, when Tether's bills rose $15.1 billion, and $10.6 billion in the third quarter of 2022, when Tether's rose $10.8 billion. | PASS | 15.99/15.09; 10.58/10.82 | TIC Bahamas: +15,985 and +10,578. Tether reports: +15,093,605,624 and +10,822,031,489. |
| tether-self-rank-2026-03 | Tether's release of 1 May 2026 called it the 17th-largest holder of US Treasuries, counting $141.1 billion of bills and repo at 31 March 2026. | PASS | 17; 141.12 | The 1 May 2026 release says "the 17th largest holder of U.S. Treasuries globally" and "approximately $141 billion". The 31-03-2026 report, p.9, gives 117,035,732,050 + 19,334,717,169 + 4,745,558,242 = 141,116,007,461. |

## Numbers not in claims

- story.tsx, bar-chart-race `missing` label: "Circle: no itemised figure before {quarterLabel(circleFirst.label)}". This is the quarter of Circle's first figure in race_bills.json. The sources list suggests Sep 2022 (Q3 2022). No claim covers when Circle's itemised figures start.

## Scan notes

- None
