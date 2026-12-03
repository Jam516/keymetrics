/**
 * Builds public/kit-data/maps/london-boroughs.topo.json from the ONS Open
 * Geography Portal: Local Authority Districts (May 2026) Boundaries UK BGC
 * (generalised to 20 m, clipped to the coastline), the 33 London boroughs
 * (codes E09*). Licence: OGL v3. Contains OS data © Crown copyright and
 * database right 2026.
 *
 *   node kit/demo/scripts/london-boroughs.mjs          # fetch + build
 *   node kit/demo/scripts/london-boroughs.mjs --cached # reuse kit/demo/.raw
 *
 * No dependencies: it builds the topology itself (shared borders become one
 * arc, so simplifying never opens gaps between boroughs), simplifies each
 * arc with Douglas–Peucker, quantises to a 1e4 grid and delta-encodes.
 * Each borough also gets a label point ("lp": pole of inaccessibility of its
 * largest ring), used by the static map and the MapLibre label markers.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const RAW = join(root, "kit/demo/.raw/lad-may2026-bgc-london.geojson")
const OUT = join(root, "public/kit-data/maps/london-boroughs.topo.json")
export const SOURCE_URL =
  "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_May_2026_Boundaries_UK_BGC/FeatureServer/0/query?where=LAD26CD%20LIKE%20%27E09%25%27&outFields=LAD26CD,LAD26NM&outSR=4326&f=geojson"

const Q = 1e4 // quantisation grid
const TOLERANCE = 6 // simplification tolerance, in grid units (~35 m)

async function load() {
  if (process.argv.includes("--cached") && existsSync(RAW)) {
    return JSON.parse(readFileSync(RAW, "utf8"))
  }
  const res = await fetch(SOURCE_URL)
  if (!res.ok) throw new Error(`ONS fetch failed: ${res.status}`)
  const text = await res.text()
  mkdirSync(dirname(RAW), { recursive: true })
  writeFileSync(RAW, text)
  return JSON.parse(text)
}

const gj = await load()
const feats = gj.features.sort((a, b) =>
  a.properties.LAD26CD.localeCompare(b.properties.LAD26CD)
)

// ---- quantise -------------------------------------------------------------
let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
for (const f of feats)
  for (const poly of polysOf(f.geometry))
    for (const ring of poly)
      for (const [x, y] of ring) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y)
        x1 = Math.max(x1, x); y1 = Math.max(y1, y)
      }
const kx = (x1 - x0) / (Q - 1), ky = (y1 - y0) / (Q - 1)
const qp = ([x, y]) => [Math.round((x - x0) / kx), Math.round((y - y0) / ky)]
const key = (p) => p[0] * Q + p[1]

// rings: [{ feature, poly, ring, pts }], closed rings with last == first removed
const rings = []
feats.forEach((f, fi) =>
  polysOf(f.geometry).forEach((poly, pi) =>
    poly.forEach((ring, ri) => {
      const pts = []
      for (const c of ring) {
        const p = qp(c)
        const last = pts[pts.length - 1]
        if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
      }
      if (key(pts[0]) === key(pts[pts.length - 1])) pts.pop()
      if (pts.length >= 3) rings.push({ fi, pi, ri, pts })
    })
  )
)

// ---- junctions: a point with more than two distinct neighbours ------------
const neigh = new Map()
for (const { pts } of rings) {
  const n = pts.length
  pts.forEach((p, i) => {
    const k = key(p)
    if (!neigh.has(k)) neigh.set(k, new Set())
    const s = neigh.get(k)
    s.add(key(pts[(i + n - 1) % n]))
    s.add(key(pts[(i + 1) % n]))
  })
}
const junction = new Set([...neigh].filter(([, s]) => s.size > 2).map(([k]) => k))
// rings without a junction (enclaves, islands): cut at their smallest point,
// which is the same point for both rings that share the line
for (const r of rings) {
  if (!r.pts.some((p) => junction.has(key(p)))) {
    junction.add(Math.min(...r.pts.map(key)))
  }
}

// ---- cut rings into arcs, dedupe shared arcs ------------------------------
const arcs = []
const arcIndex = new Map()
const arcKey = (a) => a.map(key).join(",")
function addArc(a) {
  const k = arcKey(a)
  if (arcIndex.has(k)) return arcIndex.get(k)
  const rk = arcKey([...a].reverse())
  if (arcIndex.has(rk)) return ~arcIndex.get(rk)
  arcs.push(a)
  arcIndex.set(k, arcs.length - 1)
  return arcs.length - 1
}
for (const r of rings) {
  const n = r.pts.length
  const start = r.pts.findIndex((p) => junction.has(key(p)))
  const rot = [...r.pts.slice(start), ...r.pts.slice(0, start), r.pts[start]]
  r.arcs = []
  let cur = [rot[0]]
  for (let i = 1; i <= n; i++) {
    cur.push(rot[i])
    if (junction.has(key(rot[i]))) {
      r.arcs.push(addArc(cur))
      cur = [rot[i]]
    }
  }
}

// ---- simplify each arc once (Douglas–Peucker, endpoints fixed) ------------
function dp(pts, tol) {
  if (pts.length <= 2) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  // a closed arc (start == end) has no baseline: split at its farthest point
  if (key(pts[0]) === key(pts[pts.length - 1])) {
    let far = 1, best = -1
    pts.forEach((p, i) => {
      const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2
      if (d > best) { best = d; far = i }
    })
    keep[far] = 1
    stack.pop()
    stack.push([0, far], [far, pts.length - 1])
  }
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = pts[a], [bx, by] = pts[b]
    const len = Math.hypot(bx - ax, by - ay) || 1
    let idx = -1, max = tol
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len
      if (d > max) { max = d; idx = i }
    }
    if (idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]) }
  }
  return pts.filter((_, i) => keep[i])
}
const simple = arcs.map((a) => dp(a, TOLERANCE))

// ---- label points: pole of inaccessibility of the largest ring -------------
const area = (pts) => {
  let s = 0
  for (let i = 0, n = pts.length; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n]
    s += ax * by - bx * ay
  }
  return s / 2
}
const inside = (pt, ring) => {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
function labelPoint(ring) {
  // ring in lon/lat; work in a locally equal-area frame
  const c = Math.cos((51.5 * Math.PI) / 180)
  const r = ring.map(([x, y]) => [x * c, y])
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity
  for (const [x, y] of r) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y) }
  let best = null, bestD = -1
  const N = 60
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const p = [bx0 + ((bx1 - bx0) * i) / N, by0 + ((by1 - by0) * j) / N]
      if (!inside(p, r)) continue
      let d = Infinity
      for (let k = 0; k < r.length - 1; k++) d = Math.min(d, segDist(p, r[k], r[k + 1]))
      if (d > bestD) { bestD = d; best = p }
    }
  return [+(best[0] / c).toFixed(4), +best[1].toFixed(4)]
}

// ---- assemble TopoJSON -----------------------------------------------------
const geometries = feats.map((f, fi) => {
  const polys = []
  for (const r of rings.filter((r) => r.fi === fi)) {
    ;(polys[r.pi] ??= [])[r.ri] = r.arcs
  }
  const clean = polys.filter(Boolean).map((p) => p.filter(Boolean))
  const outer = polysOf(f.geometry)
    .map((p) => p[0])
    .sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]
  return {
    type: clean.length === 1 ? "Polygon" : "MultiPolygon",
    arcs: clean.length === 1 ? clean[0] : clean,
    properties: {
      code: f.properties.LAD26CD,
      name: f.properties.LAD26NM,
      lp: labelPoint(outer),
    },
  }
})

const delta = (a) =>
  a.map((p, i) => (i === 0 ? p : [p[0] - a[i - 1][0], p[1] - a[i - 1][1]]))

const topo = {
  type: "Topology",
  transform: {
    scale: [+kx.toPrecision(8), +ky.toPrecision(8)],
    translate: [+x0.toFixed(7), +y0.toFixed(7)],
  },
  objects: { boroughs: { type: "GeometryCollection", geometries } },
  arcs: simple.map(delta),
}

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(topo))
const before = arcs.reduce((s, a) => s + a.length, 0)
const after = simple.reduce((s, a) => s + a.length, 0)
console.log(
  `${geometries.length} boroughs, ${arcs.length} arcs, ${before} → ${after} points, ` +
    `${(JSON.stringify(topo).length / 1024).toFixed(1)} KB → ${OUT}`
)
