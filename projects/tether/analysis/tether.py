"""Tether: US Treasury bills held directly, at each quarter-end, from the
assurance reports (Moore Cayman Jun-Sep 2021, MHA Cayman Dec 2021-Mar 2022,
BDO Italia Jun 2022-Sep 2025, BDO Advisory Services Dec 2025 onward) listed on
https://tether.to/en/transparency/ (Reports tab). PDFs in data/raw/tether/.

Every figure below was read by hand from the PDF text (pdftotext -layout) and
the page recorded. The PDFs' tables extract with a shifted value column (the
labels and the numbers drift apart by one or more rows from Q2 2022 onward),
so the label a number belongs to was settled by the row-sum check: the
"Cash & Cash Equivalent & Other Short-Term Deposits" components, in the order
the report lists them, must add up to the stated subtotal to the dollar.
`verify()` re-runs both checks against the PDFs on every build: each figure
must appear on the recorded page, and the components must sum to the subtotal.

Fields
  tbills    "U.S. Treasury Bills" (2021: "Treasury Bills", footnoted as US T-bills)
  on_rrp    "Overnight Reverse Repurchase Agreements" (2023 Q1 onward); before
            2023, "Reverse Repo Notes" / "Reverse Repurchase Agreements"
  term_rrp  "Term Reverse Repurchase Agreements" (2023 Q1 onward)
  mmf       "Money Market Funds"
  components  the subtotal's lines in the report's order; subtotal  the subtotal

Not counted as holdings: reverse repos (cash lent against Treasury collateral)
and money market fund shares. Tether's "direct and indirect exposure" headline
adds overnight reverse repos (and, in some quarters, MMFs) to the bills.

Earlier reports: the 28 Feb 2021 and 31 Mar 2021 Moore Cayman reports
(tether-assurance-feb-2021.pdf, tether-assurance-mar-2021-2.pdf) contain no
Treasury bill figure in their text (the breakdown, if any, is not in the text
layer). No Tether report for 2020 is listed on the transparency page; the
older files there (2017 FSS consulting report, 2018 letter and account
snapshot) cover bank balances only. So the series starts at 30 June 2021.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

PAGE_URL = "https://tether.to/en/transparency/"

# date: (file, pdf page, tbills, on_rrp, term_rrp, mmf, components, subtotal)
# components are in the order the report lists them; the first named in the
# comment is the line each value belongs to.
TETHER: dict[str, dict] = {
    "2021-06": dict(file="tether_assuranceconsolidated_reserves_report_2021-06-30.pdf", page=5,
                    tbills=15_279_528_705, on_rrp=1_000_662_458, term_rrp=None, mmf=None,
                    # CP&CD, cash & bank, reverse repo notes, T-bills
                    components=[30_807_654_349, 6_282_756_692, 1_000_662_458, 15_279_528_705],
                    subtotal=53_370_602_204),
    "2021-09": dict(file="tether-assurance-sept-30-2021.pdf", page=5,
                    tbills=19_434_280_489, on_rrp=0, term_rrp=None, mmf=999_989_000,
                    # CP&CD, cash & bank, reverse repo notes, MMF, T-bills
                    components=[30_595_197_667, 7_237_204_694, 0, 999_989_000, 19_434_280_489],
                    subtotal=58_266_671_850),
    "2021-12": dict(file="Tether_Assurance-12-31-21.pdf", page=5,
                    tbills=34_527_886_113, on_rrp=0, term_rrp=None, mmf=3_000_083_600,
                    components=[24_165_815_363, 4_187_004_507, 0, 3_000_083_600, 34_527_886_113],
                    subtotal=65_880_789_583),
    "2022-03": dict(file="Tether_Assurance_Consolidated_Reserves_Report_2022-03-31__3_.pdf", page=7,
                    tbills=39_199_221_428, on_rrp=105_331_269, term_rrp=None, mmf=6_798_150_552,
                    # CP&CD, cash, reverse repo, MMF, US T-bills, non-US T-bills
                    components=[20_096_579_998, 4_100_485_805, 105_331_269, 6_798_150_552,
                                39_199_221_428, 286_155_289],
                    subtotal=70_585_924_341),
    "2022-06": dict(file="Std_ISAE_3000R_Opinion_30-6-2022_RC134792022BD0303.pdf", page=7,
                    tbills=28_856_434_491, on_rrp=2_992_015_954, term_rrp=None, mmf=6_810_253_431,
                    # US T-bills, CP&CD, MMF, cash, reverse repo, non-US T-bills
                    components=[28_856_434_491, 8_402_426_505, 6_810_253_431, 5_418_232_067,
                                2_992_015_954, 397_150_678],
                    subtotal=52_876_513_126),
    "2022-09": dict(file="ESO.02_Std_ISAE_3000R_Opinion_30-9-2022_RC134792022BD0548.pdf", page=7,
                    tbills=39_678_465_980, on_rrp=3_023_814_393, term_rrp=None, mmf=7_101_935_591,
                    components=[39_678_465_980, 49_981_855, 7_101_935_591, 6_077_722_223,
                                3_023_814_393, 182_114_357],
                    subtotal=56_114_034_399),
    "2022-12": dict(file="Std_ISAE_3000R_Opinion_BDO_31-12-2022_Tether_CRR.pdf", page=7,
                    tbills=39_230_259_046, on_rrp=3_046_093_954, term_rrp=None, mmf=7_372_926_391,
                    # US T-bills, CP&CD "-", MMF, cash, reverse repo, non-US T-bills
                    components=[39_230_259_046, 7_372_926_391, 5_318_311_794, 3_046_093_954,
                                93_849_833],
                    subtotal=55_061_441_018),
    "2023-03": dict(file="ESO.03.01_Std_ISAE_3000R_Opinion_31-03-2023_BDO_Tether_CRR.pdf", page=7,
                    tbills=53_044_762_609, on_rrp=7_500_000_000, term_rrp=786_850_807, mmf=7_453_204_896,
                    # US T-bills, overnight RRP, term RRP, MMF, cash, non-US T-bills
                    components=[53_044_762_609, 7_500_000_000, 786_850_807, 7_453_204_896,
                                481_350_555, 47_680_940],
                    subtotal=69_313_849_807),
    "2023-06": dict(file="ESO.03.01_Std_ISAE_3000R_Opinion_30-06-2023_BDO_Tether_CRR.pdf", page=7,
                    tbills=55_809_730_658, on_rrp=8_893_000_000, term_rrp=577_232_281, mmf=8_133_865_426,
                    components=[55_809_730_658, 8_893_000_000, 577_232_281, 8_133_865_426,
                                90_811_797, 62_937_172],
                    subtotal=73_567_577_334),
    "2023-09": dict(file="Std_ISAE_3000R_Opinion_30-09-2023_BDO_Tether_CRR_RC134792023BD0430.pdf", page=7,
                    tbills=56_611_569_049, on_rrp=8_203_000_000, term_rrp=652_002_048, mmf=8_233_687_005,
                    components=[56_611_569_049, 8_203_000_000, 652_002_048, 8_233_687_005,
                                292_641_978, 65_248_902],
                    subtotal=74_058_148_982),
    "2023-12": dict(file="ESO.03.01_Std_ISAE_3000R_Opinion_31-12-2023_BDO_Tether_CRR_RC134792023BD0684__1_.pdf",
                    page=7, tbills=63_086_013_400, on_rrp=9_359_124_175, term_rrp=815_301_051,
                    mmf=8_339_339_590,
                    components=[63_086_013_400, 9_359_124_175, 815_301_051, 8_339_339_590,
                                394_746_540, 69_259_151],
                    subtotal=82_063_783_907),
    "2024-03": dict(file="ISAE_3000R_-_Opinion_on_Consolidated_Financials_Figures_and_Reserves_Report_31.03.2024_RC134792024BD0043.pdf",
                    page=8, tbills=74_045_290_303, on_rrp=11_311_946_813, term_rrp=838_514_084,
                    mmf=6_279_586_483,
                    components=[74_045_290_303, 11_311_946_813, 838_514_084, 6_279_586_483,
                                100_264_024, 122_452_086],
                    subtotal=92_698_053_793),
    "2024-06": dict(file="ISAE_3000R_-_Opinion_on_Consolidated_Financials_Figures_30.06.2024_RC134792024BD0209.pdf",
                    page=8, tbills=80_948_647_984, on_rrp=11_286_972_273, term_rrp=997_373_133,
                    mmf=6_355_402_510,
                    components=[80_948_647_984, 11_286_972_273, 997_373_133, 6_355_402_510,
                                109_867_228, 72_412_344],
                    subtotal=99_770_675_472),
    "2024-09": dict(file="ISAE_3000R_-_Opinion_on_Tether_Consolidated_Financials_Figures_30.09.2024_.pdf",
                    page=9, tbills=84_548_020_412, on_rrp=12_542_965_206, term_rrp=1_566_204_143,
                    mmf=6_436_961_021,
                    components=[84_548_020_412, 12_542_965_206, 1_566_204_143, 6_436_961_021,
                                78_413_266, 91_310_586],
                    subtotal=105_263_874_634),
    "2024-12": dict(file="ISAE_3000R_-_Opinion_on_Tether_Consolidated_Financials_Figures_31.12.2024.pdf",
                    page=9, tbills=94_471_651_607, on_rrp=14_101_623_321, term_rrp=3_077_452_467,
                    mmf=6_506_444_067,
                    components=[94_471_651_607, 14_101_623_321, 3_077_452_467, 6_506_444_067,
                                108_844_601, 69_263_354],
                    subtotal=118_335_279_417),
    "2025-03": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figures___Reserves_Report_31.03.2025_RC187322025BD0040.pdf",
                    page=9, tbills=98_523_657_338, on_rrp=15_093_981_718, term_rrp=1_613_610_695,
                    mmf=6_285_638_008,
                    components=[98_523_657_338, 15_093_981_718, 1_613_610_695, 6_285_638_008,
                                64_302_555, 65_886_184],
                    subtotal=121_647_076_498),
    "2025-06": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_RC187322025BD0201.pdf",
                    page=9, tbills=105_518_993_610, on_rrp=16_341_965_339, term_rrp=1_666_870_344,
                    mmf=6_345_999_587,
                    components=[105_518_993_610, 16_341_965_339, 1_666_870_344, 6_345_999_587,
                                32_430_726, 48_169_774],
                    subtotal=129_954_429_380),
    # The file name says 31-10-2025 (the approval date); the report is as of 30 Sep 2025.
    "2025-09": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_31-10-2025.pdf",
                    page=9, tbills=112_417_034_272, on_rrp=17_991_468_781, term_rrp=3_056_191_686,
                    mmf=6_409_774_689,
                    components=[112_417_034_272, 17_991_468_781, 3_056_191_686, 6_409_774_689,
                                30_100_334, 47_901_280],
                    subtotal=139_952_471_042),
    "2025-12": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_31-12-2025.pdf",
                    page=9, tbills=122_325_714_946, on_rrp=19_279_408_559, term_rrp=5_548_439_332,
                    mmf=None,
                    # US T-bills, overnight RRP, term RRP, cash
                    components=[122_325_714_946, 19_279_408_559, 5_548_439_332, 33_952_735],
                    subtotal=147_187_515_572),
    "2026-03": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_31-03-2026.pdf",
                    page=9, tbills=117_035_732_050, on_rrp=19_334_717_169, term_rrp=4_745_558_242,
                    mmf=None,
                    components=[117_035_732_050, 19_334_717_169, 4_745_558_242, 107_021_630],
                    subtotal=141_223_029_091),
    "2026-06": dict(file="Opinion___Report_-_Tether_International_Financial_Figure_30-06-2026.pdf",
                    page=9, tbills=114_960_963_604, on_rrp=18_625_552_412, term_rrp=6_993_428_950,
                    mmf=None,
                    # US T-bills, overnight RRP, term RRP, non-US T-bills, cash
                    components=[114_960_963_604, 18_625_552_412, 6_993_428_950, 22_374_689,
                                40_307_440],
                    subtotal=140_642_627_095),
    "2026-09": dict(file="ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_30-09-2026.pdf",
                    page=9, tbills=122_839_738_995, on_rrp=9_518_706_336, term_rrp=7_177_537_907,
                    mmf=None,
                    components=[122_839_738_995, 9_518_706_336, 7_177_537_907, 21_981_521,
                                20_427_407],
                    subtotal=139_578_392_166,
                    # "Total Assets (1+2+3+4+5+6+7)", the Reserves for Tether tokens in circulation
                    total_reserves=191_451_091_374),
}

# Statements in the reports' text that the page relies on, checked on every
# build (whitespace collapsed): (key, file, phrase).
REPORT_TEXT = [
    # The Dec 2024 report (approved 31 Jan 2025) already says the group moved.
    ("relocation", "ISAE_3000R_-_Opinion_on_Tether_Consolidated_Financials_Figures_31.12.2024.pdf",
     "relocated from the British Virgin Islands to El Salvador in January 2025"),
    # The kind of opinion BDO gives: reasonable assurance under ISAE 3000 (Revised).
    ("assurance", "ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_30-09-2026.pdf",
     "to perform a reasonable assurance"),
    ("assurance-standard", "ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_30-09-2026.pdf",
     "ISAE 3000 Revised"),
    # Footnote 4 on the bills line: what "U.S. Treasury Bills" means.
    ("bills-maturity", "ISAE_3000R_-_Opinion_Tether_International_Financial_Figure_30-09-2026.pdf",
     "U.S. Treasury Bills with a weighted average maturity of less than 90 days"),
]


# Who signed each quarterly opinion (first quarter-end, firm as printed).
# All are reasonable-assurance engagements under ISAE 3000 (Revised); verify()
# checks every report names its signer and no other.
SIGNERS = [
    ("2021-06", "Moore Cayman"),
    ("2021-12", "MHA Cayman"),
    ("2022-06", "BDO Italia S.p.A."),
    ("2025-12", "BDO Advisory Services S.r.l."),
]


def signer(date: str) -> str:
    return [f for start, f in SIGNERS if start <= date][-1]


def layout_pages(pdf: Path) -> list[str]:
    out = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, check=True)
    return out.stdout.decode("utf-8", "replace").split("\f")


def verify(raw: Path) -> None:
    """Every recorded figure is on its page; the components add to the subtotal."""
    for date, r in TETHER.items():
        pages = layout_pages(raw / "tether" / r["file"])
        page = pages[r["page"] - 1]
        for v in [r["tbills"], r["subtotal"], *r["components"]]:
            s = f"{v:,}"
            if v and s not in page:
                raise ValueError(f"tether {date}: {s} not on page {r['page']} of {r['file']}")
        if sum(r["components"]) != r["subtotal"]:
            raise ValueError(f"tether {date}: components sum {sum(r['components']):,} != {r['subtotal']:,}")
        if r["tbills"] not in r["components"]:
            raise ValueError(f"tether {date}: tbills not among the components")
        if r.get("total_reserves") and f"{r['total_reserves']:,}" not in page:
            raise ValueError(f"tether {date}: total reserves not on page {r['page']}")
    for date, r in TETHER.items():
        text = " ".join(" ".join(layout_pages(raw / "tether" / r["file"])).split())
        firm = signer(date)
        for phrase in (firm, "ISAE 3000", "reasonable assurance"):
            if phrase not in text:
                raise ValueError(f"tether {date}: '{phrase}' not in {r['file']}")
        others = [f for _, f in SIGNERS if f != firm and f in text]
        if others:
            raise ValueError(f"tether {date}: expected signer {firm}, also found {others}")
    for key, file, phrase in REPORT_TEXT:
        text = " ".join(" ".join(layout_pages(raw / "tether" / file)).split())
        if phrase not in text:
            raise ValueError(f"tether: '{phrase}' ({key}) not in {file}")


def file_urls(raw: Path) -> dict[str, str]:
    import json
    manifest = json.loads((raw / "manifest.json").read_text(encoding="utf-8"))
    return {k.split("/", 1)[1]: v["url"] for k, v in manifest.items() if k.startswith("tether/")}
