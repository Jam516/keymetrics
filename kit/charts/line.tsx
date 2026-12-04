import { area, line } from "d3-shape"
import type { CSSProperties } from "react"

import { pct, spread } from "@/kit/charts/layout"
import {
  Annotation,
  ChartTable,
  Layer,
  Plot,
  XTicks,
  YGrid,
  type AnnotationSpec,
} from "@/kit/charts/primitives"
import { valueScale } from "@/kit/charts/scales"

export type LineSeries = {
  name: string
  /** Shorter end label. Defaults to name. */
  label?: string
  /** One value per x position; null leaves a gap. */
  values: (number | null)[]
  /** Draw dashed (e.g. a national reference line among local comparisons). */
  dashed?: boolean
}

/**
 * An uncertainty band around one series (e.g. an 80% interval), drawn in
 * the accent's soft tint behind every line. `lo` and `hi` align with the
 * series' values; null leaves a gap.
 */
export type LineBand = {
  /** The series the band belongs to (usually the highlight). */
  series: string
  lo: (number | null)[]
  hi: (number | null)[]
  /** Column name in the data table, e.g. "80% range". */
  label?: string
}

export type IndexTick = {
  /** Index into the x positions. */
  index: number
  label: string
  short?: string
  /** Hidden under 480px. */
  minor?: boolean
}

/**
 * Line chart: the highlight series in accent, the rest in context grey
 * (dashed where a series sets `dashed`), with an optional uncertainty band
 * around one series (`band`: an index with its 80% interval, Day 2).
 * Direct end labels in a right gutter (collision-avoided, no legend), an
 * optional annotation on one point, a 3–5 line recessive y grid, and a zero
 * baseline whenever zero is inside the domain.
 */
export function LineChart({
  series,
  highlight,
  x,
  xTicks,
  format,
  tickFormat,
  annotation,
  height = 260,
  endWidth = 108,
  domain,
  includeZero = true,
  caption,
  band,
}: {
  series: LineSeries[]
  /** Name of the series drawn in accent. */
  highlight?: string
  /** x position labels (e.g. months), one per value; used in the data table. */
  x: string[]
  xTicks: IndexTick[]
  format: (v: number) => string
  /** Grid label format. Defaults to format. */
  tickFormat?: (v: number) => string
  annotation?: AnnotationSpec & { series: string; index: number }
  height?: number
  /** Width of the end-label gutter, px. */
  endWidth?: number
  domain?: [number, number]
  includeZero?: boolean
  /** Screen-reader table caption. */
  caption?: string
  band?: LineBand
}) {
  const n = x.length
  const xAt = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100)
  const ys = valueScale([...series.flatMap((s) => s.values), ...(band ? [...band.lo, ...band.hi] : [])], {
    domain,
    includeZero,
    format: tickFormat ?? format,
  })
  const path = line<number | null>()
    .defined((v) => v != null)
    .x((_, i) => xAt(i))
    .y((v) => ys.at(v as number))

  const bandPath = band
    ? area<number>()
        .defined((i) => band.lo[i] != null && band.hi[i] != null)
        .x((i) => xAt(i))
        .y0((i) => ys.at(band.lo[i] as number))
        .y1((i) => ys.at(band.hi[i] as number))(band.lo.map((_, i) => i))
    : null

  const ordered = [
    ...series.filter((s) => s.name !== highlight),
    ...series.filter((s) => s.name === highlight),
  ]

  const lastIndex = (s: LineSeries) => {
    for (let i = s.values.length - 1; i >= 0; i--) if (s.values[i] != null) return i
    return -1
  }
  const endItems = series
    .map((s) => ({ s, i: lastIndex(s) }))
    .filter((e) => e.i >= 0)
    .map((e) => ({
      ...e,
      pos: (ys.at(e.s.values[e.i] as number) / 100) * height,
    }))
  const ends = spread(endItems, 17, 7, height - 7)
  // under 480px each end label stacks name over value in a narrow gutter, so
  // the plot keeps most of the column; those two-line labels need more room
  const endsSm = new Map(
    spread(endItems, 30, 14, height - 14).map((e) => [e.s.name, e.pos])
  )

  const ann =
    annotation && series.find((s) => s.name === annotation.series)
      ? (() => {
          const s = series.find((s) => s.name === annotation.series)!
          const v = s.values[annotation.index]
          return v == null ? null : { x: xAt(annotation.index), y: ys.at(v) }
        })()
      : null

  return (
    <div
      className="k-ch k-ch-line"
      style={{ "--ends": `${endWidth}px` } as CSSProperties}
    >
      <div className="k-ch-grid2">
        <Plot height={height}>
          <YGrid ticks={ys.ticks} y={ys.at} baseline={ys.zero} />
          <Layer>
            {bandPath ? (
              <path className="k-ch-band" data-hi={band!.series === highlight ? "" : undefined} d={bandPath} />
            ) : null}
            {ordered.map((s) => (
              <path
                key={s.name}
                className="k-ch-path"
                data-hi={s.name === highlight ? "" : undefined}
                data-dash={s.dashed ? "" : undefined}
                d={path(s.values) ?? ""}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </Layer>
          {ends.map((e) => (
            <span
              key={e.s.name}
              className="k-ch-dot k-ch-dot-end"
              data-hi={e.s.name === highlight ? "" : undefined}
              style={{ left: pct(xAt(e.i)), top: pct(ys.at(e.s.values[e.i] as number)) }}
              aria-hidden="true"
            />
          ))}
          {ann && annotation ? (
            <Annotation x={ann.x} y={ann.y} {...annotation} />
          ) : null}
        </Plot>
        <div className="k-ch-ends" style={{ height }} aria-hidden="true">
          {ends.map((e) => (
            <span
              key={e.s.name}
              className="k-ch-end"
              data-hi={e.s.name === highlight ? "" : undefined}
              style={
                // percentages of the plot height, so a page may resize the
                // plot in CSS (e.g. the scrolly stage) and labels follow
                {
                  top: `${(e.pos / height) * 100}%`,
                  "--top-sm": `${((endsSm.get(e.s.name) ?? e.pos) / height) * 100}%`,
                } as CSSProperties
              }
            >
              <span>{e.s.label ?? e.s.name}</span>{" "}
              <b className="k-num">{format(e.s.values[e.i] as number)}</b>
            </span>
          ))}
        </div>
        <XTicks ticks={xTicks.map((t) => ({ ...t, at: xAt(t.index) }))} />
      </div>
      <ChartTable
        caption={caption ?? "Data for the line chart"}
        head={[
          "",
          ...series.map((s) => s.name),
          ...(band ? [`${band.series}, ${band.label ?? "range"}`] : []),
        ]}
        rows={x.map((lab, i) => [
          lab,
          ...series.map((s) => (s.values[i] == null ? "–" : format(s.values[i] as number))),
          ...(band
            ? [
                band.lo[i] == null || band.hi[i] == null
                  ? "–"
                  : `${format(band.lo[i] as number)} to ${format(band.hi[i] as number)}`,
              ]
            : []),
        ])}
      />
    </div>
  )
}
