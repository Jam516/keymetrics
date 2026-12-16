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
  /** Per period: the share of the view's pixels with a fresh view (0..1). Server only (the client gets `clear`). */
  valid?: number[]
  /** Per month of the timeline (aligned with `months`): at least half the view was seen clearly. Set by the server for the client. */
  clear?: boolean[]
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
  /**
   * What the place was expected to be each month (same units, aligned with
   * `months`; null where there is no expectation). Drawn as a dashed ink-2
   * line; months where `values` falls below it are shaded in the accent.
   */
  expected?: (number | null)[]
  /** Direct label for the expected line, e.g. "expected from its growth and seasons". */
  expectedLabel?: string
  /** One annotation on the line at `month` ("YYYY-MM"), e.g. "July 2015: 27% below July 2014". */
  note?: { month: string; text: string }
}

/**
 * Areas drawn over one view (district outlines, filled by a value). The file
 * at `url` (under public/) is a GeoJSON FeatureCollection in lon/lat whose
 * features carry `{ name, dim, urban }`: `dim` a % change (negative = dimmer,
 * null = not ranked). Its top-level `labelFeature` names the feature to label.
 */
export type NightRegions = {
  url: string
  /** The view (id) they belong to: shown only while it is in view. */
  view: string
  /**
   * Show only in these months ("YYYY-MM"). Ignored when any MapStep has
   * `regions`: then the overlay shows only while such a step is current
   * (the right default when the value is not the month's).
   */
  months?: string[]
  /** How `dim` reads: "pct" → "−33%". */
  format?: "pct"
  /** What the values are, for screen readers, e.g. "Change in light by district, July 2015 against July 2014". */
  label?: string
  /** Shown under the map's callout, the fill's key: short, e.g. "2015 vs the average of 2014 and 2016". */
  caption?: string
}

/** One area, projected for drawing: `d` is an SVG path in the view's local units (REGION_UNIT per degree, from its north-west corner). */
export type RegionShape = { name: string; dim: number | null; urban: boolean; d: string }
/** Regions ready to draw: the shapes, the labelled one's anchor (local units) and its text. */
export type RegionData = {
  view: string
  months?: string[]
  label: string
  caption?: string
  shapes: RegionShape[]
  /** Ranked areas, dimmest first: what screen readers hear. */
  list: { name: string; value: string }[]
  /** The direct label on the map. */
  callout: { x: number; y: number; text: string } | null
  /** The largest |dim| among ranked areas (fills scale to it). */
  maxDim: number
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
  /** District overlay: the server sends the list and callout (no shapes); the island fetches `url` for the outlines. */
  regions?: { spec: NightRegions; data: RegionData | null }
}
