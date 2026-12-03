import type { CSSProperties } from "react"
import { geoArea, geoMercator, geoPath } from "d3-geo"

import {
  binOf,
  rankOf,
  seqStep,
  type AreaDatum,
  type AreaFeature,
  type AreaLabel,
} from "@/kit/maps/geo"

import "./maps.css"

/*
 * Choropleth: server-rendered SVG, zero client JS.
 * - Fitted Mercator projection (matches the MapLibre map it stands in for).
 * - Binned sequential fill from --k-seq-1..6, a compact inline key.
 * - `highlight` areas get an accent outline; 2–4 `labels` are HTML overlays so
 *   text stays ≥12px at any width.
 * - Paths carry data-name, so a <Lookup chartId={id}> marks the reader's area
 *   (outlined in ink) with no extra code.
 * - Text alternative: the figure's alt (ChartFrame) plus a ranked data table.
 */

type GeoInput = Parameters<ReturnType<typeof geoPath>>[0]

/** d3-geo wants clockwise exterior rings; RFC 7946 GeoJSON is counter-clockwise. */
function rewind(f: AreaFeature): AreaFeature {
  if (geoArea(f as unknown as GeoInput) <= 2 * Math.PI) return f
  const g = f.geometry
  const geometry =
    g.type === "Polygon"
      ? { ...g, coordinates: g.coordinates.map((r) => [...r].reverse()) }
      : { ...g, coordinates: g.coordinates.map((p) => p.map((r) => [...r].reverse())) }
  return { ...f, geometry } as AreaFeature
}

export function Choropleth({
  id,
  features,
  data,
  thresholds,
  format,
  keyFormat = format,
  keyTitle,
  highlight = [],
  labels = [],
  tableCaption,
  plateOnly = false,
  width = 640,
}: {
  /** Ties the map to a <Lookup chartId>. Unique per page. */
  id: string
  features: AreaFeature[]
  /** One value per area; matched on `name` (feature properties.name). */
  data: AreaDatum[]
  /** Class breaks, ascending; n breaks make n+1 classes (max 6). */
  thresholds: readonly number[]
  format: (v: number) => string
  keyFormat?: (v: number) => string
  /** Short key heading with the unit, e.g. "Monthly rent". */
  keyTitle: string
  /** Areas that matter: accent outline. */
  highlight?: string[]
  /** 2–4 direct labels: name + value. */
  labels?: AreaLabel[]
  /** Summary line of the data table (text alternative). */
  tableCaption?: string
  /** Map only (no key, no table): the MapStory fallback. */
  plateOnly?: boolean
  /** viewBox width; height follows the geometry. */
  width?: number
}) {
  const shapes = features.map(rewind)
  const fc = { type: "FeatureCollection", features: shapes } as unknown as GeoInput
  const projection = geoMercator().fitWidth(width, fc)
  const path = geoPath(projection)
  const height = Math.ceil(path.bounds(fc)[1][1])
  const byName = new Map(data.map((d) => [d.name, d]))
  const classes = thresholds.length + 1

  const plate = (
    <div
      className="k-map-plate"
      style={{ "--ar": `${width} / ${height}` } as CSSProperties}
    >
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <g className="k-map-areas">
          {shapes.map((f) => {
            const d = byName.get(f.properties.name)
            return (
              <path
                key={f.properties.code}
                d={path(f as unknown as GeoInput) ?? undefined}
                data-name={f.properties.name}
                data-c={d ? seqStep(binOf(d.value, thresholds), classes) : undefined}
              />
            )
          })}
        </g>
        <g className="k-map-hi">
          {shapes
            .filter((f) => highlight.includes(f.properties.name))
            .map((f) => (
              <path key={f.properties.code} d={path(f as unknown as GeoInput) ?? undefined} />
            ))}
        </g>
        <g className="k-map-leaders">
          {labels
            .filter((l) => l.dx || l.dy)
            .map((l) => {
              const f = shapes.find((s) => s.properties.name === l.name)
              const p = f && projection(f.properties.lp)
              if (!p) return null
              return (
                <line
                  key={l.name}
                  x1={p[0]}
                  y1={p[1]}
                  x2={p[0] + (l.dx ?? 0)}
                  y2={p[1] + (l.dy ?? 0)}
                />
              )
            })}
        </g>
      </svg>
      {labels.map((l) => {
        const f = shapes.find((s) => s.properties.name === l.name)
        const d = byName.get(l.name)
        const p = f && projection(f.properties.lp)
        if (!p || !d) return null
        return (
          <span
            key={l.name}
            className="k-map-label"
            data-align={l.align ?? "middle"}
            data-hi={highlight.includes(l.name) ? "" : undefined}
            style={{
              left: `${((p[0] + (l.dx ?? 0)) / width) * 100}%`,
              top: `${((p[1] + (l.dy ?? 0)) / height) * 100}%`,
            }}
          >
            <span>{d.label ?? d.name}</span>
            <b className="k-num">{format(d.value)}</b>
          </span>
        )
      })}
    </div>
  )

  if (plateOnly) {
    return (
      <div className="k-map" data-chart={id}>
        {plate}
      </div>
    )
  }

  const ranked = [...data].sort((a, b) => b.value - a.value)
  return (
    <div className="k-map" data-chart={id}>
      <ChoroplethKey thresholds={thresholds} format={keyFormat} title={keyTitle} />
      {plate}
      <details className="k-map-data">
        <summary>{tableCaption ?? `All ${data.length} areas, ranked`}</summary>
        <table>
          <tbody>
            {ranked.map((d) => (
              <tr key={d.name}>
                <td className="k-num">{rankOf(data, d.name)?.rank}</td>
                <th scope="row">{d.name}</th>
                <td className="k-num">{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** The compact binned key on its own (e.g. in a MapStory panel). */
export function ChoroplethKey({
  thresholds,
  format,
  title,
}: {
  thresholds: readonly number[]
  format: (v: number) => string
  /** Short heading with the unit, e.g. "Rent a month". */
  title: string
}) {
  const classes = thresholds.length + 1
  return (
    <div className="k-map-key" aria-hidden="true">
      <span className="k-map-key-title">{title}</span>
      <span className="k-map-key-ramp" style={{ "--n": classes } as CSSProperties}>
        {Array.from({ length: classes }, (_, i) => (
          <i key={i} data-c={seqStep(i, classes)} />
        ))}
        {thresholds.map((t, i) => (
          <span
            key={t}
            className="k-map-key-tick k-num"
            style={{ left: `${((i + 1) / classes) * 100}%` }}
          >
            {format(t)}
          </span>
        ))}
      </span>
    </div>
  )
}
