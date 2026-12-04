# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Day 2 (street-ticker): recreate data/raw/ from the primary source.

Run from the repo root: uv run projects/day-02-street-ticker/fetch.py

data/raw/ is gitignored: nothing large is committed, and anyone can rebuild
it with this script. Add packages to the `dependencies` list above (uv reads
the inline header); keep to the standard library where it does the job.
"""

from pathlib import Path
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"

# DRAFT: the primary source files. Name each source, with its period and
# licence, in project.json sources.
SOURCES: dict[str, str] = {
    # "file-name.csv": "https://…",
}


def main() -> None:
    if not SOURCES:
        raise SystemExit("fetch.py: add the source URLs to SOURCES first.")
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        req = Request(url, headers={"User-Agent": "keymetrics-20/1.0"})
        with urlopen(req) as r:
            body = r.read()
        (RAW / name).write_bytes(body)
        print(f"fetch.py: {name} ({len(body) / 1024:.1f} KB) <- {url}")


if __name__ == "__main__":
    main()
