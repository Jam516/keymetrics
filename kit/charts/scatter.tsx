import { pct, spread } from "@/kit/charts/layout"
import {
  ChartTable,
  Layer,
  Plot,
  XTicks,
  YGrid,
} from "@/kit/charts/primitives"
import { valueScale } from "@/kit/charts/scales"

export type ScatterDatum = {
  name: string
  /** Shorter display label for highlighted points. */
  label?: string
  x: number
  y: number
}

/**
 * y = slope · x + intercept, drawn across the plot. Its label sits at the
 * segment's midpoint, on the side of the line given by `side` (default
 * "below"): pick the side with no points so it never covers one.
 */
export type ReferenceLine = {
  slope: number
  intercept?: number
  label: string
  side?: "above" | "below"
}

/**
 * Highlight labels keep clear of the reference line using this box: half its
 * height in px (two 12.5px lines plus padding) and a conservative width in %
 * of the plot (about 100px at 375px).
 */
const LABEL_HALF = 17
const LABEL_W = 30

/** y (0..100) of a segment at x (0..100), clamped to the segment's ends. */
function lineAt([x0, y0, x1, y1]: [number, number, number, number], x: number) {
  if (x1 === x0) return y0
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)))
  return y0 + t * (y1 - y0)
}

/**
 * Scatter: 9px markers, context points in grey, highlighted points in accent
 * with direct labels (collision-avoided vertically, placed on the side with
 * fewer neighbouring points, then kept off the reference line, on a solid
 * paper halo). An optional reference line (y = x, a threshold
 * or a trend).
 */
