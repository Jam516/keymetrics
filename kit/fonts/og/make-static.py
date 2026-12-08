# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools"]
# ///
"""
Cut the social cards' static fonts (Satori reads TTF/OTF, not variable woff2)
from the variable latin woff2 files next/font downloads from Google Fonts for
the /trends pages, after `pnpm build`:

  uv run kit/fonts/og/make-static.py .next/static/media/<inter-latin>.woff2 \
      .next/static/media/<fraunces-opsz-latin>.woff2

writes Inter-Regular.ttf (wght 400), Inter-SemiBold.ttf (600) and
Fraunces-Light.ttf (wght 300, opsz 72) next to this file. Find the two files
in the built HTML of /trends: its two <link rel="preload" as="font"> (Inter first
by size: ~48 KB; Fraunces ~68 KB). Both faces are SIL OFL 1.1 (OFL-Inter.txt,
OFL-Fraunces.txt).

WOFF2 needs brotli; rather than another package, decompress with Node's
built-in zlib through a stand-in `brotli` module.
"""

import subprocess
import sys
import types
from pathlib import Path


def _decompress(data: bytes) -> bytes:
    js = (
        "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d))"
        ".on('end',()=>process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))))"
    )
    return subprocess.run(["node", "-e", js], input=data, capture_output=True, check=True).stdout


class _Decompressor:
    def process(self, data, output_buffer_limit=None):
        return _decompress(data)

    def is_finished(self):
        return True

    def can_accept_more_data(self):
        return False


sys.modules["brotli"] = types.SimpleNamespace(decompress=_decompress, Decompressor=_Decompressor)

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

OUT = Path(__file__).parent


def cut(src: str, name: str, loc: dict[str, float]) -> None:
    font = TTFont(src, recalcTimestamp=False)
    static = instancer.instantiateVariableFont(font, loc, updateFontNames=False)
    static.flavor = None
    static.save(OUT / name)
    print(f"make-static: {name} {loc} {len(static.getGlyphOrder())} glyphs")


if __name__ == "__main__":
    inter, fraunces = sys.argv[1], sys.argv[2]
    cut(inter, "Inter-Regular.ttf", {"wght": 400})
    cut(inter, "Inter-SemiBold.ttf", {"wght": 600})
    cut(fraunces, "Fraunces-Light.ttf", {"wght": 300, "opsz": 72})
