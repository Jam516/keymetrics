"use client"

import { useEffect, useRef, useState } from "react"
import {
  addProtocol,
  Map as MLMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type LngLatBoundsLike,
} from "maplibre-gl"
import { Protocol } from "pmtiles"
import { feature } from "topojson-client"

import "maplibre-gl/dist/maplibre-gl.css"

import {
  binOf,
  matchArea,
  rankOf,
  seqStep,
  slug,
  type AreaDatum,
  type AreaFeature,
} from "@/kit/maps/geo"

/*
 * The lazy half of MapStory. Only ever loaded through next/dynamic
 * (ssr: false) from map-island.tsx, so maplibre-gl, pmtiles and this file stay
 * out of the first-load JS. Until it fires "load", the server-rendered
 * Choropleth SVG stays in its place; if WebGL is missing it never swaps.
 */

export type LiveMapProps = {
  /** Same id as the MapStory and its Lookup chartId. */
  id: string
  /** TopoJSON URL (public/ now; R2 later) and its object name. */
  dataUrl: string
  object: string
  data: AreaDatum[]
  thresholds: number[]
  /** Areas labelled on the map (2–4), as HTML markers: no glyph server needed. */
  labels: string[]
  /** Areas outlined in the accent colour. */
  highlight: string[]
  /** URL query parameter for the selected area, shared with the Lookup. */
  param: string
  numberFormat: Intl.NumberFormatOptions
  unit: string
  /** Attribution for the boundaries, shown in MapLibre's compact control. */
  attribution: string
}

// Register pmtiles:// once, so any source can be "pmtiles://https://<r2>/<file>.pmtiles".
let protocolAdded = false
function ensureProtocol() {
  if (protocolAdded) return
  // MapLibre 6 finds its worker next to its own file; once bundled it isn't
  // there, so point it at the copy the bundler emits as a static asset.
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href)
  addProtocol("pmtiles", new Protocol().tile)
  protocolAdded = true
}

