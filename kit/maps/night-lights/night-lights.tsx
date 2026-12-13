import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { night, nightAt } from "@/kit/palettes"
import { cleanMask } from "@/kit/maps/night-lights/mask"
import { readGrey, writeGreyAlpha, type Grey } from "@/kit/maps/night-lights/png"
import { veilFrame } from "@/kit/maps/night-lights/veil"
import { monthLabel } from "@/kit/maps/night-lights/format"
import { prepareRegions, REGION_UNIT, type RegionsFile } from "@/kit/maps/night-lights/regions"
import { NightStage } from "@/kit/maps/night-lights/stage"
import type { NightManifest, NightOutage, NightPlace, NightRegions, NightSeries, NightView, RegionData } from "@/kit/maps/night-lights/types"

import "./night-lights.css"

/*
 * NightLights: a GPU night-light time-series map (NASA Black Marble style),
 * the `stage` of a MapStory. Server component.
 *
 * Reads frames.json and the PNG atlases (contract:
 * projects/accra-after-dark/analysis/FRAMES.md) from public/ at render time
 * and sends, with zero JS needed:
 *   - a static frame per poster month: the frame cut from its atlas,
 *     re-encoded as a small grey+alpha PNG, coloured by an SVG
 *     feComponentTransfer table that samples the kit's one night ramp
 *     (kit/palettes.ts), with an SVG glow and a coastline from the land mask:
 *     the LCP element, a few KB per month. Where the month has no data its
 *     alpha falls to 0 through a soft veil (veil.ts, as the WebGL map) and a
 *     faint hatch over the black marks it ("no clear view"): never filled,
 *     and no coarser layer shows through at city zoom (it read as dimming);
 *   - `regions` (optional): district outlines filled by a value, drawn on
 *     the poster too when its months match, with a hidden list for screen
 *     readers (regions.ts);
 *   - the timeline, the readout and the place buttons (stage.tsx, a client
 *     island rendered on the server).
 * The island then loads the WebGL engine (engine.ts) near the viewport and
 * swaps the canvas in when its first frame is drawn.
 */

export type NightLightsProps = {
  /** Unique per page. */
  id: string
  /** URL folder under public/ with frames.json and the PNGs, e.g. "/trends-data/accra-after-dark/v1/". */
  base: string
  /** Camera stops and map labels, in button order (view ids from frames.json). */
  places: NightPlace[]
  /** The view and month the map opens on (and, without `poster`, the static frame). */
  start: { view: string; month: string }
  /** Static frame: one view, one or two months side by side (default: `start`). */
  poster?: { view: string; months: string[] }
  /** The finding, as a text alternative for the whole map (screen readers; the canvas is aria-hidden). */
  alt: string
  /** The opening (bloom in, fly to the start view, play the timelapse once). Default true; never under reduced motion. */
  intro?: boolean
  /** Thin lines under the timeline, one per place; the one for the place in view is shown. */
  series?: NightSeries[]
  outages?: NightOutage[]
  /** Name of the outage row, e.g. "Ghana's outages". */
  outagesLabel?: string
  /** District overlay over one view (GeoJSON under public/, see NightRegions). */
  regions?: NightRegions
}

function loadManifest(base: string): NightManifest | null {
  const file = join(process.cwd(), "public", base, "frames.json")
  if (!existsSync(file)) return null
  return JSON.parse(readFileSync(file, "utf8")) as NightManifest
}

/** The night ramp as feFuncR/G/B tableValues (33 evenly spaced samples). */
function rampTables() {
  const k = 33
  const ch: string[][] = [[], [], []]
  for (let i = 0; i < k; i++) {
    // grey value g → encoded position: v / 254 (0 below the floor, 254 the ceiling)
    const rgb = nightAt(((i / (k - 1)) * 255) / 254)
    rgb.forEach((c, j) => ch[j].push((c / 255).toFixed(3)))
  }
  return ch.map((c) => c.join(" "))
}

const png = (w: number, h: number, ga: Uint8Array) => `data:image/png;base64,${writeGreyAlpha(w, h, ga).toString("base64")}`

/** A view's frame for `period`: its atlas and where the frame sits in it. */
function frameAt(base: string, v: NightView, period: string): { img: Grey; ox: number; oy: number } | null {
  const k = v.periods.indexOf(period)
  if (k < 0) return null
  const atlas = v.atlases.find((a) => k >= a.first && k < a.first + a.count)
  if (!atlas) return null
  const file = join(process.cwd(), "public", base, atlas.file)
  if (!existsSync(file)) return null
  const img = readGrey(readFileSync(file))
  const j = k - atlas.first
  return { img, ox: (j % atlas.cols) * v.width, oy: Math.floor(j / atlas.cols) * v.height }
}

