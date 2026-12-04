import { scaleLinear } from "d3-scale"
import type { CSSProperties } from "react"

import { pad, pct } from "@/kit/charts/layout"
import { ChartTable } from "@/kit/charts/primitives"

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
 * one row each, sorted. Every row that changed is an arrow: the link runs
 * from the ring through the filled dot to an arrowhead just past it, so the
 * direction reads the same on every row, even where the two dots overlap
 * (the ring is drawn on top, the arrowhead always sits clear of both).
 * Values sit outside each pair (before on the outer side of its ring, after
 * beyond the arrowhead), so they can't collide.
 * The two periods are labelled directly over the first row: no legend.
 * A value column on the right states the change the rows are sorted by
 * (the % rise for sort="growth", the difference for sort="change"), so the
 * order can be read, not just inferred.
 * Under 480px the name moves above the track so values have room, and a
 * long chart shows the first `mobileTop` rows plus a "Show all N" toggle: a
 * native <details> read by CSS :has(), so it works with JS off.
 */
export function DumbbellChart({
  data,
  highlight = [],
  format,
  beforeLabel,
  afterLabel,
  sort = "after",
  caption,
  changeLabel,
  formatChange,
  mobileTop = 10,
  noun = "rows",
  changeWidth,
  labelRoom,
}: {
  data: DumbbellDatum[]
  highlight?: string[]
  format: (v: number) => string
  beforeLabel: string
  afterLabel: string
  sort?: keyof typeof sorters | "none"
  caption?: string
  /** Header of the change column. Default "Rise" for sort="growth" and "Change" for sort="change"; none otherwise. */
  changeLabel?: string
  /** Change column format. Default: % change for "growth", format(after − before) signed for "change". */
  formatChange?: (d: DumbbellDatum) => string
  /** Rows shown on phones before "Show all". Default 10. */
  mobileTop?: number
  /** Plural noun for the toggle, e.g. "boroughs". */
  noun?: string
  /** Width of the change column (CSS length) when its entries are words, e.g. "6.5em". Default 3.5em. */
  changeWidth?: string
  /**
   * Px kept clear on both sides of the track for the outer value labels, when
   * the values span a wide range and the labels would run past the chart's
   * edges at 375 px. Default 0.
   */
  labelRoom?: number
}) {
  const rows = sort === "none" ? data : [...data].sort(sorters[sort])
  const hi = new Set(highlight)
  const lo = Math.min(...rows.flatMap((r) => [r.before, r.after]))
  const hi2 = Math.max(...rows.flatMap((r) => [r.before, r.after]))
  // room for a value label on either side of the extremes
  const x = scaleLinear().domain(pad([lo, hi2], 0.2)).range([0, 100])
  const first = rows[0]
  const minus = (t: string) => t.replace("-", "−")
  const change =
    formatChange ??
    (sort === "growth"
      ? (d: DumbbellDatum) => {
          const g = Math.round((d.after / d.before - 1) * 100)
          return minus(`${g > 0 ? "+" : ""}${g}%`)
        }
      : sort === "change"
        ? (d: DumbbellDatum) => {
            const v = d.after - d.before
            return minus(`${v > 0 ? "+" : ""}${format(v)}`)
          }
        : undefined)
  const changeHead = changeLabel ?? (sort === "growth" ? "Rise" : "Change")
  const folds = rows.length > mobileTop

  return (
    <div
      className="k-ch k-ch-db"
      data-change={change ? "" : undefined}
      data-folds={folds ? "" : undefined}
      style={
        changeWidth || labelRoom
          ? ({
              ...(changeWidth ? { "--chg": changeWidth } : {}),
              ...(labelRoom ? { "--db-room": `${labelRoom}px` } : {}),
            } as CSSProperties)
          : undefined
      }
    >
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
        {change ? <span className="k-ch-db-c">{changeHead}</span> : null}
      </div>
      <ol className="k-ch-db-rows" aria-hidden="true">
        {rows.map((r, i) => {
          const up = r.after >= r.before
          const moved = r.after !== r.before
          const b = x(r.before)
          const a = x(r.after)
          // the shaft starts at the ring's edge and runs under the filled dot
          // to the arrowhead's base, 5px past the after value
          const link = up
            ? { left: `calc(${pct(b)} + 4.5px)`, width: `max(0px, calc(${pct(a - b)} + 0.5px))` }
            : { left: `calc(${pct(a)} - 5px)`, width: `max(0px, calc(${pct(b - a)} + 0.5px))` }
          return (
            <li
              key={r.name}
              className="k-ch-db-row"
              data-hi={hi.has(r.name) ? "" : undefined}
              data-more={folds && i >= mobileTop ? "" : undefined}
            >
              <span className="k-ch-db-name">{r.label ?? r.name}</span>
              <span className="k-ch-db-track">
                {moved ? <span className="k-ch-db-link" style={link} /> : null}
                {moved ? (
                  <span className="k-ch-db-head" data-side={up ? "end" : "start"} style={{ left: pct(a) }} />
                ) : null}
                <span className="k-ch-db-dot" data-t="before" style={{ left: pct(b) }} />
                <span className="k-ch-db-dot" data-t="after" style={{ left: pct(a) }} />
                <span
                  className="k-ch-db-v"
                  data-t="before"
                  data-side={up ? "start" : "end"}
                  style={{ left: pct(b) }}
                >
                  {format(r.before)}
                </span>
                <span
                  className="k-ch-db-v"
                  data-t="after"
                  data-side={up ? "end" : "start"}
                  data-moved={moved ? "" : undefined}
                  style={{ left: pct(a) }}
                >
                  {format(r.after)}
                </span>
              </span>
              {change ? <span className="k-ch-db-c">{change(r)}</span> : null}
            </li>
          )
        })}
      </ol>
      {folds ? (
        <details className="k-ch-db-all">
          <summary>
            <span className="k-ch-db-all-more">
              Show all {rows.length} {noun}
            </span>
            <span className="k-ch-db-all-less">Show top {mobileTop} only</span>
          </summary>
        </details>
      ) : null}
      <ChartTable
        caption={caption ?? "Data for the dot chart"}
        head={change ? ["", beforeLabel, afterLabel, changeHead] : ["", beforeLabel, afterLabel]}
        rows={rows.map((r) =>
          change
            ? [r.name, format(r.before), format(r.after), change(r)]
            : [r.name, format(r.before), format(r.after)]
        )}
      />
    </div>
  )
}
