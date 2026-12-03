import { scaleBand } from "d3-scale"
import type { CSSProperties } from "react"

import { pct } from "@/kit/charts/layout"
import {
  Annotation,
  ChartTable,
  Layer,
  Plot,
  XTicks,
  YGrid,
  gutterWidth,
  type AnnotationSpec,
} from "@/kit/charts/primitives"
import { valueScale } from "@/kit/charts/scales"

export type ColumnDatum = {
  label: string
  /** Shorter category label shown under 480px. */
  short?: string
  value: number
}

/**
 * Vertical columns from a zero baseline; negative values hang below it.
 * Highlighted columns in accent, the rest grey. Value labels sit at the bar
 * end (above positives, below negatives); an annotated column's note
 * replaces its value label, so include the value in the note. With more than
 * 8 columns, only highlighted values are labelled under 480px; the grid
 * carries the rest.
 */
type ColumnAnnotation = AnnotationSpec & { label: string; note: AnnotationSpec["label"] }

export function ColumnChart({
  data,
  highlight = [],
  format,
  tickFormat,
  annotation,
  height = 240,
  domain,
  caption,
}: {
  data: ColumnDatum[]
  highlight?: string[]
  format: (v: number) => string
  /** Grid label format. Defaults to format. */
  tickFormat?: (v: number) => string
  /** Callout on a column, by label. Usually one; an array when the title names several columns too small to read at 375px. */
  annotation?: ColumnAnnotation | ColumnAnnotation[]
  height?: number
  domain?: [number, number]
  caption?: string
}) {
  const hi = new Set(highlight)
  const ys = valueScale(data.map((d) => d.value), { domain, format: tickFormat ?? format })
  const x = scaleBand()
    .domain(data.map((d) => d.label))
    .range([0, 100])
    .paddingInner(0.28)
    .paddingOuter(0.14)
  const bw = x.bandwidth()
  const zero = ys.at(0)
  const dense = data.length > 8
  const anns = (annotation ? [annotation].flat() : [])
    .map((a) => ({ a, d: data.find((d) => d.label === a.label) }))
    .filter((x): x is { a: ColumnAnnotation; d: ColumnDatum } => !!x.d)
  const annotated = new Set(anns.map((x) => x.d))

  return (
    <div
      className="k-ch k-ch-col"
      data-dense={dense ? "" : undefined}
      data-gut=""
      style={{ "--k-ch-gut": `${gutterWidth(ys.ticks)}px` } as CSSProperties}
    >
      <Plot height={height} className="k-ch-pad-top">
        <YGrid ticks={ys.ticks} y={ys.at} baseline={0} gutter />
        <Layer>
          {data.map((d) => {
            const y = ys.at(d.value)
            return (
              <rect
                key={d.label}
                className="k-ch-bar"
                data-hi={hi.has(d.label) ? "" : undefined}
                x={x(d.label)}
                width={bw}
                y={Math.min(y, zero)}
                height={Math.max(Math.abs(zero - y), 0.4)}
              />
            )
          })}
          <line
            className="k-ch-base"
            x1={0}
            x2={100}
            y1={zero}
            y2={zero}
            vectorEffect="non-scaling-stroke"
          />
        </Layer>
        {/* the annotated column's note carries its value */}
        {data.filter((d) => !annotated.has(d)).map((d) => (
          <span
            key={d.label}
            className="k-ch-val"
            data-hi={hi.has(d.label) ? "" : undefined}
            data-neg={d.value < 0 ? "" : undefined}
            style={{ left: pct((x(d.label) ?? 0) + bw / 2), top: pct(ys.at(d.value)) }}
          >
            {format(d.value)}
          </span>
        ))}
        {anns.map(({ a, d }) => (
          <Annotation
            key={d.label}
            x={(x(d.label) ?? 0) + bw / 2}
            y={ys.at(d.value)}
            dx={a.dx}
            dy={a.dy}
            label={a.note}
            marker={false}
          />
        ))}
      </Plot>
      <XTicks
        ticks={data.map((d) => ({
          at: (x(d.label) ?? 0) + bw / 2,
          label: d.label,
          short: d.short,
        }))}
      />
      <ChartTable
        caption={caption ?? "Data for the column chart"}
        head={["", "Value"]}
        rows={data.map((d) => [d.label, format(d.value)])}
      />
    </div>
  )
}
