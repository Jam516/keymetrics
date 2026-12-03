import type { CSSProperties, ReactNode } from "react"

import { pct } from "@/kit/charts/layout"

import "./charts.css"

/**
 * Shared chart primitives (server components, no JS).
 *
 * <Plot> is a fixed-height, full-width box. Inside it, <Layer> is an SVG in a
 * 0..100 × 0..100 space stretched to fill the box, and HTML overlays (tick
 * labels, dots, annotations) are positioned in % so they keep their pixel size.
 */

export function Plot({
  height,
  children,
  className,
  style,
}: {
  height: number
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div
      className={`k-ch-plot${className ? ` ${className}` : ""}`}
      style={{ height, ...style }}
    >
      {children}
    </div>
  )
}

/** An SVG drawing layer in 0..100 space. Use vector-effect on strokes. */
export function Layer({ children }: { children: ReactNode }) {
  return (
    <svg
      className="k-ch-layer"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export type Tick = { value: number; label: string }

/**
 * Recessive horizontal grid (3–5 lines) with HTML labels sitting on the line
 * at the left edge, plus a darker baseline (usually zero) when it's in range.
 * `y` maps a value to 0..100 from the top.
 */
export function YGrid({
  ticks,
  y,
  baseline,
  labels = true,
}: {
  ticks: Tick[]
  y: (v: number) => number
  baseline?: number | null
  /** Turn off when every mark carries its own value label. */
  labels?: boolean
}) {
  const showBase = baseline != null && y(baseline) >= -0.01 && y(baseline) <= 100.01
  return (
    <>
      <Layer>
        {ticks.map((t) =>
          t.value === baseline ? null : (
            <line
              key={t.value}
              className="k-ch-grid"
              x1={0}
              x2={100}
              y1={y(t.value)}
              y2={y(t.value)}
              vectorEffect="non-scaling-stroke"
            />
          )
        )}
        {showBase ? (
          <line
            className="k-ch-base"
            x1={0}
            x2={100}
            y1={y(baseline)}
            y2={y(baseline)}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </Layer>
      {labels ? (
        <div className="k-ch-yl" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t.value} style={{ top: pct(y(t.value)) }}>
              {t.label}
            </span>
          ))}
        </div>
      ) : null}
    </>
  )
}

export type XTick = {
  /** Position, 0..100 from the left. */
  at: number
  label: string
  /** Shorter label shown under 480px. */
  short?: string
  /** Hidden under 480px. */
  minor?: boolean
}

/** Category or time labels under the plot. Edge labels align to the edge. */
export function XTicks({ ticks }: { ticks: XTick[] }) {
  return (
    <div className="k-ch-xl" aria-hidden="true">
      {ticks.map((t) => (
        <span
          key={`${t.at}-${t.label}`}
          style={{ left: pct(t.at) }}
          data-edge={t.at < 4 ? "start" : t.at > 96 ? "end" : undefined}
          data-minor={t.minor ? "" : undefined}
        >
          {t.short ? (
            <>
              <span className="k-ch-long">{t.label}</span>
              <span className="k-ch-short">{t.short}</span>
            </>
          ) : (
            t.label
          )}
        </span>
      ))}
    </div>
  )
}

export type AnnotationSpec = {
  label: ReactNode
  /** Note offset from the point, px. Negative dx puts the note on the left. */
  dx?: number
  dy?: number
}

/**
 * Callout with a leader line: a ring marker at (x%, y%), a leader to the note
 * at (dx, dy) px. The note's nearest corner sits at the leader's end.
 */
export function Annotation({
  x,
  y,
  label,
  dx = 24,
  dy = -28,
  marker = true,
}: AnnotationSpec & { x: number; y: number; marker?: boolean }) {
  const w = Math.max(Math.abs(dx), 1)
  const h = Math.max(Math.abs(dy), 1)
  return (
    <span className="k-ch-ann" style={{ left: pct(x), top: pct(y) }}>
      <svg
        className="k-ch-ann-lead"
        width={w}
        height={h}
        style={{ left: Math.min(0, dx), top: Math.min(0, dy) }}
        aria-hidden="true"
      >
        <line
          x1={dx < 0 ? w : 0}
          y1={dy < 0 ? h : 0}
          x2={dx < 0 ? 0 : w}
          y2={dy < 0 ? 0 : h}
        />
      </svg>
      {marker ? <span className="k-ch-ann-ring" aria-hidden="true" /> : null}
      <span
        className="k-ch-ann-note"
        data-x={dx < 0 ? "left" : "right"}
        data-y={dy < 0 ? "up" : "down"}
        style={{ left: dx, top: dy }}
      >
        {label}
      </span>
    </span>
  )
}

/** A screen-reader table of the data, so every chart has a text equivalent. */
export function ChartTable({
  caption,
  head,
  rows,
}: {
  caption: string
  head: string[]
  rows: (string | number)[][]
}) {
  return (
    <table className="k-sr">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
