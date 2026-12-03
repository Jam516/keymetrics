import { clockTime, DEFAULT_TZ } from "@/kit/live/format"

import "./live.css"

/*
 * Recent history as one line. Self-contained (no d3): plain math, server-safe
 * (no hooks), so it renders in static HTML and re-renders when a live parent
 * receives a new snapshot. The SVG stretches to the box; every label, dot and
 * tick is HTML on top, so text stays at real pixel sizes at 375 px.
 * Marks the window's high and low and "now", so a title may cite any of them.
 */

type Point = { t: string; v: number; e?: boolean }

const W = 1000
const H = 300

function niceMax(v: number) {
  const step = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.5, 2, 3, 4, 5, 6, 8, 10]) if (m * step >= v) return m * step
  return 10 * step
}

export function HistoryLine({
  points,
  unit,
  format = (v) => String(Math.round(v)),
  timeZone = DEFAULT_TZ,
}: {
  points: Point[]
  /** Short unit for the top tick, e.g. "g". */
  unit: string
  format?: (v: number) => string
  timeZone?: string
}) {
  if (points.length < 2) return null
  const t0 = Date.parse(points[0].t)
  const t1 = Date.parse(points.at(-1)!.t)
  const max = niceMax(Math.max(...points.map((p) => p.v)) * 1.08)
  const x = (p: Point) => ((Date.parse(p.t) - t0) / (t1 - t0 || 1)) * W
  const y = (v: number) => H - (v / max) * H
  const pct = (p: Point) => `${(x(p) / W) * 100}%`
  const pctY = (v: number) => `${(y(v) / H) * 100}%`

  const path = (ps: Point[]) =>
    ps.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.v).toFixed(1)}`).join("")
  const firstEst = points.findIndex((p) => p.e)
  const actual = firstEst === -1 ? points : points.slice(0, firstEst)
  const estimate = firstEst === -1 ? [] : points.slice(Math.max(0, firstEst - 1))

  const last = points.at(-1)!
  let peak = points[0]
  for (const p of points) if (p.v >= peak.v) peak = p
  let low = points[0]
  for (const p of points) if (p.v <= low.v) low = p
  const peakIsLast = peak === last
  const lowIsLast = low === last
  // Keep the callouts apart: the high sits above its dot and the low below
  // its own. "Now" goes below its dot, unless the low's callout is near it
  // (or now is the high), then above.
  const lowNearNow = !lowIsLast && x(low) > W * 0.7
  const nowBelow = !peakIsLast && !lowNearNow
  const hhmm = (p: Point) => clockTime(p.t, timeZone).split(" ")[0]

  const ticks = [0, max / 2, max]
  const timeTicks = [0, 1, 2, 3, 4].map(
    (i) => points[Math.round((i / 4) * (points.length - 1))]
  )

  return (
    <div className="k-live-line">
      <div className="k-live-line-plot">
        {ticks.map((v) => (
          <span key={v} className="k-live-line-grid" style={{ top: pctY(v) }}>
            <span>
              {format(v)}
              {v === max ? ` ${unit}` : ""}
            </span>
          </span>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path
            className="k-live-line-area"
            d={`${path(points)}L${W},${H}L0,${H}Z`}
          />
          <path className="k-live-line-path" d={path(actual)} />
          {estimate.length > 1 ? (
            <path className="k-live-line-path" data-est="" d={path(estimate)} />
          ) : null}
        </svg>
        {!peakIsLast ? (
          <span
            className="k-live-line-dot"
            style={{ left: pct(peak), top: pctY(peak.v) }}
          >
            <span
              className="k-live-line-call"
              data-side={x(peak) > W * 0.5 ? "left" : "right"}
            >
              High <b>{format(peak.v)}</b> · {hhmm(peak)}
            </span>
          </span>
        ) : null}
        {!lowIsLast ? (
          <span
            className="k-live-line-dot"
            data-low=""
            style={{ left: pct(low), top: pctY(low.v) }}
          >
            <span
              className="k-live-line-call"
              data-side={x(low) > W * 0.5 ? "left" : "right"}
              data-below=""
            >
              Low <b>{format(low.v)}</b> · {hhmm(low)}
            </span>
          </span>
        ) : null}
        <span
          className="k-live-line-dot"
          data-now=""
          style={{ left: pct(last), top: pctY(last.v) }}
        >
          <span
            className="k-live-line-call"
            data-side="left"
            data-below={nowBelow ? "" : undefined}
          >
            {peakIsLast ? "Now, 24h high" : lowIsLast ? "Now, 24h low" : "Now"}{" "}
            <b>{format(last.v)}</b>
          </span>
        </span>
      </div>
      <div className="k-live-line-x" aria-hidden="true">
        {timeTicks.map((p, i) => (
          <span key={p.t} style={{ left: pct(p) }} data-edge={i === 0 ? "start" : i === 4 ? "end" : undefined}>
            {clockTime(p.t, timeZone).split(" ")[0]}
          </span>
        ))}
      </div>
    </div>
  )
}
