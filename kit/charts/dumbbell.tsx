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
 * Dot (dumbbell) chart: a hollow ring for "before", a smaller filled dot for
 * "after", one row each, sorted. Every row that changed is an arrow: the
 * link runs from the ring through the filled dot to an arrowhead past it, so
 * the direction reads the same on every row.
 * Small changes stay legible (tether's judge: on rows that barely moved, ring,
 * dot and arrowhead merged into one glyph). The ring is larger than the dot,
 * so where the two overlap they read as a dot inside a ring, not one blob;
 * and the arrow has a minimum length: its head sits at least 6px clear of
 * the ring even when the values are equal to the pixel, so the direction
 * always shows as a visible shaft and head. The after value rides the
 * arrowhead's tip. Values sit outside each pair (before on the outer side of
 * its ring, after beyond the arrowhead), so they can't collide.
 * The two periods are labelled directly over the first row, or over
 * `keyRow` (e.g. the highlighted row): no legend. `reference` draws a
 * vertical rule at one value through every row (e.g. the highlight's latest
 * value, so "passed" reads at a glance).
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
  nameWidth,
  keyRow,
  reference,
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
   * Px kept clear on both sides of the track for the outer value labels, under
   * 480px only, when the values span a wide range and the labels would run
   * past the chart's edges at 375 px. Default 0.
   */
  labelRoom?: number
  /** Width of the name column above 480px (CSS length). Default 190px; short names leave the track room. */
  nameWidth?: string
  /** Name of the row the period labels sit over. Default: the first row. */
  keyRow?: string
  /** A vertical rule at this value through every row. Say what it marks in the subtitle. */
  reference?: number
}) {
  const rows = sort === "none" ? data : [...data].sort(sorters[sort])
  const hi = new Set(highlight)
  const lo = Math.min(...rows.flatMap((r) => [r.before, r.after]))
  const hi2 = Math.max(...rows.flatMap((r) => [r.before, r.after]))
  // room for a value label on either side of the extremes
  const x = scaleLinear().domain(pad([lo, hi2], 0.2)).range([0, 100])
  const first = rows.find((r) => r.name === keyRow) ?? rows[0]
  // the period labels sit in the key above the first row, or in a line of
  // their own just above keyRow
  const keyInline = first !== rows[0]
  const keyLabels = (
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
  )
  const refLine =
    reference == null ? null : (
      <span className="k-ch-db-ref" style={{ left: pct(x(reference)) }} />
    )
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
        changeWidth || labelRoom || nameWidth
          ? ({
              ...(changeWidth ? { "--chg": changeWidth } : {}),
              ...(labelRoom ? { "--db-room": `${labelRoom}px` } : {}),
              ...(nameWidth ? { "--name": nameWidth } : {}),
            } as CSSProperties)
          : undefined
      }
    >
      <div className="k-ch-db-key" aria-hidden="true">
        <span className="k-ch-db-name" />
        {keyInline ? <span className="k-ch-db-track" /> : keyLabels}
        {change ? <span className="k-ch-db-c">{changeHead}</span> : null}
      </div>
      <ol className="k-ch-db-rows" aria-hidden="true">
        {rows.map((r, i) => {
          const up = r.after >= r.before
          const moved = r.after !== r.before
          const b = pct(x(r.before))
          const a = pct(x(r.after))
          // The arrowhead's base: 5px past the filled dot (radius 4), but never
          // closer than 12.5px to the ring's centre (radius 6.5, then a 6px
          // shaft), so a small change still shows a shaft and a head.
          const base = up
            ? `max(calc(${a} + 5px), calc(${b} + 12.5px))`
            : `min(calc(${a} - 5px), calc(${b} - 12.5px))`
          // the shaft runs from the ring's edge, under the dot, to the base
          const link = up
            ? { left: `calc(${b} + 6.5px)`, width: `calc(${base} - ${b} - 6.5px)` }
            : { left: base, width: `calc(${b} - 6.5px - ${base})` }
          // the after value sits 3px past the arrowhead's tip (6px long)
          const tip = up ? `calc(${base} + 9px)` : `calc(${base} - 9px)`
          return [
            keyInline && r === first ? (
              <li key="k-ch-db-key" className="k-ch-db-row k-ch-db-keyrow">
                <span className="k-ch-db-name" />
                {keyLabels}
              </li>
            ) : null,
            <li
              key={r.name}
              className="k-ch-db-row"
              data-hi={hi.has(r.name) ? "" : undefined}
              data-more={folds && i >= mobileTop ? "" : undefined}
            >
              <span className="k-ch-db-name">{r.label ?? r.name}</span>
              <span className="k-ch-db-track">
                {refLine}
                {moved ? <span className="k-ch-db-link" style={link} /> : null}
                {moved ? (
                  <span className="k-ch-db-head" data-side={up ? "end" : "start"} style={{ left: base }} />
                ) : null}
                <span className="k-ch-db-dot" data-t="before" style={{ left: b }} />
                <span className="k-ch-db-dot" data-t="after" style={{ left: a }} />
                <span
                  className="k-ch-db-v"
                  data-t="before"
                  data-side={up ? "start" : "end"}
                  style={{ left: b }}
                >
                  {format(r.before)}
                </span>
                <span
                  className="k-ch-db-v"
                  data-t="after"
                  data-side={up ? "end" : "start"}
                  data-moved={moved ? "" : undefined}
                  style={{ left: moved ? tip : a }}
                >
                  {format(r.after)}
                </span>
              </span>
              {change ? <span className="k-ch-db-c">{change(r)}</span> : null}
            </li>,
          ]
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
