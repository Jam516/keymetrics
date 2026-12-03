import type { Better } from "@/kit/live/types"
import { DeltaBadge } from "@/kit/numbers/delta-badge"

import "./live.css"

export type TickerItem = {
  label: string
  /** Formatted value, e.g. "56.3%". */
  value: string
  /** Signed change; omit for no badge. */
  delta?: number
  /** Unit after the change, e.g. " pts" (default) or "%". */
  deltaSuffix?: string
  /** Decimal places for the change. Default 1. */
  deltaDecimals?: number
  /** Which direction is good. null: colour stays neutral (arrow + text only). */
  better?: Better
}

/**
 * A compact row of live figures in an even grid, so the last item never
 * strands on a row of its own. Server-safe (no hooks). Each change is the
 * shared numbers DeltaBadge (kit/numbers/delta-badge.tsx).
 */
export function Ticker({
  items,
  label,
  since,
}: {
  items: TickerItem[]
  /** Accessible name for the list, e.g. "Generation mix now". */
  label: string
  /** Screen-reader context for the changes, e.g. "since the previous half-hour". */
  since?: string
}) {
  return (
    <ul className="k-live-ticker" aria-label={label}>
      {items.map((it) => (
        <li key={it.label}>
          <span className="k-live-ticker-label">{it.label}</span>
          <span className="k-live-ticker-val">{it.value}</span>
          {it.delta !== undefined ? (
            <DeltaBadge
              value={it.delta}
              suffix={it.deltaSuffix ?? " pts"}
              decimals={it.deltaDecimals ?? 1}
              better={it.better ?? "higher"}
              context={since}
            />
          ) : null}
        </li>
      ))}
    </ul>
  )
}
