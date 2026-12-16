# Frame contract: build.py → the kit's night-lights map

`build.py` writes the night-light frames; `kit/maps/night-lights/` draws them.
This file is the contract between the two. Change it only in both places at once.

## Where

`public/trends-data/accra-after-dark/v1/` (served at `/trends-data/accra-after-dark/v1/`).
A new prefix (`v2/`, …) for every change to the bytes; never overwrite a published prefix.
If the folder passes about 6 MB, stop and ask Kofi (R2).

## frames.json

```json
{
  "version": 1,
  "product": "VNP46A3 C2 NearNadir_Composite_Snow_Free",
  "encoding": { "scale": "log10", "floor": 0.5, "ceil": 500, "zero": 0, "nodata": 255 },
  "months": ["2012-01", "2012-02", "…", "2026-11"],
  "views": [
    {
      "id": "accra",
      "label": "Accra",
      "cadence": "monthly",
      "periods": ["2012-01", "…"],
      "bbox": [-0.55, 5.45, 0.35, 6.0],
      "width": 216,
      "height": 132,
      "atlases": [{ "file": "accra-0.png", "first": 0, "count": 179, "cols": 18 }],
      "mask": "accra-mask.png",
      "valid": [0.97, 0.88, "…"]
    }
  ]
}
```

- `months`: the page's timeline, one entry per month, oldest first.
- Each view has its own `periods` and `cadence` (`monthly` periods are `YYYY-MM`; `annual` periods are `YYYY`). The map shows, for timeline month `m`, the view's frame whose period is `m` (monthly) or `m`'s year (annual). A month missing from a monthly view's `periods` has no frame.
- `bbox`: `[west, south, east, north]` in degrees, on pixel edges of the 15″ (1/240°) grid, or of the view's own grid for a coarser view (`width` and `height` give the grid).
- `atlases`: frames laid out row-major, left to right then top to bottom, `cols` frames per atlas row, each frame `width` × `height` px. Frame `first + k` sits at column `k % cols`, row `floor(k / cols)`. Atlas side ≤ 4096 px.
- `mask` (optional): an 8-bit greyscale PNG, `width` × `height`, 255 land, 0 water, from the product's `Land_Water_Mask`. The map draws the coastline from it.
- `valid` (optional): per frame, the share of the view's land pixels that are not no-data.

## Pixel values (8-bit greyscale PNG, row 0 = north)

- `0`: below `floor` (dark, or noise).
- `1`–`254`: radiance on a log scale: `r = 10 ^ (log10(floor) + (v − 1) / 253 × (log10(ceil) − log10(floor)))` nW/cm²/sr. Values above `ceil` are 254.
- `255`: no data: the month's pixel is gap-filled (quality 2), fill, or has no valid observation. Never filled in.

Colour is the kit's job (one ramp, defined once in the kit); the PNGs carry only values.
