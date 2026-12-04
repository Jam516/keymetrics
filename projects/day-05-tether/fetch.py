# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Day 5 (tether): recreate data/raw/ from the primary sources.

Run from the repo root: uv run projects/day-05-tether/fetch.py

data/raw/ is gitignored: nothing large is committed, and anyone can rebuild
it with this script. Standard library only. Files already present are kept
(delete data/raw/ to force a full refresh); every download is listed in
data/raw/manifest.json with its URL and retrieval date.

  tic/       US Treasury TIC: Table 3 (all countries, monthly, total /
             long-term / short-term holdings), Table 5 (major foreign
             holders), mfhhis01.txt (MFH history), mfh.txt (current MFH),
             the TIC country-code list (which region El Salvador is in), and the
             June 2024 and June 2025 annual surveys (shl2024r.pdf, shl2025r.pdf).
  tether/    every PDF linked from tether.to/en/transparency (Reports tab):
             the quarterly Moore / MHA Cayman and BDO assurance opinions with the reserves
             report, 2021 to 2026, plus the older 2017-2018 letters.
  circle/    Circle's USDC monthly examination reports (circle.com/transparency)
             for the quarter-end months, 2021-03 to 2026-09.
  sec/       Circle Reserve Fund (BlackRock Funds, series USDXX) Form N-MFP
             filings from SEC EDGAR, for the quarter-end months (cross-check).
"""

import json
import re
import sys
import time
from datetime import date
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"
UA = "keymetrics.world data research"
TODAY = date.today().isoformat()

TIC_BASE = "https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/"
TIC_FILES = ["slt_table3.txt", "slt_table5.txt", "mfhhis01.txt", "mfh.txt", "fctry-nov2022.pdf",
             # Annual benchmark surveys of foreign holdings (SHL), June 2024 and June 2025:
             # Table A7 gives each country's short-term Treasuries, El Salvador included.
             "shl2024r.pdf", "shl2025r.pdf"]

TETHER_PAGE_DATA = "https://tether.to/page-data/en/transparency/page-data.json"

manifest: dict[str, dict] = {}


def get(url: str, *, accept: str | None = None, tries: int = 3) -> bytes:
    headers = {"User-Agent": UA}
    if accept:
        headers["Accept"] = accept
    for i in range(tries):
        try:
            with urlopen(Request(url, headers=headers), timeout=120) as r:
                return r.read()
        except HTTPError as e:
            if e.code in (429, 503) and i < tries - 1:
                time.sleep(5 * (i + 1))
                continue
            raise
    raise RuntimeError(url)


def save(rel: str, url: str, *, polite: float = 0.0) -> Path:
    path = RAW / rel
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        body = get(url)
        path.write_bytes(body)
        print(f"fetch.py: {rel} ({len(body) / 1024:.1f} KB) <- {url}")
        if polite:
            time.sleep(polite)
        manifest[rel] = {"url": url, "retrieved": TODAY}
    else:
        manifest.setdefault(rel, {"url": url, "retrieved": TODAY})
    return path


def fetch_tic() -> None:
    for f in TIC_FILES:
        save(f"tic/{f}", TIC_BASE + f)


def fetch_tether() -> None:
    """Every PDF linked from the transparency page's Gatsby page data."""
    body = get(TETHER_PAGE_DATA).decode("utf-8", "replace")
    links = sorted(set(re.findall(r"//assets\.ctfassets\.net/[^\"\s]+?\.pdf", body)))
    if len(links) < 20:
        raise SystemExit(f"fetch.py: only {len(links)} Tether PDFs found; has the page changed?")
    (RAW / "tether").mkdir(parents=True, exist_ok=True)
    (RAW / "tether" / "transparency-page-data.json").write_text(body, encoding="utf-8")
    manifest["tether/transparency-page-data.json"] = {"url": TETHER_PAGE_DATA, "retrieved": TODAY}
    for link in links:
        url = "https:" + link
        save(f"tether/{link.rsplit('/', 1)[1]}", url)


CIRCLE_PAGE = "https://www.circle.com/transparency"
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


def circle_month(url: str) -> tuple[int, int] | None:
    """(year, month) of a USDC report URL, or None if it is not a USDC report."""
    name = url.rsplit("/", 1)[1].replace("%20", " ").replace("-", " ")
    if "USDC" not in name:
        return None
    m = re.search(r"(20\d\d) USDC.*?(" + "|".join(MONTHS) + r")", name)
    if not m:
        return None
    return int(m.group(1)), MONTHS.index(m.group(2)) + 1


def fetch_circle() -> None:
    """USDC examination reports for every quarter-end month, 2020-03 to 2026-09."""
    body = get(CIRCLE_PAGE).decode("utf-8", "replace")
    links = sorted(set(re.findall(r"https://[^\"']*hubspotusercontent[^\"']*\.pdf", body)))
    picked = {}
    for url in links:
        ym = circle_month(url)
        if ym and ym[1] % 3 == 0 and (2020, 3) <= ym <= (2026, 9):
            picked[ym] = url
    expected = [(y, m) for y in range(2020, 2027) for m in (3, 6, 9, 12) if (y, m) <= (2026, 9)]
    missing = [ym for ym in expected if ym not in picked]
    if missing:
        print(f"fetch.py: Circle reports not listed for {missing}")
    for (y, m), url in sorted(picked.items()):
        save(f"circle/usdc-{y}-{m:02d}.pdf", url, polite=0.5)


SEC_SEARCH = ("https://efts.sec.gov/LATEST/search-index?q=%22Circle%20Reserve%20Fund%22"
              "&forms=N-MFP3")


def fetch_sec() -> None:
    """Circle Reserve Fund N-MFP3 filings (BlackRock Funds, CIK 844779), quarter-end
    months. N-MFP3 replaced N-MFP2 in June 2024; EDGAR full-text search finds no
    earlier N-MFP2 filing naming the fund, so the cross-check starts 2024-06.
    The latest amendment for a period wins."""
    hits = json.loads(get(SEC_SEARCH))["hits"]["hits"]
    time.sleep(0.2)
    best: dict[str, tuple[str, str]] = {}
    for h in hits:
        s = h["_source"]
        period = s["period_ending"]
        if int(period[5:7]) % 3:
            continue
        cand = (s["file_date"], s["adsh"])
        if period not in best or cand > best[period]:
            best[period] = cand
    for period, (_, adsh) in sorted(best.items()):
        cik = "844779"
        url = f"https://www.sec.gov/Archives/edgar/data/{cik}/{adsh.replace('-', '')}/primary_doc.xml"
        save(f"sec/nmfp3-{period[:7]}-{adsh}.xml", url, polite=0.2)


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    mpath = RAW / "manifest.json"
    if mpath.exists():
        manifest.update(json.loads(mpath.read_text(encoding="utf-8")))
    steps = sys.argv[1:] or ["tic", "tether", "circle", "sec"]
    try:
        for s in steps:
            globals()[f"fetch_{s}"]()
    finally:
        mpath.write_text(json.dumps(manifest, indent=1, sort_keys=True), encoding="utf-8")


if __name__ == "__main__":
    main()