/** MapLibre can't read CSS variables or oklch(): rasterise a token to rgba(). */
function tokenColor(scope: HTMLElement, token: string) {
  const probe = document.createElement("i")
  probe.style.color = `var(${token})`
  scope.appendChild(probe)
  const css = getComputedStyle(probe).color
  probe.remove()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx) return css
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`
}

type Card = { name: string; lngLat: [number, number]; pinned: boolean }

const readParam = (param: string) =>
  new URLSearchParams(window.location.search).get(param) ?? ""

export default function LiveMap(props: LiveMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState<MLMap | null>(null)
  const [card, setCard] = useState<Card | null>(null)
  const [, setTick] = useState(0)
  const format = (v: number) =>
    new Intl.NumberFormat("en-GB", props.numberFormat).format(v)

  useEffect(() => {
    const el = box.current
    const root = el?.closest<HTMLElement>(".k-mapstory")
    if (!el || !root) return
    const { data, thresholds, param } = props
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const wide = () => window.matchMedia("(min-width: 768px)").matches
    const panel = root.querySelector<HTMLElement>(".k-mapstory-panel")
    // keep shapes clear of the overlay panel (desktop) or the peeking sheet (mobile)
    const padding = () =>
      wide()
        ? {
            top: 32,
            right: 32,
            bottom: 32,
            left: panel
              ? Math.max(32, panel.getBoundingClientRect().right - el.getBoundingClientRect().left + 32)
              : 32,
          }
        : { top: 16, right: 16, bottom: Math.round(el.clientHeight * 0.4), left: 16 }

    let map: MLMap | undefined
    let cancelled = false
    const cleanups: (() => void)[] = []
    const byName = new Map(data.map((d) => [d.name, d]))
    const classes = thresholds.length + 1

    fetch(props.dataUrl)
      .then((r) => r.json())
      .then((topo) => {
        if (cancelled) return
        const fc = feature(topo, topo.objects[props.object]) as unknown as {
          type: "FeatureCollection"
          features: AreaFeature[]
        }
        for (const f of fc.features) {
          const d = byName.get(f.properties.name)
          Object.assign(f.properties, {
            value: d?.value ?? null,
            c: d ? seqStep(binOf(d.value, thresholds), classes) : 0,
          })
        }
        const points = {
          type: "FeatureCollection" as const,
          features: fc.features.map((f) => ({
            type: "Feature" as const,
            properties: { name: f.properties.name },
            geometry: { type: "Point" as const, coordinates: f.properties.lp },
          })),
        }
        let w = 180, s = 90, e = -180, n = -90
        for (const f of fc.features) {
          const polys =
            f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates
          for (const p of polys)
            for (const [x, y] of p[0]) {
              w = Math.min(w, x); s = Math.min(s, y); e = Math.max(e, x); n = Math.max(n, y)
            }
        }
        const bounds: LngLatBoundsLike = [[w, s], [e, n]]
        const c = (t: string) => tokenColor(root, t)
        const seq = [1, 2, 3, 4, 5, 6].flatMap((i) => [i, c(`--k-seq-${i}`)])
        const paper = c("--k-paper")
        const nameIn = (names: string[]): ExpressionSpecification => [
          "in",
          ["get", "name"],
          ["literal", names],
        ]

        try {
          ensureProtocol()
          map = new MLMap({
            container: el,
            style: {
              version: 8,
              sources: {
                areas: { type: "geojson", data: fc as never, promoteId: "code" },
                labels: { type: "geojson", data: points },
              },
              layers: [
                { id: "paper", type: "background", paint: { "background-color": paper } },
                {
                  id: "areas",
                  type: "fill",
                  source: "areas",
                  paint: {
                    "fill-color": ["match", ["get", "c"], ...seq, c("--k-grey")] as never,
                  },
                },
                {
                  id: "borders",
                  type: "line",
                  source: "areas",
                  paint: { "line-color": paper, "line-width": 1 },
                },
                {
                  id: "hover",
                  type: "line",
                  source: "areas",
                  paint: {
                    "line-color": c("--k-ink"),
                    "line-width": 1.5,
                    "line-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0],
                  },
                },
                {
                  id: "highlight",
                  type: "line",
                  source: "areas",
                  filter: nameIn(props.highlight),
                  paint: { "line-color": c("--k-accent"), "line-width": 2 },
                },
                {
                  id: "focus",
                  type: "line",
                  source: "areas",
                  filter: nameIn([]),
                  paint: { "line-color": c("--k-accent"), "line-width": 3 },
                },
                {
                  id: "selected",
                  type: "line",
                  source: "areas",
                  filter: nameIn([]),
                  paint: { "line-color": c("--k-ink"), "line-width": 3 },
                },
              ],
            },
            bounds,
            fitBoundsOptions: { padding: padding() },
            // generous: a tight box would shove the fitted view off-centre on phones
            maxBounds: [[w - 2, s - 1.5], [e + 2, n + 1.5]],
            minZoom: 7,
            maxZoom: 14,
            renderWorldCopies: false,
            dragRotate: false,
            pitchWithRotate: false,
            touchPitch: false,
            cooperativeGestures: true,
            attributionControl: { compact: true, customAttribution: props.attribution },
          })
        } catch {
          return // no WebGL: the static SVG stays
        }
        if (!map) return
        const m: MLMap = map
        m.touchZoomRotate.disableRotation()
        m.addControl(new NavigationControl({ showCompass: false }), "top-right")

        // labels: HTML markers from the label-point source (no glyphs needed)
        for (const p of points.features) {
          if (!props.labels.includes(p.properties.name)) continue
          const d = byName.get(p.properties.name)
          if (!d) continue
          const lab = document.createElement("div")
          lab.className = "k-map-mlabel"
          if (props.highlight.includes(d.name)) lab.dataset.hi = ""
          const nm = document.createElement("span")
          nm.textContent = d.label ?? d.name
          const val = document.createElement("b")
          val.className = "k-num"
          val.textContent = format(d.value)
          lab.append(nm, val)
          new Marker({ element: lab }).setLngLat(p.geometry.coordinates).addTo(m)
        }

        const lpOf = (name: string) =>
          fc.features.find((f) => f.properties.name === name)?.properties.lp

        // selection lives in the URL, exactly like the Lookup
        const sync = () => {
          const match = matchArea(data, readParam(param))
          m.setFilter("selected", nameIn(match ? [match.name] : []))
          const lp = match && lpOf(match.name)
          setCard(match && lp ? { name: match.name, lngLat: lp, pinned: true } : null)
        }
        const select = (name: string) => {
          const url = new URL(window.location.href)
          url.searchParams.set(param, slug(name))
          window.history.replaceState(null, "", url)
          window.dispatchEvent(new Event("k-lookup"))
        }

        let hovered: string | number | undefined
        const clearHover = () => {
          if (hovered !== undefined)
            m.setFeatureState({ source: "areas", id: hovered }, { hover: false })
          hovered = undefined
        }
        m.on("mousemove", "areas", (ev) => {
          const f = ev.features?.[0]
          if (!f) return
          if (f.id !== hovered) {
            clearHover()
            hovered = f.id
            if (hovered !== undefined)
              m.setFeatureState({ source: "areas", id: hovered }, { hover: true })
          }
          m.getCanvas().style.cursor = "pointer"
          setCard({ name: f.properties.name, lngLat: [ev.lngLat.lng, ev.lngLat.lat], pinned: false })
        })
        m.on("mouseleave", "areas", () => {
          clearHover()
          m.getCanvas().style.cursor = ""
          sync()
        })
        m.on("click", (ev) => {
          const f = m.queryRenderedFeatures(ev.point, { layers: ["areas"] })[0]
          if (f) select(f.properties.name)
        })
        m.on("move", () => setTick((t) => t + 1))

        // story steps: any [data-focus="A|B"] control in this MapStory fits to those areas
        const onStep = (ev: MouseEvent) => {
          const btn = (ev.target as Element).closest<HTMLElement>("[data-focus]")
          if (!btn) return
          const names = (btn.dataset.focus ?? "").split("|").filter(Boolean)
          m.setFilter("focus", nameIn(names))
          root
            .querySelectorAll("[data-focus][aria-pressed]")
            .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)))
          const pts = fc.features
            .filter((f) => names.includes(f.properties.name))
            .flatMap((f) =>
              (f.geometry.type === "Polygon"
                ? [f.geometry.coordinates]
                : f.geometry.coordinates
              ).flatMap((p) => p[0])
            )
          if (!pts.length) return
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
          m.fitBounds(
            [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]],
            { padding: padding(), maxZoom: 12.5, duration: reduce ? 0 : 700 }
          )
        }
        root.addEventListener("click", onStep)

        window.addEventListener("popstate", sync)
        window.addEventListener("k-lookup", sync)
        cleanups.push(() => {
          root.removeEventListener("click", onStep)
          window.removeEventListener("popstate", sync)
          window.removeEventListener("k-lookup", sync)
        })

        m.on("load", () => {
          sync()
          root.dataset.live = ""
          setLive(m)
        })
      })
      .catch(() => {
        // network or parse failure: keep the static SVG
      })

    return () => {
      cancelled = true
      cleanups.forEach((f) => f())
      map?.remove()
      delete root.dataset.live
    }
    // props are static for a given MapStory
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const m = live
  let cardEl = null
  if (m && card) {
    const d = props.data.find((r) => r.name === card.name)
    const r = rankOf(props.data, card.name)
    const p = m.project(card.lngLat)
    const w = m.getContainer().clientWidth
    if (d && r) {
      cardEl = (
        <div
          className="k-map-card"
          data-pinned={card.pinned ? "" : undefined}
          data-below={p.y < 120 ? "" : undefined}
          style={{ left: Math.min(Math.max(p.x, 88), w - 88), top: p.y }}
          role="status"
        >
          <p className="k-map-card-name">{d.name}</p>
          <p className="k-map-card-num k-num">
            {format(d.value)}
            <small>{props.unit}</small>
          </p>
          <p className="k-map-card-rank">Ranks {r.text}</p>
        </div>
      )
    }
  }

  return (
    <>
      <div className="k-mapstory-gl" ref={box} />
      {cardEl}
    </>
  )
}
