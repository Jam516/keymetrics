"""Exploration: atlas PNG size against the encoding floor."""
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import build as B  # noqa: E402

key = sys.argv[1]
p, d = B.stack("VNP46A3", key, [B.NN, f"{B.NN}_Quality"])
d = {k: v[:, 31:187, 12:226] for k, v in d.items()}
for floor, ceil, step in ((1, 100, 1), (1, 100, 3), (2, 100, 1), (2, 100, 3), (3, 100, 3)):
    if True:
        e = B.Enc(floor, ceil)
        fr = [e.encode(np.nan_to_num(d[B.NN][t]), ~B.valid_mask(d[B.NN][t], d[f"{B.NN}_Quality"][t])) for t in range(len(p))]
        a = np.concatenate(fr, axis=0)
        m = (a > 0) & (a < 255)
        a = np.where(m, ((a.astype(int) - 1) // step) * step + 1 + step // 2, a).clip(0, 254).astype(np.uint8) if step > 1 else a
        a = np.where(m, np.maximum(a, 1), a)
        b = io.BytesIO(); Image.fromarray(a, "L").save(b, "PNG", optimize=True, compress_level=9)
        print(key, floor, ceil, step, round(len(b.getvalue()) / 1e6, 2), "MB")