/**
 * One frame of a view as data-URI PNGs: `src` (grey = value, alpha = 1 − the
 * veil, so no-data pixels are transparent with soft edges) and `veil` (grey =
 * the veil, for the hatch's mask), or null without gaps.
 */
function frameImage(base: string, v: NightView, period: string) {
  const f = frameAt(base, v, period)
  if (!f) return null
  const { img, ox, oy } = f
  const veil = new Uint8Array(img.data.length)
  veilFrame(img.data, veil, img.width, ox, oy, v.width, v.height)
  const ga = new Uint8Array(v.width * v.height * 2)
  const vg = new Uint8Array(v.width * v.height * 2)
  let gaps = false
  for (let y = 0; y < v.height; y++)
    for (let x = 0; x < v.width; x++) {
      const i = (oy + y) * img.width + ox + x
      const val = img.data[i]
      const o = (y * v.width + x) * 2
      ga[o] = val === 255 ? 0 : val
      ga[o + 1] = 255 - veil[i]
      vg[o] = veil[i]
      vg[o + 1] = 255
      if (veil[i]) gaps = true
    }
  return { src: png(v.width, v.height, ga), veil: gaps ? png(v.width, v.height, vg) : null }
}

function maskImage(base: string, v: NightView) {
  if (!v.mask) return null
  const file = join(process.cwd(), "public", base, v.mask)
  if (!existsSync(file)) return null
  const m = readGrey(readFileSync(file))
  const clean = cleanMask(m.data, m.width, m.height)
  const ga = new Uint8Array(m.width * m.height * 2)
  clean.forEach((x, i) => {
    ga[i * 2] = x
    ga[i * 2 + 1] = 255
  })
  return `data:image/png;base64,${writeGreyAlpha(m.width, m.height, ga).toString("base64")}`
}

function loadRegions(spec: NightRegions | undefined, manifest: NightManifest): RegionData | null {
  if (!spec) return null
  const v = manifest.views.find((x) => x.id === spec.view)
  const file = join(process.cwd(), "public", spec.url)
  if (!v || !existsSync(file)) return null
  try {
    return prepareRegions(JSON.parse(readFileSync(file, "utf8")) as RegionsFile, spec, v.bbox)
  } catch {
    return null
  }
}

/** The regions on a poster frame: outlines and fills by value (the callout is HTML beside it, so it stays ≥12 px). */
function PosterRegions({ view, data }: { view: NightView; data: RegionData }) {
  const [w, s, e, n] = view.bbox
  const sx = view.width / ((e - w) * REGION_UNIT)
  const sy = view.height / ((n - s) * REGION_UNIT)
  return (
    <g className="k-nl-rg" transform={`scale(${sx.toFixed(5)} ${sy.toFixed(5)})`}>
      {data.shapes.map((r, i) => (
        <path
          key={i}
          d={r.d}
          data-ranked={r.dim !== null ? "" : undefined}
          style={r.dim !== null ? { ["--rg" as string]: (Math.max(0, -r.dim) / data.maxDim).toFixed(3) } : undefined}
        />
      ))}
    </g>
  )
}

