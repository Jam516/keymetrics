import type { CSSProperties, ReactNode } from "react"

export type BarDatum = {
  /** Full name: used for lookup matching and screen readers. */
  name: string
  /** Optional shorter display label. */
  label?: string
  value: number
}

const pct = (v: number, max: number) => `${((v / max) * 100).toFixed(3)}%`

/**
 * Ranked horizontal bars, rendered on the server as HTML (no JS).
 * Grammar: one highlight colour against grey, direct value labels at the bar
 * end, an optional reference line, and an optional bracket that annotates the
 * gap that matters.
 */
export function RankedBars({
  id,
  data,
  highlight = [],
  format,
  reference,
  bracket,
  max,
}: {
  /** Lets a Lookup on the page mark the reader's row. */
  id: string
  data: BarDatum[]
  highlight?: string[]
  format: (v: number) => string
  reference?: { value: number; label: string }
  bracket?: { from: number; to: number; label: ReactNode }
  /** Scale maximum. Defaults to 1.36 × the largest value, leaving room for labels. */
  max?: number
}) {
  const rows = [...data].sort(
    (a, b) => b.value - a.value || a.name.localeCompare(b.name)
  )
  const scale = max ?? Math.max(...rows.map((r) => r.value)) * 1.36
  const hi = new Set(highlight)

  return (
    <div className="k-bars" data-chart={id}>
      <div className="k-bars-overlay" aria-hidden="true">
        {reference ? (
          <span
            className="k-ref"
            style={{ left: pct(reference.value, scale) }}
          >
            <span className="k-ref-top">{reference.label}</span>
          </span>
        ) : null}
        {bracket ? (
          <span
            className="k-bracket"
            style={
              {
                left: pct(bracket.from, scale),
                width: `calc(${pct(bracket.to, scale)} - ${pct(bracket.from, scale)})`,
              } as CSSProperties
            }
          >
            <span className="k-bracket-label">{bracket.label}</span>
          </span>
        ) : null}
        {bracket ? (
          <span
            className="k-bracket-guide"
            style={{ left: `calc(${pct(bracket.from, scale)} - 0.75px)` }}
          />
        ) : null}
      </div>
      <ol className="k-bars-rows">
        {rows.map((r) => (
          <li
            key={r.name}
            className="k-bar-row"
            data-name={r.name}
            data-hi={hi.has(r.name) ? "" : undefined}
          >
            <span className="k-bar-name">{r.label ?? r.name}</span>
            <span className="k-bar-track">
              <span className="k-bar" style={{ width: pct(r.value, scale) }} />
              <span className="k-bar-val" style={{ left: pct(r.value, scale) }}>
                {format(r.value)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
