import type { NightRegions, RegionData, RegionShape } from "@/kit/maps/night-lights/types"

/*
 * District overlay (NightLights `regions`): GeoJSON in lon/lat → SVG paths in
 * a view's local units (REGION_UNIT per degree, measured east and south from
 * the view's north-west corner), so the island can lay them over the WebGL
 * camera with one transform and the server can draw them on the poster.
 * Plain equirectangular, as the frames are. No dependency; runs on both sides.
 */

export const REGION_UNIT = 1000

type Pos = [number, number]
type Geom = { type: "Polygon"; coordinates: Pos[][] } | { type: "MultiPolygon"; coordinates: Pos[][][] }
type Feature = { type: "Feature"; properties?: Record<string, unknown> | null; geometry: Geom | null }
export type RegionsFile = { type: "FeatureCollection"; features: Feature[]; labelFeature?: string | number }

const MINUS = "−"

/** "−33%", "+4%", "0%". Halves round away from zero (−22.5 → −23%), as
 *  printed figures do; Math.round alone would turn −22.5 into −22. */
export function formatPct(v: number) {
  const r = Math.sign(v) * Math.round(Math.abs(v))
  return r < 0 ? `${MINUS}${-r}%` : r > 0 ? `+${r}%` : "0%"
}

/** "Okaikwei North Municipal" → "Okaikwei North": the assembly's type is noise on a map. */
export function shortName(name: string) {
  return name.replace(/\s+(Municipal|Metropolitan|District)(\s+Assembly)?$/i, "").trim() || name
}

/** Planar area and centroid of a ring (local units). */
function ringStats(pts: Pos[]) {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]
    a += f
    cx += (pts[j][0] + pts[i][0]) * f
    cy += (pts[j][1] + pts[i][1]) * f
  }
  if (Math.abs(a) < 1e-9) return { area: 0, x: pts[0]?.[0] ?? 0, y: pts[0]?.[1] ?? 0 }
  return { area: Math.abs(a / 2), x: cx / (3 * a), y: cy / (3 * a) }
}

const r1 = (v: number) => Math.round(v * 10) / 10

export function prepareRegions(file: RegionsFile, spec: NightRegions, bbox: [number, number, number, number]): RegionData {
  const [west, , , north] = bbox
  const local = ([lon, lat]: Pos): Pos => [(lon - west) * REGION_UNIT, (north - lat) * REGION_UNIT]
  const fmt = (v: number) => (spec.format === "pct" || !spec.format ? formatPct(v) : String(v))
  const shapes: (RegionShape & { anchor: { area: number; x: number; y: number } })[] = []
  for (const f of file.features ?? []) {
    const g = f.geometry
    if (!g) continue
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []
    let d = ""
    let anchor = { area: -1, x: 0, y: 0 }
    for (const poly of polys)
      poly.forEach((ring, k) => {
        const pts = ring.map(local)
        // drop points under 0.6 units (~65 m) from the last kept one: sub-pixel at any zoom the map reaches
        let prev: Pos | null = null
        let seg = ""
        for (const p of pts) {
          const q: Pos = [r1(p[0]), r1(p[1])]
          if (prev && Math.abs(q[0] - prev[0]) < 0.6 && Math.abs(q[1] - prev[1]) < 0.6) continue
          seg += `${seg ? "L" : "M"}${q[0]} ${q[1]}`
          prev = q
        }
        if (seg) d += `${seg}Z`
        if (k === 0) {
          const st = ringStats(pts)
          if (st.area > anchor.area) anchor = st
        }
      })
    if (!d) continue
    const p = f.properties ?? {}
    const dim = typeof p.dim === "number" && Number.isFinite(p.dim) ? p.dim : null
    shapes.push({ name: shortName(String(p.name ?? "")), dim, urban: p.urban === true, d, anchor })
  }
  const lf = file.labelFeature
  const labelled =
    typeof lf === "number"
      ? shapes[lf]
      : typeof lf === "string"
        ? shapes.find((s) => s.name === shortName(lf))
        : undefined
  const ranked = shapes.filter((s) => s.dim !== null).sort((a, b) => a.dim! - b.dim!)
  return {
    view: spec.view,
    months: spec.months,
    label: spec.label ?? "Districts",
    caption: spec.caption,
    shapes: shapes.map(({ name, dim, urban, d }) => ({ name, dim, urban, d })),
    list: ranked.map((s) => ({ name: s.name, value: fmt(s.dim!) })),
    callout:
      labelled && labelled.dim !== null
        ? { x: r1(labelled.anchor.x), y: r1(labelled.anchor.y), text: `${labelled.name} ${fmt(labelled.dim)}` }
        : null,
    maxDim: Math.max(1, ...ranked.map((s) => Math.abs(Math.min(0, s.dim!)))),
  }
}
