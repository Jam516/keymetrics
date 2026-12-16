/*
 * kit/maps/night-lights: frame statistics and the no-data veil, shared by the
 * WebGL engine (client) and the static frame (server). Pure functions over
 * 8-bit frames encoded per FRAMES.md (0 below the floor, 1–254 light on the
 * log scale, 255 no data). Drawing only: the values are never changed.
 */

const NODATA = 255

/** A frame's 97th percentile of lit, valid pixels (encoded 1..254; -1 if none) and its no-data share. */
export function frameStats(px: Uint8Array, stride: number, ox: number, oy: number, w: number, h: number) {
  const hist = new Uint32Array(256)
  for (let y = 0; y < h; y++) {
    const row = (oy + y) * stride + ox
    for (let x = 0; x < w; x++) hist[px[row + x]]++
  }
  const lit = w * h - hist[0] - hist[NODATA]
  let p97 = -1
  if (lit > 0) {
    const want = Math.ceil(lit * 0.97)
    let acc = 0
    for (let v = 1; v < NODATA; v++) {
      acc += hist[v]
      if (acc >= want) {
        p97 = v
        break
      }
    }
  }
  return { p97, nd: hist[NODATA] / Math.max(1, w * h) }
}

/**
 * The veil of one frame: its no-data mask, dilated by one pixel and blurred
 * (two box passes of radius 2, about a Gaussian of σ 1.6 px), written as
 * 0..255 into `out` at the same place. A gap then reads as a soft patch of
 * cloud; the dilation keeps every no-data pixel fully veiled (the veil only
 * ever spreads over valid pixels, never shrinks off a gap).
 */
export function veilFrame(px: Uint8Array, out: Uint8Array, stride: number, ox: number, oy: number, w: number, h: number) {
  const a = new Float32Array(w * h)
  const b = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = (oy + y) * stride + ox
    for (let x = 0; x < w; x++) a[y * w + x] = px[row + x] === NODATA ? 1 : 0
  }
  // dilate (3 × 3 max)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0
      for (let dy = -1; dy <= 1 && !m; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        for (let dx = -1; dx <= 1; dx++) {
          if (a[yy * w + Math.min(w - 1, Math.max(0, x + dx))]) {
            m = 1
            break
          }
        }
      }
      b[y * w + x] = m
    }
  const r = 2
  const box = (src: Float32Array, dst: Float32Array, horizontal: boolean) => {
    const len = horizontal ? w : h
    const lines = horizontal ? h : w
    const k = 1 / (2 * r + 1)
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => {
        const c = Math.min(len - 1, Math.max(0, i))
        return horizontal ? l * w + c : c * w + l
      }
      let acc = 0
      for (let i = -r; i <= r; i++) acc += src[at(i)]
      for (let i = 0; i < len; i++) {
        dst[at(i)] = acc * k
        acc += src[at(i + r + 1)] - src[at(i - r)]
      }
    }
  }
  box(b, a, true)
  box(a, b, false)
  box(b, a, true)
  box(a, b, false)
  for (let y = 0; y < h; y++) {
    const row = (oy + y) * stride + ox
    for (let x = 0; x < w; x++) {
      // a no-data pixel is always fully veiled
      const v = px[row + x] === NODATA ? 1 : b[y * w + x]
      out[row + x] = Math.round(Math.min(1, v * 1.15) * 255)
    }
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((p, q) => p - q)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * The coarse layer's gain on the encoded scale (0..1 units): for every
 * (city, year) with data, the gap between the median of the city's monthly
 * 97th percentiles that year and the coarse layer's 97th percentile inside
 * the city's box; the median of those gaps. 0 with no pairs. Clamped to a
 * sane range so one odd frame cannot blow the map out.
 */
export function calibrate(pairs: { coast: number; city: number[] }[]): number {
  if (!pairs.length) return 0
  const gaps = pairs.map((p) => median(p.city) - p.coast)
  return Math.min(0.25, Math.max(-0.1, median(gaps) / 254))
}
