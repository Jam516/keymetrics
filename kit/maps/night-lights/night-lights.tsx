import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { night, nightAt } from "@/kit/palettes"
import { cleanMask } from "@/kit/maps/night-lights/mask"
import { readGrey, writeGreyAlpha } from "@/kit/maps/night-lights/png"
import { monthLabel } from "@/kit/maps/night-lights/format"
import { NightStage } from "@/kit/maps/night-lights/stage"
import type { NightManifest, NightOutage, NightPlace, NightSeries, NightView } from "@/kit/maps/night-lights/types"

import "./night-lights.css"

/*
 * NightLights: a GPU night-light time-series map (NASA Black Marble style),
 * the `stage` of a MapStory. Server component.
 *
 * Reads frames.json and the PNG atlases (contract:
 * projects/accra-after-dark/analysis/FRAMES.md) from public/ at render time
 * and sends, with zero JS needed:
 *   - a static frame per poster month: the frame cut from its atlas,
 *     re-encoded as a small grey+alpha PNG (no-data transparent over a faint
 *     hatch, never filled), coloured by an SVG feComponentTransfer table that
 *     samples the kit's one night ramp (kit/palettes.ts), with an SVG glow and
 *     a coastline from the land mask: the LCP element, a few KB per month;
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

/** One frame of a view as a data-URI PNG: grey = value, alpha 0 where there is no data. */
function frameImage(base: string, v: NightView, period: string) {
  const k = v.periods.indexOf(period)
  if (k < 0) return null
  const atlas = v.atlases.find((a) => k >= a.first && k < a.first + a.count)
  if (!atlas) return null
  const file = join(process.cwd(), "public", base, atlas.file)
  if (!existsSync(file)) return null
  const img = readGrey(readFileSync(file))
  const j = k - atlas.first
  const ox = (j % atlas.cols) * v.width
  const oy = Math.floor(j / atlas.cols) * v.height
  const ga = new Uint8Array(v.width * v.height * 2)
  for (let y = 0; y < v.height; y++)
    for (let x = 0; x < v.width; x++) {
      const val = img.data[(oy + y) * img.width + ox + x]
      const o = (y * v.width + x) * 2
      ga[o] = val === 255 ? 0 : val
      ga[o + 1] = val === 255 ? 0 : 255
    }
  return `data:image/png;base64,${writeGreyAlpha(v.width, v.height, ga).toString("base64")}`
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

function Poster({ id, base, view, months }: { id: string; base: string; view: NightView; months: string[] }) {
  const [r, g, b] = rampTables()
  const mask = maskImage(base, view)
  const period = (m: string) => (view.cadence === "annual" ? m.slice(0, 4) : m)
  const frames = months.map((m) => ({ m, src: frameImage(base, view, period(m)) })).filter((f) => f.src)
  const { width: w, height: h } = view
  const fid = `${id}-ramp`
  return (
    <div className="k-nl-frames" data-n={frames.length} style={{ ["--ar" as string]: `${w} / ${h}`, ["--arn" as string]: (w / h).toFixed(4) }}>
      {frames.map((f, i) => (
        <figure key={f.m} className="k-nl-frame">
          <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            {i === 0 ? (
              <defs>
                <pattern id={`${id}-hatch`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="3" height="3" fill="var(--k-paper)" />
                  <rect width="0.5" height="3" fill="var(--k-grey)" />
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
            <rect width={w} height={h} fill={`url(#${id}-hatch)`} />
            <image href={f.src!} width={w} height={h} filter={`url(#${fid})`} preserveAspectRatio="none" />
            {mask ? <image href={mask} width={w} height={h} filter={`url(#${id}-coast)`} preserveAspectRatio="none" /> : null}
          </svg>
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
}: NightLightsProps) {
  const manifest = loadManifest(base)
  if (!manifest)
    return (
      <div className="k-nl k-nl-empty">
        <p>No frames yet: {base}frames.json is missing (FRAMES.md).</p>
      </div>
    )
  const pv = manifest.views.find((v) => v.id === (poster?.view ?? start.view)) ?? manifest.views[0]
  // the client needs no per-frame valid shares: keep the payload small
  const slim: NightManifest = { ...manifest, views: manifest.views.map((v) => ({ ...v, valid: undefined })) }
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
      poster={<Poster id={id} base={base} view={pv} months={poster?.months ?? [start.month]} />}
    />
  )
}

/** The ramp's stops, for docs. */
export const nightRamp = night
