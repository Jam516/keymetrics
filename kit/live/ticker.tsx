import type { Better } from "@/kit/live/types"

import "./live.css"

export type TickerItem = {
  label: string
  /** Formatted value, e.g. "56.3%". */
  value: string
  /** Signed change; omit for no badge. */
  delta?: number
  /** Formatted absolute change with unit, e.g. "0.4 pts". */
  deltaText?: string
  /** Which direction is good. null: colour stays neutral (arrow + text only). */
  better?: Better
}

/**
 * ▲/▼ with the change as text. Colour is a second cue, never the only one:
 * --k-up for a good move, --k-down for a bad one, ink when neither applies.
 */
export function DeltaBadge({
  delta,
  text,
  better = "higher",
  since,
}: {
  delta: number
  text: string
  better?: Better
  /** Screen-reader context, e.g. "since 30 minutes earlier". */
  since?: string
}) {
  const dir = delta > 0 ? "up" : delta < 0 ? "down" : "flat"
  const tone =
    dir === "flat" || better === null
      ? "neutral"
      : (dir === "up") === (better === "higher")
        ? "good"
        : "bad"
  return (
    <span className="k-live-delta" data-tone={tone}>
      <span aria-hidden="true">{dir === "up" ? "▲" : dir === "down" ? "▼" : "–"}</span>
      <span className="k-sr">{dir === "flat" ? "no change" : dir}</span>
      {dir === "flat" ? "0" : text}
      {since ? <span className="k-sr"> {since}</span> : null}
    </span>
  )
}

/** A compact row of live figures. Server-safe (no hooks); wraps on mobile. */
export function Ticker({
  items,
  label,
  since,
}: {
  items: TickerItem[]
  /** Accessible name for the list, e.g. "Generation mix now". */
  label: string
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
              delta={it.delta}
              text={it.deltaText ?? String(Math.abs(it.delta))}
              better={it.better}
              since={since}
            />
          ) : null}
        </li>
      ))}
    </ul>
  )
}
