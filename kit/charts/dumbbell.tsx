import { scaleLinear } from "d3-scale"

import { pad, pct } from "@/kit/charts/layout"
import { ChartTable } from "@/kit/charts/primitives"

import "./charts.css"

export type DumbbellDatum = {
  name: string
  /** Shorter display label. */
  label?: string
  before: number
  after: number
}

const sorters = {
  after: (a: DumbbellDatum, b: DumbbellDatum) => b.after - a.after,
  change: (a: DumbbellDatum, b: DumbbellDatum) => b.after - b.before - (a.after - a.before),
  growth: (a: DumbbellDatum, b: DumbbellDatum) => b.after / b.before - a.after / a.before,
} as const

/**
 * Dot (dumbbell) chart: a hollow dot for "before", a filled dot for "after",
 * one row each, sorted. Values sit outside each pair (before on the outer
 * side of its dot, after on the outer side of its dot), so they can't collide.
 * The two periods are labelled directly over the first row: no legend.
 * Under 480px the name moves above the track so values have room.
 */
export function DumbbellChart({
  data,
  highlight = [],
  format,
  beforeLabel,
  afterLabel,
  sort = "after",
  caption,
}: {
  data: DumbbellDatum[]
  highlight?: string[]
  format: (v: number) => string
  beforeLabel: string
  afterLabel: string
  sort?: keyof typeof sorters | "none"
  caption?: string
}) {
  const rows = sort === "none" ? data : [...data].sort(sorters[sort])
  const hi = new Set(highlight)
  const lo = Math.min(...rows.flatMap((r) => [r.before, r.after]))
  const hi2 = Math.max(...rows.flatMap((r) => [r.before, r.after]))
  // room for a value label on either side of the extremes
  const x = scaleLinear().domain(pad([lo, hi2], 0.2)).range([0, 100])
  const first = rows[0]

  return (
    <div className="k-ch k-ch-db">
      <div className="k-ch-db-key" aria-hidden="true">
        <span className="k-ch-db-name" />
        <span className="k-ch-db-track">
          <span
            data-side={first.after >= first.before ? "start" : "end"}
            style={{ left: pct(x(first.before)) }}
          >
            {beforeLabel}
          </span>
          <span
            data-side={first.after >= first.before ? "end" : "start"}
            data-hi=""
            style={{ left: pct(x(first.after)) }}
          >
            {afterLabel}
          </span>
        </span>
      </div>
      <ol className="k-ch-db-rows" aria-hidden="true">
        {rows.map((r) => {
          const up = r.after >= r.before
          const a = x(Math.min(r.before, r.after))
          const b = x(Math.max(r.before, r.after))
          return (
            <li key={r.name} className="k-ch-db-row" data-hi={hi.has(r.name) ? "" : undefined}>
              <span className="k-ch-db-name">{r.label ?? r.name}</span>
              <span className="k-ch-db-track">
                <span className="k-ch-db-link" style={{ left: pct(a), width: pct(b - a) }} />
                <span className="k-ch-db-dot" data-t="before" style={{ left: pct(x(r.before)) }} />
                <span className="k-ch-db-dot" data-t="after" style={{ left: pct(x(r.after)) }} />
                <span
                  className="k-ch-db-v"
                  data-t="before"
                  data-side={up ? "start" : "end"}
                  style={{ left: pct(x(r.before)) }}
                >
                  {format(r.before)}
                </span>
                <span
                  className="k-ch-db-v"
                  data-t="after"
                  data-side={up ? "end" : "start"}
                  style={{ left: pct(x(r.after)) }}
                >
                  {format(r.after)}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      <ChartTable
        caption={caption ?? "Data for the dot chart"}
        head={["", beforeLabel, afterLabel]}
        rows={rows.map((r) => [r.name, format(r.before), format(r.after)])}
      />
    </div>
  )
}
