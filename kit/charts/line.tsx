import { area, line } from "d3-shape"
import type { CSSProperties, ReactNode } from "react"

import { pct, spread } from "@/kit/charts/layout"
import {
  Annotation,
  ChartTable,
  gutterWidth,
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * One x tick per year for a monthly or quarterly series of "YYYY-MM" dates,
 * labelled with the date the tick sits on. With January points, a tick sits
 * on each January and reads "2017" (short "’17"): the year it starts. Without
 * them (quarter-ends), it sits on each December (or the year's last point)
 * and reads "Dec 2024" (short "Dec ’24"). A bare "’25" on December 2024 would
 * draw the year boundary a quarter early, so a March 2025 jump reads as 2024
 * (tether's judge). `skipFirst` drops a tick on the first point (the subtitle
 * gives the start). `minor(year)` marks ticks hidden under 480px; by default
 * month-and-year ticks alternate, counting back from the latest, which always
 * shows.
 */
export function yearTicks(
  dates: readonly string[],
  { skipFirst = false, minor }: { skipFirst?: boolean; minor?: (year: number) => boolean } = {}
): IndexTick[] {
  const month = (d: string) => Number(d.slice(5, 7))
  const jan = dates.some((d) => month(d) === 1)
  const dec = dates.some((d) => month(d) === 12)
  const at = dates
    .map((d, i) => ({ d, i }))
    .filter(({ d, i }) =>
      jan ? month(d) === 1 : dec ? month(d) === 12 : dates[i + 1]?.slice(0, 4) !== d.slice(0, 4)
    )
    .filter(({ i }) => !(skipFirst && i === 0))
  return at.map(({ d, i }, k) => {
    const year = d.slice(0, 4)
    const yy = `’${d.slice(2, 4)}`
    const isMinor = minor ? minor(Number(year)) : !jan && (at.length - 1 - k) % 2 === 1
    if (jan) return { index: i, label: year, short: yy, minor: isMinor }
    const m = MONTHS[month(d) - 1]
    return { index: i, label: `${m} ${year}`, short: `${m} ${yy}`, minor: isMinor }
  })
}

/**
 * Line chart: the highlight series in accent, the rest in context grey
 * (dashed where a series sets `dashed`), with an optional uncertainty band
 * around one series (`band`: an index with its 80% interval, street-ticker).
 * `compare` draws one series in ink-2 with an ink label: what the
 * highlight is measured against (never a second accent). `bracket` marks
 * the gap between two series at their last point with a labelled bracket.
 * Direct end labels in a right gutter (collision-avoided, no legend), an
 * optional annotation on one point, a 3–5 line recessive y grid, and a zero
 * baseline whenever zero is inside the domain (`baseline={false}` draws zero
 * as an ordinary grid line, when a series runs along it and would hide under
 * the dark rule). `yGutter` sets the y labels in a left gutter, so no line
 * can run through them.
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
  compare,
  bracket,
  baseline = true,
  yGutter = false,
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
  /** Name of the series drawn in ink-2 with an ink end label: the comparison. */
  compare?: string
  /** A bracket between two series at their last point, labelled to its left (e.g. the gap). */
  bracket?: { from: string; to: string; label: ReactNode }
  /** Draw zero as the dark baseline rule. Default true. */
  baseline?: boolean
  /** Y labels in a left gutter outside the plot. Default false. */
  yGutter?: boolean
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
  // A label pushed off its line's end gets a leader from the end dot, so the
  // label order (always the end-value order) reads against the right dot.
  const LEAD_PX = 3
  const leads = (at: (e: (typeof ends)[number]) => number) =>
    ends
      .map((e) => ({ e, dot: (ys.at(e.s.values[e.i] as number) / 100) * height, to: at(e) }))
      .filter((l) => Math.abs(l.to - l.dot) > LEAD_PX)
  const leadsLg = leads((e) => e.pos)
  const leadsSm = leads((e) => endsSm.get(e.s.name) ?? e.pos)
  const leadSvg = (ls: typeof leadsLg, sm: boolean) =>
    ls.length ? (
      <svg
        className="k-ch-leads"
        data-sm={sm ? "" : undefined}
        viewBox="0 0 10 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {ls.map((l) => (
          <path
            key={l.e.s.name}
            data-hi={l.e.s.name === highlight ? "" : undefined}
            d={`M0 ${((l.dot / height) * 100).toFixed(3)} L10 ${((l.to / height) * 100).toFixed(3)}`}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    ) : null

  const ann =
    annotation && series.find((s) => s.name === annotation.series)
      ? (() => {
          const s = series.find((s) => s.name === annotation.series)!
          const v = s.values[annotation.index]
          return v == null ? null : { x: xAt(annotation.index), y: ys.at(v) }
        })()
      : null

  // the bracket: from one series' last value to the other's
  const bkt = (() => {
    if (!bracket) return null
    const a = series.find((s) => s.name === bracket.from)
    const b = series.find((s) => s.name === bracket.to)
    if (!a || !b) return null
    const i = Math.min(lastIndex(a), lastIndex(b))
    if (i < 0) return null
    const ya = ys.at(a.values[i] as number)
    const yb = ys.at(b.values[i] as number)
    return { x: xAt(i), top: Math.min(ya, yb), h: Math.abs(ya - yb) }
  })()

  // A grid label sits above its line: when the top line is at the plot's
  // top edge, its label needs headroom or it crowds the subtitle (in a
  // gutter too: there it is centred on the line, half above the plot).
  const topTick = Math.min(...ys.ticks.map((t) => ys.at(t.value)))
  return (
    <div
      className="k-ch k-ch-line"
      data-ytop={topTick < 6 ? "" : undefined}
      data-gut={yGutter ? "" : undefined}
      style={
        {
          "--ends": `${endWidth}px`,
          ...(yGutter ? { "--k-ch-gut": `${gutterWidth(ys.ticks)}px` } : {}),
        } as CSSProperties
      }
    >
      <div className="k-ch-grid2">
        <Plot height={height}>
          <YGrid ticks={ys.ticks} y={ys.at} baseline={baseline ? ys.zero : null} gutter={yGutter} />
          <Layer>
            {bandPath ? (
              <path className="k-ch-band" data-hi={band!.series === highlight ? "" : undefined} d={bandPath} />
            ) : null}
            {ordered.map((s) => (
              <path
                key={s.name}
                className="k-ch-path"
                data-hi={s.name === highlight ? "" : undefined}
                data-cmp={s.name === compare && s.name !== highlight ? "" : undefined}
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
              data-cmp={e.s.name === compare && e.s.name !== highlight ? "" : undefined}
              style={{ left: pct(xAt(e.i)), top: pct(ys.at(e.s.values[e.i] as number)) }}
              aria-hidden="true"
            />
          ))}
          {bkt ? (
            <span
              className="k-ch-bkt"
              style={{ left: pct(bkt.x), top: pct(bkt.top), height: pct(bkt.h) }}
              aria-hidden="true"
            >
              <span className="k-ch-bkt-note">{bracket!.label}</span>
            </span>
          ) : null}
          {ann && annotation ? (
            <Annotation x={ann.x} y={ann.y} {...annotation} />
          ) : null}
        </Plot>
        <div
          className="k-ch-ends"
          data-leads={leadsLg.length ? "" : undefined}
          data-leads-sm={leadsSm.length ? "" : undefined}
          style={{ height }}
          aria-hidden="true"
        >
          {leadSvg(leadsLg, false)}
          {leadSvg(leadsSm, true)}
          {ends.map((e) => (
            <span
              key={e.s.name}
              className="k-ch-end"
              data-hi={e.s.name === highlight ? "" : undefined}
              data-cmp={e.s.name === compare && e.s.name !== highlight ? "" : undefined}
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
