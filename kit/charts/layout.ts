/**
 * Layout helpers shared by the server-rendered charts.
 *
 * Every chart draws its marks in an SVG whose viewBox is 0..100 on both axes
 * with preserveAspectRatio="none", so it fills the container's width at a
 * fixed pixel height. Lines use vector-effect="non-scaling-stroke", so the
 * stretch never shows. Anything that must keep its shape or size (text, dots,
 * markers) is HTML positioned in % over the SVG. Text therefore stays at its
 * CSS size (≥12px) at any width.
 */

/** A percentage string for CSS positions. */
export const pct = (n: number) => `${Number.isFinite(n) ? n.toFixed(3) : 0}%`

export type Placed<T> = T & { pos: number }

/**
 * Simple 1-D label collision avoidance: keeps each label's preferred position
 * where possible, and pushes overlapping neighbours apart so that centres are
 * at least `gap` apart, inside [lo, hi]. Positions are in px.
 */
export function spread<T extends { pos: number }>(
  items: T[],
  gap: number,
  lo: number,
  hi: number
): Placed<T>[] {
  const out: Placed<T>[] = [...items]
    .map((d) => ({ ...d }))
    .sort((a, b) => a.pos - b.pos)
  // forward pass: push down
  for (let i = 0; i < out.length; i++) {
    const min = i === 0 ? lo : out[i - 1].pos + gap
    out[i].pos = Math.max(out[i].pos, min)
  }
  // backward pass: pull back inside the bottom edge
  for (let i = out.length - 1; i >= 0; i--) {
    const max = i === out.length - 1 ? hi : out[i + 1].pos - gap
    out[i].pos = Math.min(out[i].pos, max)
  }
  // if the column is over-full, the forward pass wins (labels never overlap)
  for (let i = 1; i < out.length; i++) {
    out[i].pos = Math.max(out[i].pos, out[i - 1].pos + gap)
  }
  return out
}

/** Pads a [min, max] extent by a fraction of its span on each side. */
export function pad([a, b]: [number, number], f: number): [number, number] {
  const s = b - a || Math.abs(a) || 1
  return [a - s * f, b + s * f]
}
