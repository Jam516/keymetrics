/*
 * kit/maps/night-lights: shared types (server, island and engine).
 * The frame files follow the contract in
 * projects/accra-after-dark/analysis/FRAMES.md (any project can feed the map
 * frames in that shape).
 */

/** One atlas PNG: frames row-major, `cols` per row, frame `first + k` at (k % cols, k / cols). */
export type NightAtlas = { file: string; first: number; count: number; cols: number }

/** One view in frames.json: a bbox, its grid, its periods and the atlases holding them. */
export type NightView = {
  id: string
  label: string
  cadence: "monthly" | "annual"
  /** "YYYY-MM" (monthly) or "YYYY" (annual), oldest first. */
  periods: string[]
  /** [west, south, east, north] in degrees. */
  bbox: [number, number, number, number]
  width: number
  height: number
  atlases: NightAtlas[]
  /** Land mask PNG (255 land, 0 water), width × height. */
  mask?: string
  valid?: number[]
}

/** frames.json (FRAMES.md). */
export type NightManifest = {
  version: number
  product?: string
  encoding: { scale: "log10"; floor: number; ceil: number; zero: number; nodata: number }
  /** The page's timeline, "YYYY-MM", oldest first. */
  months: string[]
  views: NightView[]
}

/**
 * A camera stop and map label. `id` is a view id in frames.json: its bbox is
 * what the camera frames. `lon`/`lat` place the label (default: the bbox
 * centre); `label: false`-like behaviour: give `mapLabel: false` for the
 * wide view (the coast).
 */
export type NightPlace = {
  id: string
  /** Button text, e.g. "Accra" or "Coast". */
  label: string
  lon?: number
  lat?: number
  /** Draw a label on the map at lon/lat (default true; false for the wide view). */
  mapLabel?: boolean
}

/** An outage period on the timeline, inclusive months "YYYY-MM". */
export type NightOutage = {
  start: string
  end: string
  /** overnight: solid band; evening: outlined band (evening-only cuts); unknown: hatched. */
  kind: "overnight" | "evening" | "unknown"
  /** Short plain label, e.g. "Dumsor: 12 hours on, 24 off". Read out by screen readers and shown while the playhead is inside it. */
  label: string
}

/** A thin line under the timeline: a place's monthly light, aligned with `months` (null = no data). */
export type NightSeries = {
  /** The place (view id) it belongs to: shown while that place is in view. The first series is the default. */
  view: string
  /** Text before the line, e.g. "Accra's light". */
  label: string
  values: (number | null)[]
}

/** Serialisable props the client island receives from the server component. */
export type NightStageProps = {
  id: string
  /** URL folder of frames.json and the PNGs, ending in "/". */
  base: string
  manifest: NightManifest
  places: NightPlace[]
  start: { view: string; month: string }
  intro: boolean
  series: NightSeries[]
  outages: NightOutage[]
  /** Name of the outage row, e.g. "Ghana's outages". */
  outagesLabel: string
}
