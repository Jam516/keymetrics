import { scaleBand } from "d3-scale"

import { pct } from "@/kit/charts/layout"
import { ChartTable, Layer, Plot, XTicks, YGrid } from "@/kit/charts/primitives"
import { valueScale } from "@/kit/charts/scales"

export type WaterfallStep = {
  label: string
  /** Shorter label under 480px. */
  short?: string
  /** Change in this step (positive = up). */
  value: number
}

/**
 * Waterfall: a starting level in ink-2, steps in grey that float from the
 * running total, and the end total in accent. Colour never carries
 * direction: every step is labelled with its signed change (+/−) in ink.
 * Pass `better` to colour steps --k-good / --k-bad instead. Start and total
 * levels sit under their axis labels, so there is no y grid, only the
 * baseline. Dotted
 * connectors carry the running total from bar to bar.
 */
export function Waterfall({
  start,
  steps,
  total,
  format,
  tickFormat,
  formatDelta,
  better,
  height = 260,
  domain,
  caption,
}: {
  /** Which direction is good. Omit to keep every step grey (the default). */
  better?: "up" | "down"
  start: { label: string; short?: string; value: number }
  steps: WaterfallStep[]
  total: { label: string; short?: string }
  format: (v: number) => string
  /** Scale tick format (no grid is drawn). Defaults to format. */
  tickFormat?: (v: number) => string
  /** Signed format for the steps, e.g. "+£73" / "−£20". */
  formatDelta: (v: number) => string
  height?: number
  domain?: [number, number]
  caption?: string
}) {
  type Bar = {
    key: string
    label: string
    short?: string
    from: number
    to: number
    kind: "start" | "up" | "down" | "total"
  }
  // running totals before each step
  const levels = steps.reduce<number[]>(
    (acc, s) => [...acc, acc[acc.length - 1] + s.value],
    [start.value]
  )
  const end = levels[levels.length - 1]
  const bars: Bar[] = [
    { key: "start", label: start.label, short: start.short, from: 0, to: start.value, kind: "start" },
    ...steps.map(
      (s, i): Bar => ({
        key: `s${i}`,
        label: s.label,
        short: s.short,
        from: levels[i],
        to: levels[i + 1],
        kind: s.value >= 0 ? "up" : "down",
      })
    ),
    { key: "total", label: total.label, short: total.short, from: 0, to: end, kind: "total" },
  ]

  const ys = valueScale(
    bars.flatMap((b) => [b.from, b.to]),
    { domain, format: tickFormat ?? format }
  )
  const x = scaleBand()
    .domain(bars.map((b) => b.key))
    .range([0, 100])
    .paddingInner(0.3)
    .paddingOuter(0.1)
  const bw = x.bandwidth()

  return (
    <div className="k-ch k-ch-wf">
      <Plot height={height} className="k-ch-pad-top">
        {/* No gridlines: every bar carries its value (steps) or sits over
            its level (start, total), so only the baseline is drawn. */}
        <YGrid ticks={[]} y={ys.at} baseline={ys.zero} labels={false} />
        <Layer>
          {bars.map((b, i) => {
            const top = ys.at(Math.max(b.from, b.to))
            const bot = ys.at(Math.min(b.from, b.to))
            const next = bars[i + 1]
            return (
              <g key={b.key}>
                <rect
                  className="k-ch-wf-bar"
                  data-kind={b.kind}
                  data-tone={
                    better && (b.kind === "up" || b.kind === "down")
                      ? b.kind === better
                        ? "good"
                        : "bad"
                      : undefined
                  }
                  x={x(b.key)}
                  width={bw}
                  y={top}
                  height={Math.max(bot - top, 0.5)}
                />
                {next ? (
                  <line
                    className="k-ch-wf-link"
                    x1={(x(b.key) ?? 0) + bw}
                    x2={x(next.key)}
                    y1={ys.at(b.to)}
                    y2={ys.at(b.to)}
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null}
              </g>
            )
          })}
        </Layer>
        {bars
          .filter((b) => b.kind === "up" || b.kind === "down")
          .map((b) => (
            <span
              key={b.key}
              className="k-ch-val"
              data-neg={b.kind === "down" ? "" : undefined}
              style={{
                left: pct((x(b.key) ?? 0) + bw / 2),
                top: pct(ys.at(b.to)), // above a rise, below a fall
              }}
            >
              {formatDelta(b.to - b.from)}
            </span>
          ))}
      </Plot>
      <XTicks
        ticks={bars.map((b) => ({
          at: (x(b.key) ?? 0) + bw / 2,
          label: b.label,
          short: b.short,
        }))}
      />
      {/* start and total levels sit under their axis labels, clear of the step labels */}
      <div className="k-ch-xl k-ch-wf-levels" aria-hidden="true">
        {bars
          .filter((b) => b.kind === "start" || b.kind === "total")
          .map((b) => (
            <span
              key={b.key}
              data-hi={b.kind === "total" ? "" : undefined}
              data-edge={b.kind === "total" ? "end" : "start"}
              style={{
                left: pct(b.kind === "total" ? (x(b.key) ?? 0) + bw : (x(b.key) ?? 0)),
              }}
            >
              {format(b.to)}
            </span>
          ))}
      </div>
      <ChartTable
        caption={caption ?? "Data for the waterfall"}
        head={["", "Change", "Level"]}
        rows={bars.map((b) => [
          b.label,
          b.kind === "start" || b.kind === "total" ? "–" : formatDelta(b.to - b.from),
          format(b.to),
        ])}
      />
    </div>
  )
}