export function ScatterChart({
  data,
  highlight = [],
  xFormat,
  yFormat,
  xLabel,
  yLabel,
  reference,
  labelValue,
  height = 320,
  xDomain,
  yDomain,
  caption,
}: {
  data: ScatterDatum[]
  highlight?: string[]
  xFormat: (v: number) => string
  yFormat: (v: number) => string
  /** Axis titles: what each axis measures, with units. */
  xLabel: string
  yLabel: string
  reference?: ReferenceLine
  /** Extra text after a highlighted point's label, e.g. a derived ratio. */
  labelValue?: (d: ScatterDatum) => string
  height?: number
  xDomain?: [number, number]
  yDomain?: [number, number]
  caption?: string
}) {
  const hi = new Set(highlight)
  const xs = valueScale(data.map((d) => d.x), {
    domain: xDomain,
    includeZero: false,
    invert: false,
    format: xFormat,
  })
  const ys = valueScale(data.map((d) => d.y), {
    domain: yDomain,
    includeZero: false,
    format: yFormat,
  })

  // reference segment clipped to the plot rectangle
  let seg: [number, number, number, number] | null = null
  let segLabel: { x: number; y: number } | null = null
  if (reference) {
    const { slope: m, intercept: c = 0 } = reference
    const [x0, x1] = xs.domain
    const [y0, y1] = ys.domain
    const pts: [number, number][] = []
    for (const xv of [x0, x1]) {
      const yv = m * xv + c
      if (yv >= y0 && yv <= y1) pts.push([xv, yv])
    }
    if (m !== 0)
      for (const yv of [y0, y1]) {
        const xv = (yv - c) / m
        if (xv > x0 && xv < x1) pts.push([xv, yv])
      }
    if (pts.length >= 2) {
      pts.sort((a, b) => a[0] - b[0])
      const [[ax, ay], [bx, by]] = [pts[0], pts[pts.length - 1]]
      seg = [xs.at(ax), ys.at(ay), xs.at(bx), ys.at(by)]
      segLabel = { x: (xs.at(ax) + xs.at(bx)) / 2, y: (ys.at(ay) + ys.at(by)) / 2 }
    }
  }

  const labels = spread(
    data
      .filter((d) => hi.has(d.name))
      .map((d) => ({ d, pos: (ys.at(d.y) / 100) * height })),
    32,
    10,
    height - 10
  )

  return (
    <div className="k-ch k-ch-sc">
      <p className="k-ch-axis-title" aria-hidden="true">
        {yLabel}
      </p>
      <Plot height={height}>
        <YGrid ticks={ys.ticks} y={ys.at} />
        <Layer>
          {xs.ticks.map((t) => (
            <line
              key={t.value}
              className="k-ch-grid"
              x1={xs.at(t.value)}
              x2={xs.at(t.value)}
              y1={0}
              y2={100}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {seg ? (
            <line
              className="k-ch-ref"
              x1={seg[0]}
              y1={seg[1]}
              x2={seg[2]}
              y2={seg[3]}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </Layer>
        {segLabel && reference ? (
          <span
            className="k-ch-ref-label"
            data-side={reference.side ?? "below"}
            style={{ left: pct(segLabel.x), top: pct(segLabel.y) }}
          >
            {reference.label}
          </span>
        ) : null}
        {[...data]
          .sort((a, b) => Number(hi.has(a.name)) - Number(hi.has(b.name)))
          .map((d) => (
            <span
              key={d.name}
              className="k-ch-dot k-ch-dot-sc"
              data-hi={hi.has(d.name) ? "" : undefined}
              title={d.name}
              style={{ left: pct(xs.at(d.x)), top: pct(ys.at(d.y)) }}
              aria-hidden="true"
            />
          ))}
        {labels.map(({ d, pos }) => {
          // put the label on the side with fewer neighbouring points
          const px = xs.at(d.x)
          const py = ys.at(d.y)
          const near = (side: 1 | -1) =>
            data.filter((o) => {
              const dx = (xs.at(o.x) - px) * side
              return o !== d && dx > 0 && dx < 40 && Math.abs(ys.at(o.y) - py) < 9
            }).length
          const nl = near(-1)
          const nr = near(1)
          let left = px > 75 || (nl < nr && px > 25) || (nl === nr && px > 55)
          // keep the label clear of the reference line: keep the preferred
          // place if it is clear; else the other side, then tucked against
          // the point on the side away from the line; last, nudge it off
          let top = pos
          if (seg) {
            const s = seg
            const span = (l: boolean): [number, number] => {
              const ya = (lineAt(s, l ? px - LABEL_W : px) / 100) * height
              const yb = (lineAt(s, l ? px : px + LABEL_W) / 100) * height
              return [Math.min(ya, yb), Math.max(ya, yb)]
            }
            const cross = (l: boolean, t: number) => {
              const [a, b] = span(l)
              return a - LABEL_HALF < t && b + LABEL_HALF > t
            }
            // candidates: centred on the point (preferred side, then the
            // other), then tucked against the point on the side away from
            // the line; a side is allowed only if the label fits the plot
            const above = py < lineAt(s, px)
            const tucked = (py / 100) * height + (above ? -1 : 1) * (LABEL_HALF + 4)
            const fits = (l: boolean) => (l ? px - LABEL_W >= 0 : px + LABEL_W <= 100)
            if (cross(left, top)) {
              const pick = (
                [
                  [!left, top],
                  [left, tucked],
                  [!left, tucked],
                ] as [boolean, number][]
              ).find(([l, t]) => fits(l) && !cross(l, t))
              if (pick) [left, top] = pick
            }
            if (cross(left, top)) {
              const [a, b] = span(left)
              top = above ? a - LABEL_HALF - 2 : b + LABEL_HALF + 2
            }
          }
          return (
            <span
              key={d.name}
              className="k-ch-pt-label"
              data-side={left ? "left" : "right"}
              style={{ left: pct(xs.at(d.x)), top }}
            >
              {d.label ?? d.name}
              {labelValue ? <b className="k-num">{labelValue(d)}</b> : null}
            </span>
          )
        })}
      </Plot>
      <XTicks ticks={xs.ticks.map((t) => ({ at: xs.at(t.value), label: t.label }))} />
      <p className="k-ch-axis-title" data-x="" aria-hidden="true">
        {xLabel}
      </p>
      <ChartTable
        caption={caption ?? "Data for the scatter chart"}
        head={["", xLabel, yLabel]}
        rows={data.map((d) => [d.name, xFormat(d.x), yFormat(d.y)])}
      />
    </div>
  )
}
