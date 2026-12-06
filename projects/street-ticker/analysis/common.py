"""Shared paths and settings for the street-ticker pipeline (imported by the analysis scripts)."""

from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
RAW = PROJECT / "data" / "raw"
WORK = RAW / "work"            # intermediate parquet (gitignored with data/raw)
PUBLIC = PROJECT / "data" / "public"
# R2 object prefix and local mirror: bump on any schema or data change; never overwrite a published prefix.
VERSION = "v4"
R2DIR = RAW / "r2" / VERSION

MEMORY_LIMIT = "12GB"
THREADS = 6

FIRST_YEAR = 1995
# Piecewise-linear street deviation periods (PLAN.md): [start, end) in decimal years.
KNOTS = [1995.0, 2002.0, 2008.0, 2016.0]


def connect():
    import duckdb

    WORK.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    con.execute(f"SET memory_limit='{MEMORY_LIMIT}'")
    con.execute(f"SET threads={THREADS}")
    con.execute(f"SET temp_directory='{(WORK / 'duck_tmp').as_posix()}'")
    con.execute("SET preserve_insertion_order=false")
    return con
