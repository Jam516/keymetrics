import { feature } from "topojson-client"

import { ChartFrame } from "@/kit/components/story"
import { Choropleth, ChoroplethKey } from "@/kit/maps/choropleth"
import type { AreaDatum, AreaFeature } from "@/kit/maps/geo"
import { MapStep, MapStory } from "@/kit/maps/map-story"
import type { StoryProps } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import areasJson from "./data/public/areas.json"
import topoJson from "./data/public/areas.topo.json"

/*
 * accra-after-dark (template "map-story", scaffolded by pnpm new).
 * A one-thing page (kit/project/story-shell.tsx): the short title
 * (project.json `title`, 2–4 words), the finding under it (`hook`, 1–3
 * plain sentences with the key number), then this one map,
 * then the Methodology button and dialog (methodology() below). Each map
 * step is a sentence or two, never a section of prose.
 * Every placeholder starts with the draft marker (DRAFT and a colon); pnpm
 * ship refuses while any is left.
 *
 * Data (build.py):
 * - data/public/areas.json: AreaDatum[] ({ name, label?, value }[]), one per area.
 * - data/public/areas.topo.json: simplified TopoJSON whose features carry
 *   { code, name, lp } (see kit/demo/scripts/london-boroughs.mjs). The server
 *   imports it for the static map; the MapLibre island fetches the same file
 *   from TOPO_URL (a public copy: public/ or R2), so geometry never enters
 *   a JS bundle.
 */

type Topo = Parameters<typeof feature>[0]
const areas = areasJson as AreaDatum[]
const topo = topoJson as unknown as Topo | null
// DRAFT: the TopoJSON object name and its public URL, e.g. "/trends-data/accra-after-dark/areas.topo.json".
const TOPO_OBJECT = "areas"
const TOPO_URL = ""
// DRAFT: class breaks, ascending (n breaks make n+1 classes, max 6), chosen from the data.
const thresholds: number[] = []

const fmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })
const format = (v: number) => fmt.format(v)

export default function Story({ project }: StoryProps) {
  const source = project.sources[0]
  if (!topo || !areas.length || !TOPO_URL || !thresholds.length)
    return (
      <ChartFrame
        subtitle={`DRAFT: measure, unit, ${source.period}`}
        alt="DRAFT: a text alternative that states the finding"
      >
        <p className="k-chart-note">
          DRAFT: no data yet. Run fetch.py, then build.py, to write
          data/public/areas.json and areas.topo.json; then set TOPO_URL and
          the thresholds.
        </p>
      </ChartFrame>
    )
  const features = (feature(topo, topo.objects[TOPO_OBJECT]) as unknown as { features: AreaFeature[] }).features
  const id = "accra-after-dark-map"
  return (
    <MapStory
      id={id}
      label="DRAFT: what the map shows"
      fallback={
        <Choropleth
          id={id}
          plateOnly
          features={features}
          data={areas}
          thresholds={thresholds}
          format={format}
          keyTitle="DRAFT: key title with unit"
        />
      }
      map={{
        dataUrl: TOPO_URL,
        object: TOPO_OBJECT,
        data: areas,
        thresholds,
        labels: [],
        highlight: [],
        param: "a",
        numberFormat: { maximumFractionDigits: 1 },
        unit: "",
        attribution: "DRAFT: boundary attribution",
      }}
    >
      <ChoroplethKey thresholds={thresholds} format={format} title="DRAFT: key title" />
      <MapStep title="DRAFT: step 1 states a finding">
        DRAFT: one or two sentences.
      </MapStep>
    </MapStory>
  )
}

/** The Methodology dialog: how it was measured and what it leaves out, in plain words. */
export function methodology(): MethodologyParts {
  return {
    method: <p>DRAFT: how the numbers were made, in two or three short paragraphs. Jargon goes here, explained.</p>,
    caveats: (
      <ul>
        <li>DRAFT: what the data cannot tell you.</li>
      </ul>
    ),
  }
}
