import { Fragment, type CSSProperties, type ReactNode } from "react"

// ./ranked-bars.css is imported by app/(twenty)/layout.tsx (one stylesheet
// with kit.css, not a render-blocking request of its own).

export type BarDatum = {
  /** Full name: used for lookup matching and screen readers. */
  name: string
  /** Optional shorter display label. */
  label?: string
  value: number
  /** Optional stable key (a URL slug). A Lookup can mark the row by key or by name. */
  key?: string
}

/*
 * The scale's range is the track less the widest value label (--val, set
 * from the data below), so the label at the end of the longest bar always
 * stays inside the chart, at every width. Every position (bars, labels,
 * reference line, bracket) goes through pos().
 */
const pos = (v: number, max: number) => `calc((100% - var(--val)) * ${(v / max).toFixed(5)})`
/** Value label width: 12px Inter tabular figures (under 0.6em a glyph) plus its 4 + 5 px padding, and 2px for the bold weight. */
const labelWidth = (text: string) => Math.ceil(text.length * 7.2 + 11)

/** Rows shown at the top and bottom of a collapsed chart on a phone. */
const HEAD = 5
const TAIL = 3
/** Charts with more rows than this collapse under 480px. */
const COLLAPSE_OVER = 12

/**
 * Ranked horizontal bars, rendered on the server as HTML (no JS).
 * Grammar: one highlight in the accent against grey (`highlight`), an
 * optional comparison set in dark ink (`compare`, e.g. the cheapest rows the
 * title measures against: never a second accent), direct value labels at the bar
 * end, an optional reference line, and an optional bracket that annotates the
 * gap that matters. Both ends of the bracket carry their own small label
 * (default: the values it measures from and to), so it never reads as
 * starting at the reference line.
 *
 * Phones (under 480px): a chart with more than 12 rows shows the top 5, the
 * reader's row (`you`, or the row a Lookup marks later) and the bottom 3,
 * with a gap marker between groups and a "Show all N <noun>" toggle. The toggle is
 * a native <details> read by CSS :has(), so it works with JS off. There the
 * bracket would float above rows that are cut, so it is dropped and the bar
 * it ends on is annotated directly instead (`bracket.note`, e.g. "2.1× the
 * cheapest"). Desktop is unchanged.
 */
export function RankedBars({
  id,
  data,
  highlight = [],
  compare = [],
  format,
  reference,
  bracket,
  max,
  you,
  collapse = true,
  noun,
}: {
  /** Lets a Lookup on the page mark the reader's row. */
  id: string
  data: BarDatum[]
  /** Rows in the accent: the one thing the chart is about. */
  highlight?: string[]
  /** Comparison rows (what the highlight is measured against): dark ink bars and ink labels, not the accent. */
  compare?: string[]
  format: (v: number) => string
  reference?: { value: number; label: string }
  bracket?: {
    from: number
    to: number
    label: ReactNode
    /** Small label at the bracket's left end. Default: format(from). */
    fromLabel?: ReactNode
    /** Small label at the bracket's right end. Default: format(to). */
    toLabel?: ReactNode
    /** Collapsed phone charts: a direct label under the bar the bracket ends on, in place of the bracket. Default: `label`. */
    note?: ReactNode
  }
  /** Scale maximum. Defaults to 1.12 × the largest value; the value labels' width is reserved on top of it. */
  max?: number
  /** The reader's row, by key or name, marked in the server HTML (a result page). */
  you?: string
  /** Collapse long charts on phones. Default true. */
  collapse?: boolean
  /** Plural noun for what a row is, e.g. "boroughs" → "Show all 33 boroughs". */
  noun: string
}) {
  const rows = [...data].sort(
    (a, b) => b.value - a.value || a.name.localeCompare(b.name)
  )
  const scale = max ?? Math.max(...rows.map((r) => r.value)) * 1.12
  const val = Math.max(...rows.map((r) => labelWidth(format(r.value))))
  const hi = new Set(highlight)
  const cmp = new Set(compare.filter((n) => !hi.has(n)))
  const folds = collapse && rows.length > COLLAPSE_OVER
  // the bar the bracket ends on: annotated directly on collapsed phone charts
  const noteAt = bracket ? rows.findIndex((r) => r.value === bracket.to) : -1
  const band = (i: number) =>
    !folds ? undefined : i < HEAD ? "top" : i >= rows.length - TAIL ? "bottom" : "mid"

  return (
    <div
      className="k-bars"
      style={{ "--val": `${val}px` } as CSSProperties}
      data-chart={id}
      data-bracket={bracket ? "" : undefined}
      data-folds={folds ? "" : undefined}
      data-compare={cmp.size ? "" : undefined}
    >
      <div className="k-bars-overlay" aria-hidden="true">
        {reference ? (
          <span
            className="k-ref"
            style={{ left: pos(reference.value, scale) }}
          >
            <span className="k-ref-top">{reference.label}</span>
          </span>
        ) : null}
        {bracket ? (
          <span
            className="k-bracket"
            style={
              {
                left: pos(bracket.from, scale),
                width: `calc(${pos(bracket.to, scale)} - ${pos(bracket.from, scale)})`,
              } as CSSProperties
            }
          >
            <span className="k-bracket-label">{bracket.label}</span>
          </span>
        ) : null}
        {bracket ? (
          <span
            className="k-bracket-from"
            style={{ left: pos(bracket.from, scale) }}
          >
            {bracket.fromLabel ?? format(bracket.from)}
          </span>
        ) : null}
        {bracket ? (
          <span className="k-bracket-to" style={{ left: pos(bracket.to, scale) }}>
            {bracket.toLabel ?? format(bracket.to)}
          </span>
        ) : null}
      </div>
      <ol className="k-bars-rows">
        {rows.map((r, i) => (
          <Fragment key={r.name}>
            {folds && i === HEAD ? (
              <li className="k-bar-gap" data-gap="1" aria-hidden="true" />
            ) : null}
            {folds && i === rows.length - TAIL ? (
              <li className="k-bar-gap" data-gap="2" aria-hidden="true" />
            ) : null}
            <li
              className="k-bar-row"
              data-name={r.name}
              data-key={r.key}
              data-band={band(i)}
              data-hi={hi.has(r.name) ? "" : undefined}
              data-compare={cmp.has(r.name) ? "" : undefined}
              data-note={folds && i === noteAt ? "" : undefined}
              data-you={
                you !== undefined && (you === r.key || you === r.name) ? "" : undefined
              }
            >
              <span className="k-bar-name">{r.label ?? r.name}</span>
              <span className="k-bar-track">
                <span className="k-bar" style={{ width: pos(r.value, scale) }} />
                <span className="k-bar-val" style={{ left: pos(r.value, scale) }}>
                  {format(r.value)}
                </span>
              </span>
              {folds && i === noteAt ? (
                <span className="k-bar-note" aria-hidden="true">
                  {bracket!.note ?? bracket!.label}
                </span>
              ) : null}
            </li>
          </Fragment>
        ))}
      </ol>
      {folds ? (
        <details className="k-bars-all">
          <summary>
            <span className="k-bars-all-more">
              Show all {rows.length} {noun}
            </span>
            <span className="k-bars-all-less">
              Show top {HEAD} and bottom {TAIL} only
            </span>
          </summary>
        </details>
      ) : null}
    </div>
  )
}
