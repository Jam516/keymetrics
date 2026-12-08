/*
 * Shared, dependency-light helpers for kit/maps. Safe on the server and in the
 * lazy MapLibre island (no React, no d3 here).
 */

/** Same shape as BarDatum, so one data array feeds bars, maps and the Lookup. */
export type AreaDatum = { name: string; label?: string; value: number }

/** Properties carried by every area feature in kit-data TopoJSON files. */
export type AreaProps = {
  code: string
  name: string
  /** Label point [lon, lat]: the pole of inaccessibility of the largest ring. */
  lp: [number, number]
}

/** A GeoJSON polygon feature with AreaProps (typed locally: no @types/geojson at the root). */
export type AreaFeature = {
  type: "Feature"
  properties: AreaProps
  geometry:
    | { type: "Polygon"; coordinates: number[][][] }
    | { type: "MultiPolygon"; coordinates: number[][][][] }
}

export type AreaLabel = {
  name: string
  /** Offset of the label from its label point, in viewBox units (leader line drawn). */
  dx?: number
  dy?: number
  align?: "start" | "middle" | "end"
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "")

/** Same matching rules as the Lookup, so ?b= means the same thing in both. */
export function matchArea<T extends { name: string }>(items: T[], query: string) {
  const q = norm(query)
  if (!q) return undefined
  return (
    items.find((r) => slug(r.name) === query) ??
    items.find((r) => norm(r.name).startsWith(q)) ??
    items.find((r) => norm(r.name).includes(q))
  )
}

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** Rank (1 = highest) with ties sharing the better rank. */
export function rankOf(data: AreaDatum[], name: string) {
  const d = data.find((r) => r.name === name)
  if (!d) return undefined
  const above = data.filter((r) => r.value > d.value).length
  const tie = data.filter((r) => r.value === d.value).length > 1
  return { rank: above + 1, tie, of: data.length, text: `${tie ? "joint " : ""}${ordinal(above + 1)} of ${data.length}` }
}

/**
 * Class index for a value: thresholds [a, b, c] give classes
 * (<a), [a, b), [b, c), (≥c). Returns 0-based.
 */
export const binOf = (value: number, thresholds: readonly number[]) =>
  thresholds.filter((t) => value >= t).length

/**
 * Which of the six --k-seq-* steps a class uses. Fewer than six classes are
 * spread across the ramp so the ends stay light and dark.
 */
export const seqStep = (bin: number, classes: number) =>
  classes <= 1 ? 4 : 1 + Math.round((bin * 5) / (classes - 1))
