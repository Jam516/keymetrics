# /// script
# requires-python = ">=3.12"
# dependencies = ["duckdb>=1.1"]
# ///
"""Step 1: Price Paid CSV -> parquet (categories A and B, normalised address fields).

Writes data/raw/work/ppd.parquet and prints row counts.
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RAW, WORK, connect  # noqa: E402


def norm(col: str) -> str:
    # upper case, punctuation to space, collapse spaces, trim
    return f"trim(regexp_replace(regexp_replace(upper(coalesce({col}, '')), '[^A-Z0-9 ]', ' ', 'g'), ' +', ' ', 'g'))"


def main() -> None:
    t0 = time.time()
    con = connect()
    src = (RAW / "pp-complete.csv").as_posix()
    out = (WORK / "ppd.parquet").as_posix()
    con.execute(f"""
    COPY (
      SELECT
        CAST(price AS INTEGER) AS price,
        CAST(substr(dt, 1, 10) AS DATE) AS date,
        upper(trim(postcode)) AS postcode,
        ptype, old_new, duration,
        {norm('paon')} AS paon,
        {norm('saon')} AS saon,
        {norm('street')} AS street,
        {norm('locality')} AS locality,
        {norm('town')} AS town,
        ppd_cat
      FROM read_csv('{src}', header=false, quote='"', escape='"', all_varchar=true,
        columns={{'tid':'VARCHAR','price':'VARCHAR','dt':'VARCHAR','postcode':'VARCHAR','ptype':'VARCHAR',
                 'old_new':'VARCHAR','duration':'VARCHAR','paon':'VARCHAR','saon':'VARCHAR','street':'VARCHAR',
                 'locality':'VARCHAR','town':'VARCHAR','district':'VARCHAR','county':'VARCHAR',
                 'ppd_cat':'VARCHAR','rec':'VARCHAR'}})
    ) TO '{out}' (FORMAT parquet, COMPRESSION zstd, ROW_GROUP_SIZE 1000000)
    """)
    print(con.execute(f"""
      SELECT ppd_cat, count(*) n, min(date), max(date) FROM '{out}' GROUP BY 1 ORDER BY 1
    """).fetchall())
    print(f"01_load: {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
