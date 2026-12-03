import { extent } from "d3-array"
import { scaleLinear } from "d3-scale"

import type { Tick } from "@/kit/charts/primitives"

/**
 * A "nice" linear value scale mapped to 0..100, with 3–5 ticks.
 * `invert` = true maps larger values to smaller numbers (SVG y grows down).
 */
export function valueScale(
  values: (number | null | undefined)[],
  {
    domain,
    includeZero = true,
    invert = true,
    count = 4,
    format,
  }: {
    domain?: [number, number]
    includeZero?: boolean
    invert?: boolean
    count?: number
    format: (v: number) => string
  }
) {
  const vals = values.filter((v): v is number => v != null && Number.isFinite(v))
  let [lo, hi] = domain ?? (extent(vals) as [number, number])
  if (lo === undefined || hi === undefined) [lo, hi] = [0, 1]
  if (!domain && includeZero) {
    lo = Math.min(lo, 0)
    hi = Math.max(hi, 0)
  }
  const s = scaleLinear().domain([lo, hi]).range(invert ? [100, 0] : [0, 100])
  if (!domain) s.nice(count)
  let tv = s.ticks(count)
  // keep 3–5 lines: thin out when nice() produced too many
  if (tv.length > 5) tv = tv.filter((_, i) => i % 2 === (tv.includes(0) ? tv.indexOf(0) % 2 : 0))
  const ticks: Tick[] = tv.map((v) => ({ value: v, label: format(v) }))
  const [d0, d1] = s.domain() as [number, number]
  return {
    at: (v: number) => s(v),
    ticks,
    domain: [d0, d1] as [number, number],
    /** The zero line, when zero is inside the domain. */
    zero: d0 <= 0 && d1 >= 0 ? 0 : null,
  }
}