function Poster({ id, base, view, months, regions }: { id: string; base: string; view: NightView; months: string[]; regions: RegionData | null }) {
  const [r, g, b] = rampTables()
  const mask = maskImage(base, view)
  const period = (m: string) => (view.cadence === "annual" ? m.slice(0, 4) : m)
  const rg = regions && regions.view === view.id ? regions : null
  const frames = months
    .map((m) => ({ m, img: frameImage(base, view, period(m)), rg: rg && (!rg.months || rg.months.includes(m)) ? rg : null }))
    .filter((f) => f.img)
  const { width: w, height: h } = view
  const fid = `${id}-ramp`
  return (
    <div className="k-nl-frames" data-n={frames.length} style={{ ["--ar" as string]: `${w} / ${h}`, ["--arn" as string]: (w / h).toFixed(4) }}>
      {frames.map((f, i) => (
        <figure key={f.m} className="k-nl-frame">
          <div className="k-nl-frame-art">
            <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
              {i === 0 ? (
                <defs>
                  <pattern id={`${id}-hatch`} width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                    <rect width="0.45" height="2.5" fill="var(--k-ink-2)" opacity="0.22" />
                  </pattern>
                  <filter id={fid} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
                    <feComponentTransfer in="SourceGraphic" result="lit">
                      <feFuncR type="table" tableValues={r} />
                      <feFuncG type="table" tableValues={g} />
                      <feFuncB type="table" tableValues={b} />
                    </feComponentTransfer>
                    <feComponentTransfer in="lit" result="hot">
                      <feFuncR type="gamma" amplitude="1" exponent="2.4" offset="0" />
                      <feFuncG type="gamma" amplitude="1" exponent="2.4" offset="0" />
                      <feFuncB type="gamma" amplitude="1" exponent="2.4" offset="0" />
                    </feComponentTransfer>
                    <feGaussianBlur in="hot" stdDeviation="1.2" result="g1" />
                    <feGaussianBlur in="hot" stdDeviation="4" result="g2" />
                    <feComposite in="g1" in2="lit" operator="arithmetic" k2="0.7" k3="1" result="a" />
                    <feComposite in="g2" in2="a" operator="arithmetic" k2="0.9" k3="1" />
                  </filter>
                  <filter id={`${id}-coast`} colorInterpolationFilters="sRGB">
                    <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 4 -1 0 -1 0" edgeMode="duplicate" preserveAlpha="true" />
                    <feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.42  0 0 0 0 0.52  0.5 0 0 0 0" />
                  </filter>
                </defs>
              ) : null}
              <rect width={w} height={h} fill="var(--k-paper)" />
              {f.img!.veil ? (
                <>
                  <mask id={`${id}-veil-${i}`}>
                    <image href={f.img!.veil} width={w} height={h} preserveAspectRatio="none" />
                  </mask>
                  <rect width={w} height={h} fill={`url(#${id}-hatch)`} mask={`url(#${id}-veil-${i})`} />
                </>
              ) : null}
              <image href={f.img!.src} width={w} height={h} filter={`url(#${fid})`} preserveAspectRatio="none" />
              {mask ? <image href={mask} width={w} height={h} filter={`url(#${id}-coast)`} preserveAspectRatio="none" /> : null}
              {f.rg ? <PosterRegions view={view} data={f.rg} /> : null}
            </svg>
            {f.rg?.callout ? (
              <span
                className="k-nl-rg-callout k-nl-rg-poster"
                aria-hidden="true"
                style={{
                  left: `${((f.rg.callout.x / REGION_UNIT / (view.bbox[2] - view.bbox[0])) * 100).toFixed(2)}%`,
                  top: `${((f.rg.callout.y / REGION_UNIT / (view.bbox[3] - view.bbox[1])) * 100).toFixed(2)}%`,
                }}
              >
                <span>{f.rg.callout.text}</span>
              </span>
            ) : null}
          </div>
          {months.length > 1 ? <figcaption>{monthLabel(f.m)}</figcaption> : null}
        </figure>
      ))}
    </div>
  )
}

export function NightLights({
  id,
  base,
  places,
  start,
  poster,
  alt,
  intro = true,
  series = [],
  outages = [],
  outagesLabel = "Outages",
  regions,
}: NightLightsProps) {
  const manifest = loadManifest(base)
  if (!manifest)
    return (
      <div className="k-nl k-nl-empty">
        <p>No frames yet: {base}frames.json is missing (FRAMES.md).</p>
      </div>
    )
  const pv = manifest.views.find((v) => v.id === (poster?.view ?? start.view)) ?? manifest.views[0]
  // the client needs no per-frame valid shares, only whether each month was seen clearly (≥ half the view)
  const clearOf = (v: NightView) =>
    manifest.months.map((m) => {
      const k = v.periods.indexOf(v.cadence === "annual" ? m.slice(0, 4) : m)
      const share = k >= 0 ? v.valid?.[k] : undefined
      return share === undefined || share >= 0.5
    })
  const slim: NightManifest = { ...manifest, views: manifest.views.map((v) => ({ ...v, valid: undefined, clear: clearOf(v) })) }
  const rdata = loadRegions(regions, manifest)
  return (
    <NightStage
      id={id}
      base={base}
      manifest={slim}
      places={places}
      start={start}
      intro={intro}
      series={series}
      outages={outages}
      outagesLabel={outagesLabel}
      alt={alt}
      regions={regions ? { spec: regions, data: rdata } : undefined}
      poster={<Poster id={id} base={base} view={pv} months={poster?.months ?? [start.month]} regions={rdata} />}
    />
  )
}

/** The ramp's stops, for docs. */
export const nightRamp = night
