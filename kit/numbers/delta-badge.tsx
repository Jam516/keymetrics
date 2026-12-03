import { formatNum, type NumFormat } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/**
 * A change, never shown by colour alone: an arrow, the value and the period,
 * coloured with --k-up / --k-down. Screen readers hear "up 4.4% year on year".
 */
export function DeltaBadge({
  value,
  period,
  suffix = "%",
  decimals = 1,
  prefix,
}: NumFormat & {
  /** Signed change, e.g. 4.4 or -2.1. */
  value: number
  /** What the change is measured against, e.g. "year on year" or "since Dec 2012". */
  period: string
}) {
  const rounded = Number(value.toFixed(decimals))
  const dir = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat"
  const arrow = dir === "up" ? "▲" : dir === "down" ? "▼" : "■"
  const word = dir === "flat" ? "unchanged" : dir
  const abs = formatNum(Math.abs(rounded), { prefix, suffix, decimals })
  return (
    <span className="k-numbers-delta" data-dir={dir}>
      <span aria-hidden="true">
        <span className="k-numbers-delta-arrow">{arrow}</span>
        <span className="k-numbers-delta-val">{dir === "flat" ? "0" : abs}</span>{" "}
        {period}
      </span>
      <span className="k-sr">
        {dir === "flat" ? `${word} ${period}` : `${word} ${abs} ${period}`}
      </span>
    </span>
  )
}
