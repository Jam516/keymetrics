import { formatNum, type NumFormat } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/** Which direction is good. Omit (or null) when neither is: the badge stays ink. */
export type DeltaBetter = "up" | "down" | null

/**
 * A change, never shown by colour alone: an arrow, the value and the period.
 * Colour means good or bad, never direction: --k-good when the move is in the
 * `better` direction, --k-bad when it is against it. Without `better` the
 * arrow and text stay ink. Screen readers hear "up 4.4% year on year".
 */
export function DeltaBadge({
  value,
  period,
  context,
  better,
  suffix = "%",
  decimals = 1,
  prefix,
}: NumFormat & {
  /** Signed change, e.g. 4.4 or -2.1. */
  value: number
  /** What the change is measured against, shown after the value, e.g. "year on year". */
  period?: string
  /** Extra context for screen readers only, e.g. "since the previous half-hour". */
  context?: string
  /** "up" where a rise is good, "down" where a fall is good; omit for neutral ink. */
  better?: DeltaBetter
}) {
  const rounded = Number(value.toFixed(decimals))
  const dir = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat"
  const tone =
    dir === "flat" ? "flat" : better == null ? "neutral" : dir === better ? "good" : "bad"
  const arrow = dir === "up" ? "▲" : dir === "down" ? "▼" : "■"
  const word = dir === "flat" ? "unchanged" : dir
  const abs = formatNum(Math.abs(rounded), { prefix, suffix, decimals })
  const tail = [period, context].filter(Boolean).join(" ")
  return (
    <span className="k-numbers-delta" data-dir={dir} data-tone={tone}>
      <span aria-hidden="true">
        <span className="k-numbers-delta-arrow">{arrow}</span>
        <span className="k-numbers-delta-val">{dir === "flat" ? "0" : abs}</span>
        {period ? ` ${period}` : null}
      </span>
      <span className="k-sr">
        {dir === "flat" ? `${word}${tail ? ` ${tail}` : ""}` : `${word} ${abs}${tail ? ` ${tail}` : ""}`}
      </span>
    </span>
  )
}
