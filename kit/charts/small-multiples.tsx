import { scaleBand } from "d3-scale"
import { line } from "d3-shape"
import type { CSSProperties } from "react"

import { pct } from "@/kit/charts/layout"
import {
  ChartTable,
  Layer,
  Plot,
  XTicks,
  YGrid,
  gutterWidth,
} from "@/kit/charts/primitives"
import { valueScale } from "@/kit/charts/scales"

export type Panel = {
  name: string
  label?: string
  values: (number | null)[]
}

/**
 * A grid of mini line or column panels on one shared scale. Each panel has a
 * title and its latest value; the highlight panel is drawn in accent. Panels
 * wrap: 2 across at 375px, up to 5 across on wide screens. Grid labels sit
 * in a left gutter on every panel, so the line never runs through them.
 */
export function SmallMultiples({
  panels,
  kind = "line",
  highlight,
  x,
  xTicks,
  format,
  tickFormat,
  height = 96,
  domain,
  includeZero = true,
  caption,
}: {
  panels: Panel[]
  kind?: "line" | "column"
  highlight?: string
  /** x position labels, one per value (data table). */
  x: string[]
  /** Tick labels under each panel: keep to two or three. */
  xTicks: { index: number; label: string }[]
  format: (v: number) => string
  /** Grid label format. Defaults to format. */
  tickFormat?: (v: number) => string
  height?: number
  domain?: [number, number]
  includeZero?: boolean
  caption?: string
}) {
  const n = x.length
  const ys = valueScale(panels.flatMap((p) => p.values), {
    domain,
    includeZero,
    count: 3,
    format: tickFormat ?? format,
  })
  const band = scaleBand<number>()
    .domain(x.map((_, i) => i))
    .range([0, 100])
    .padding(0.2)
  const xAt = (i: number) =>
    kind === "column" ? (band(i) ?? 0) + band.bandwidth() / 2 : n <= 1 ? 50 : (i / (n - 1)) * 100
  const path = line<number | null>()
    .defined((v) => v != null)
    .x((_, i) => xAt(i))
    .y((v) => ys.at(v as number))
  const zero = ys.zero

  return (
    <div
      className="k-ch k-ch-sm"
      data-gut=""
      style={{ "--k-ch-gut": `${gutterWidth(ys.ticks)}px` } as CSSProperties}
    >
      <ul className="k-ch-sm-grid">
        {panels.map((p) => {
          const isHi = p.name === highlight
          let last = p.values.length - 1
          while (last >= 0 && p.values[last] == null) last--
          return (
            <li key={p.name} className="k-ch-sm-panel" data-hi={isHi ? "" : undefined}>
              <p className="k-ch-sm-title">
                <span>{p.label ?? p.name}</span>
                {last >= 0 ? (
                  <b className="k-num">{format(p.values[last] as number)}</b>
                ) : null}
              </p>
              <Plot height={height}>
                <YGrid ticks={ys.ticks} y={ys.at} baseline={zero} gutter />
                <Layer>
                  {kind === "line" ? (
                    <path
                      className="k-ch-path"
                      data-hi={isHi ? "" : undefined}
                      data-sm=""
                      d={path(p.values) ?? ""}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : (
                    p.values.map((v, i) =>
                      v == null ? null : (
                        <rect
                          key={i}
                          className="k-ch-bar"
                          data-hi={isHi ? "" : undefined}
                          data-sm=""
                          x={band(i)}
                          width={band.bandwidth()}
                          y={Math.min(ys.at(v), ys.at(zero ?? 0))}
                          height={Math.abs(ys.at(v) - ys.at(zero ?? 0))}
                        />
                      )
                    )
                  )}
                </Layer>
                {last >= 0 && kind === "line" ? (
                  <span
                    className="k-ch-dot k-ch-dot-end"
                    data-hi={isHi ? "" : undefined}
                    data-sm=""
                    style={{ left: pct(xAt(last)), top: pct(ys.at(p.values[last] as number)) }}
                    aria-hidden="true"
                  />
                ) : null}
              </Plot>
              <XTicks ticks={xTicks.map((t) => ({ at: xAt(t.index), label: t.label }))} />
            </li>
          )
        })}
      </ul>
      <ChartTable
        caption={caption ?? "Data for the small multiples"}
        head={["", ...panels.map((p) => p.name)]}
        rows={x.map((lab, i) => [
          lab,
          ...panels.map((p) => (p.values[i] == null ? "–" : format(p.values[i] as number))),
        ])}
      />
    </div>
  )
}
