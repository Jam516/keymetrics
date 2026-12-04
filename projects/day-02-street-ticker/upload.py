# /// script
# requires-python = ">=3.12"
# dependencies = ["boto3>=1.34"]
# ///
"""Day 2 (street-ticker): upload data/raw/r2/v1/ to the R2 bucket (S3 API).

Run from the repo root: uv run projects/day-02-street-ticker/upload.py [--verify-only]

The prefix comes from analysis/common.py VERSION (one constant for build.py and this script).
Published objects are immutable: an object whose remote bytes differ from the local file is never
overwritten; the script refuses and asks for a new VERSION instead.

Credentials: R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY from keymetrics/.env.local
(read here, never printed). District files are gzip bytes, uploaded with
Content-Encoding: gzip; objects whose ETag already equals the local MD5 are skipped.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import boto3
from botocore.config import Config

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "analysis"))
from common import R2DIR, VERSION  # noqa: E402

REPO = HERE.parents[1]
SRC = R2DIR
PREFIX = f"{VERSION}/"
BUCKET = "street-ticker-bucket"
ENDPOINT = "https://bcc9fd2ec6f9ccf3259f6fde03d3f245.r2.cloudflarestorage.com"
IMMUTABLE = "public, max-age=86400, immutable"


def env() -> dict[str, str]:
    out = {}
    for line in (REPO / ".env.local").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    missing = [k for k in ("R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY") if not out.get(k)]
    if missing:
        raise SystemExit(f"upload.py: missing {', '.join(missing)} in .env.local")
    return out


def client():
    e = env()
    return boto3.client(
        "s3", endpoint_url=ENDPOINT, region_name="auto",
        aws_access_key_id=e["R2_ACCESS_KEY_ID"], aws_secret_access_key=e["R2_SECRET_ACCESS_KEY"],
        config=Config(max_pool_connections=32, retries={"max_attempts": 5, "mode": "standard"}),
    )


def remote_etags(s3) -> dict[str, str]:
    tags = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix=PREFIX):
        for o in page.get("Contents", []):
            tags[o["Key"]] = o["ETag"].strip('"')
    return tags


def plan() -> list[tuple[str, Path, dict]]:
    items = []
    for f in sorted((SRC / "districts").glob("*.json")):
        items.append((f"{PREFIX}districts/{f.name}", f, {
            "ContentType": "application/json", "ContentEncoding": "gzip", "CacheControl": IMMUTABLE}))
    # The manifest is plain JSON, immutable like the rest (a new build means a new VERSION).
    items.append((f"{PREFIX}manifest.json", SRC / "manifest.json", {
        "ContentType": "application/json", "CacheControl": IMMUTABLE}))
    return items


def verify(s3) -> None:
    tags = remote_etags(s3)
    n = sum(1 for k in tags if k.startswith(f"{PREFIX}districts/"))
    local = len(list((SRC / "districts").glob("*.json")))
    print(f"upload.py: verify: {n} district objects under {PREFIX}districts/ (local {local}); "
          f"manifest {'present' if f'{PREFIX}manifest.json' in tags else 'MISSING'}")
    key = f"{PREFIX}districts/e8.json" if f"{PREFIX}districts/e8.json" in tags else sorted(tags)[0]
    obj = s3.get_object(Bucket=BUCKET, Key=key)
    body = obj["Body"].read()
    doc = json.loads(gzip.decompress(body) if body[:2] == b"\x1f\x8b" else body)
    print(f"upload.py: verify: read back {key}: {len(body):,} bytes, ContentEncoding={obj.get('ContentEncoding')}, "
          f"ContentType={obj.get('ContentType')}, CacheControl={obj.get('CacheControl')}, "
          f"district={doc.get('district')}, streets={len(doc.get('streets', []))}")
    if n != local:
        raise SystemExit("upload.py: verify failed: remote count differs from local")


def main() -> None:
    s3 = client()
    if "--verify-only" in sys.argv:
        verify(s3)
        return
    remote = remote_etags(s3)
    todo = []
    skipped = 0
    conflicts = []
    for key, path, extra in plan():
        md5 = hashlib.md5(path.read_bytes()).hexdigest()
        if remote.get(key) == md5:
            skipped += 1
        elif key in remote:
            conflicts.append(key)
        else:
            todo.append((key, path, extra))
    if conflicts:
        raise SystemExit(f"upload.py: refusing: {len(conflicts)} objects under {PREFIX} already exist with "
                         f"different bytes (e.g. {conflicts[0]}). Published objects are immutable; bump "
                         "VERSION in analysis/common.py, rebuild and upload to the new prefix.")
    print(f"upload.py: {len(todo)} to upload, {skipped} unchanged (skipped)")

    def put(item):
        key, path, extra = item
        s3.put_object(Bucket=BUCKET, Key=key, Body=path.read_bytes(), **extra)
        return key

    done = 0
    with ThreadPoolExecutor(max_workers=24) as ex:
        futs = [ex.submit(put, it) for it in todo]
        for f in as_completed(futs):
            f.result()
            done += 1
            if done % 250 == 0:
                print(f"upload.py: {done}/{len(todo)}", flush=True)
    print(f"upload.py: uploaded {done}")
    verify(s3)


if __name__ == "__main__":
    main()
