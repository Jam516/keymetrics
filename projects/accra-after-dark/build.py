# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""accra-after-dark: derive what the page needs from data/raw/ into data/public/.

Run from the repo root: uv run projects/accra-after-dark/build.py

Writes small, derived JSON only (story.tsx imports it). Fails when
data/public/ is over the map-story budget of 1024 KB
(kit/cli/budgets.mjs; pnpm ship checks it again).

Modelled claims (priors, noise model, band scale, seeds, split rules): from
the first build, also write every model setting and the quantities the fit
estimated to a file here (e.g. write("model.json", {...})) and list it in
project.json "appendix" (e.g. ["data/public/model.json"]). The fact-checker
gets those files; without them it returns CANNOT VERIFY. Leave "appendix"
empty when every claim re-derives from the raw source alone.
"""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "raw"
PUBLIC = HERE / "data" / "public"
BUDGET_BYTES = 1048576  # kit/cli/budgets.mjs, template "map-story"


def write(name: str, data: object) -> None:
    """Write compact JSON to data/public/<name>."""
    PUBLIC.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC / name).write_text(text + "\n", encoding="utf-8")


def build() -> None:
    if not RAW.exists() or not any(RAW.iterdir()):
        raise SystemExit("build.py: data/raw/ is empty; run fetch.py first.")
    # DRAFT: read data/raw/, derive what the story needs, then write it:
    # write("areas.json", [{"name": ..., "value": ...}]); write("areas.topo.json", topo)
    raise SystemExit("build.py: the derivation is not written yet.")


def check_budget() -> None:
    files = sorted(f for f in PUBLIC.rglob("*") if f.is_file())
    for f in files:
        print(f"build.py:   {f.relative_to(PUBLIC).as_posix()}  {f.stat().st_size / 1024:.1f} KB")
    total = sum(f.stat().st_size for f in files)
    print(f"build.py: data/public/ is {total / 1024:.1f} KB of {BUDGET_BYTES / 1024:.0f} KB")
    if total > BUDGET_BYTES:
        raise SystemExit(f"build.py: data/public/ is over budget ({total} > {BUDGET_BYTES} bytes)")


if __name__ == "__main__":
    build()
    check_budget()
