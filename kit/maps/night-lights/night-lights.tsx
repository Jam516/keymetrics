import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { night, nightAt } from "@/kit/palettes"
import { monthLabel } from "@/kit/maps/night-lights/format"
import { loadManifest, posterSrc } from "@/kit/maps/night-lights/poster"
import { prepareRegions, type RegionsFile } from "@/kit/maps/night-lights/regions"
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
 *   - a static frame per poster month: one small RGB PNG served as a file
 *     (poster.ts and the /trends/<slug>/night/<file> route; never a data
 *     URL in the HTML), split by SVG filters into the light through the
 *     kit's one night ramp (kit/palettes.ts) with a glow, a coastline from
 *     the land mask, and a faint hatch where the month has no data ("no
 *     clear view"; never filled, and no coarser layer at city zoom): the
 *     LCP element;
 *   - `regions` (optional): the hidden list of districts for screen
 *     readers; the outlines are fetched by the island (regions.ts);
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

/**
 * The district list and the callout, read on the server for screen readers
 * (the hidden list is in the HTML). The outlines themselves are not sent:
 * the island fetches the file when the map loads, so the page carries no
 * path data (it would sit in the HTML and again in the RSC payload).
 */
function loadRegions(spec: NightRegions | undefined, manifest: NightManifest): RegionData | null {
  if (!spec) return null
  const v = manifest.views.find((x) => x.id === spec.view)
  const file = join(process.cwd(), "public", spec.url)
  if (!v || !existsSync(file)) return null
  try {
    return { ...prepareRegions(JSON.parse(readFileSync(file, "utf8")) as RegionsFile, spec, v.bbox), shapes: [] }
  } catch {
    return null
  }
}

/**
 * The static frame(s): one RGB PNG per month (poster.ts: R light, G veil,
 * B land), served as a file, split by SVG filters into the lit frame through
 * the night ramp with its glow, the hatch where the month has no data, and
 * the coastline. The same URL three times is one request.
 */
function Poster({ id, base, view, months }: { id: string; base: string; view: NightView; months: string[] }) {
  const [r, g, b] = rampTables()
  const frames = months.map((m) => ({ m, src: posterSrc(base, view.id, m) })).filter((f) => f.src)
  const { width: w, height: h } = view
  const fid = `${id}-ramp`
  return (
    <div className="k-nl-frames" data-n={frames.length} style={{ ["--ar" as string]: `${w} / ${h}`, ["--arn" as string]: (w / h).toFixed(4) }}>
      {frames.map((f, i) => (
        <figure key={f.m} className="k-nl-frame">
          <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            {i === 0 ? (
              <defs>
                <pattern id={`${id}-hatch`} width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <rect width="0.45" height="2.5" fill="var(--k-ink-2)" opacity="0.22" />
                </pattern>
                {/* G (the veil) as luminance: the hatch's mask */}
                <filter id={`${id}-veil`} colorInterpolationFilters="sRGB">
                  <feColorMatrix type="matrix" values="0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 0 1" />
                </filter>
                <filter id={fid} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
                  {/* R (the light) as grey, transparent where the month has no data (alpha = 1 − G) */}
                  <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 -1 0 0 1" result="src" />
                  <feComponentTransfer in="src" result="lit">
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
                {/* B (the land mask): its edge is the coastline */}
                <filter id={`${id}-coast`} colorInterpolationFilters="sRGB">
                  <feColorMatrix type="matrix" values="0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 0 1" />
                  <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 4 -1 0 -1 0" edgeMode="duplicate" preserveAlpha="true" />
                  <feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.42  0 0 0 0 0.52  0.5 0 0 0 0" />
                </filter>
              </defs>
            ) : null}
            <rect width={w} height={h} fill="var(--k-paper)" />
            <mask id={`${id}-veil-${i}`}>
              <image href={f.src!} width={w} height={h} filter={`url(#${id}-veil)`} preserveAspectRatio="none" />
            </mask>
            <rect width={w} height={h} fill={`url(#${id}-hatch)`} mask={`url(#${id}-veil-${i})`} />
            <image href={f.src!} width={w} height={h} filter={`url(#${fid})`} preserveAspectRatio="none" />
            {view.mask ? <image href={f.src!} width={w} height={h} filter={`url(#${id}-coast)`} preserveAspectRatio="none" /> : null}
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
  regions,
}: NightLightsProps) {
  const manifest = loadManifest(base)?.m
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
      poster={<Poster id={id} base={base} view={pv} months={poster?.months ?? [start.month]} />}
    />
  )
}

/** The ramp's stops, for docs. */
export const nightRamp = night
