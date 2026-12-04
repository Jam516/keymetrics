import type { ReactNode } from "react"

import { CountUp } from "@/kit/numbers/count-up"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import { formatNum, type NumFormat } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/**
 * One big number with a one-line context and an optional delta.
 * The numeral uses the text face (Geist 800) in every skin, never mono: mono
 * puts decimal points in full-width cells, so "2.1" reads as "21". A number
 * with a point or comma is tracked looser (data-sep), so it never closes up.
 * The Lookup result panel sets it in the skin's display face instead.
 */
export function BigStat({
  value,
  context,
  delta,
  source,
  countUp = false,
  size = "lg",
  ...format
}: NumFormat & {
  value: number
  /** One line that says what the number is. */
  context: ReactNode
  delta?: {
    value: number
    period: string
    suffix?: string
    decimals?: number
    /** Which direction is good; omit for neutral ink. */
    better?: "up" | "down"
  }
  /** Short source line, e.g. "US Treasury, FY2026". */
  source?: ReactNode
  /** Count up once when scrolled into view (an island). Default false. */
  countUp?: boolean
  size?: "md" | "lg"
}) {
  return (
    <div className="k-numbers-stat" data-size={size}>
      <p className="k-numbers-stat-num" data-sep={/[.,]/.test(formatNum(value, format)) ? "" : undefined}>
        {countUp ? <CountUp value={value} {...format} /> : formatNum(value, format)}
      </p>
      <p className="k-numbers-stat-context">{context}</p>
      {delta ? (
        <p className="k-numbers-stat-delta">
          <DeltaBadge {...delta} />
        </p>
      ) : null}
      {source ? <p className="k-numbers-stat-source">Source: {source}</p> : null}
    </div>
  )
}
