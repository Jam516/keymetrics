# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Day 2 (street-ticker): derive what the page needs from data/raw/ into data/public/.

Run from the repo root: uv run projects/day-02-street-ticker/build.py

Writes small, derived JSON only (story.tsx imports it). Fails when
data/public/ is over the lookup budget of 1024 KB
(kit/cli/budgets.mjs; pnpm ship checks it again).
"""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"
PUBLIC = HERE / "data" / "public"
BUDGET_BYTES = 1048576  # kit/cli/budgets.mjs, template "lookup"


def write(name: str, data: object) -> None:
    """Write compact JSON to data/public/<name>."""
    PUBLIC.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC / name).write_text(text + "\n", encoding="utf-8")


def build() -> None:
    if not RAW.exists() or not any(RAW.iterdir()):
        raise SystemExit("build.py: data/raw/ is empty; run fetch.py first.")
    # DRAFT: read data/raw/, derive what the story needs, then write it:
    # write("rows.json", [{"key": ..., "name": ..., "value": ..., "aliases": [...]}, ...])
    raise SystemExit("build.py: the derivation is not written yet.")


def check_budget() -> None:
    total = sum(f.stat().st_size for f in PUBLIC.rglob("*") if f.is_file())
    print(f"build.py: data/public/ is {total / 1024:.1f} KB of {BUDGET_BYTES / 1024:.0f} KB")
    if total > BUDGET_BYTES:
        raise SystemExit(f"build.py: data/public/ is over budget ({total} > {BUDGET_BYTES} bytes)")


if __name__ == "__main__":
    build()
    check_budget()
