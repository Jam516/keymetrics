/**
 * Clean a land/water mask (255 land, 0 water) for drawing a coastline: the
 * product's Land_Water_Mask flags many single inland water pixels, whose
 * edges would draw as noise. Water patches smaller than `minShare` of the
 * view become land, then land specks smaller than half that become water, so
 * the sea and the big lagoons stay. Drawing only: the values are untouched.
 * Shared by the server's static frame and the WebGL engine.
 */
export function cleanMask(src: Uint8Array, w: number, h: number, minShare = 0.015): Uint8Array {
  const out = Uint8Array.from(src, (v) => (v >= 128 ? 255 : 0))
  const fill = (isTarget: (v: number) => boolean, min: number, to: number) => {
    const seen = new Uint8Array(w * h)
    const stack: number[] = []
    const comp: number[] = []
    for (let i = 0; i < w * h; i++) {
      if (seen[i] || !isTarget(out[i])) continue
      comp.length = 0
      stack.push(i)
      seen[i] = 1
      while (stack.length) {
        const j = stack.pop()!
        comp.push(j)
        const x = j % w
        const y = (j / w) | 0
        const next = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]
        for (const k of next)
          if (k >= 0 && !seen[k] && isTarget(out[k])) {
            seen[k] = 1
            stack.push(k)
          }
      }
      if (comp.length < min) for (const j of comp) out[j] = to
    }
  }
  const n = w * h
  fill((v) => v === 0, n * minShare, 255)
  fill((v) => v === 255, n * minShare * 0.5, 0)
  return out
}

/**
 * Soften a cleaned mask for the WebGL coastline: two 3 × 3 box passes, so
 * the 0.5 contour the engine traces runs smooth instead of stepping along
 * pixel edges when a view is magnified. Drawing only.
 */
export function softMask(src: Uint8Array, w: number, h: number): Uint8Array {
  let a = Float32Array.from(src)
  let b = new Float32Array(w * h)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let acc = 0
        for (let dy = -1; dy <= 1; dy++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy)) * w
          for (let dx = -1; dx <= 1; dx++) acc += a[yy + Math.min(w - 1, Math.max(0, x + dx))]
        }
        b[y * w + x] = acc / 9
      }
    ;[a, b] = [b, a]
  }
  return Uint8Array.from(a, (v) => Math.round(v))
}
