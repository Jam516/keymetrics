import { feature } from "topojson-client"

import topo from "@/public/kit-data/maps/london-boroughs.topo.json"
import type { AreaFeature } from "@/kit/maps/geo"

/**
 * London borough boundaries for kit maps. The server imports the TopoJSON
 * (for the static SVG); the MapLibre island fetches the same file from `url`,
 * so the geometry never enters a JS bundle.
 * Built by kit/demo/scripts/london-boroughs.mjs: topology-preserving
 * simplification, 1e4 quantisation, 31 KB.
 */
export const londonBoroughs = {
  url: "/kit-data/maps/london-boroughs.topo.json",
  object: "boroughs",
  source:
    "ONS Open Geography Portal, Local Authority Districts (May 2026) Boundaries UK BGC",
  sourceUrl:
    "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_May_2026_Boundaries_UK_BGC/FeatureServer/0",
  retrieved: "2026-12-03",
  licence:
    "Open Government Licence v3.0. Contains OS data © Crown copyright and database right 2026",
} as const

type Topo = Parameters<typeof feature>[0]
const t = topo as unknown as Topo

export const londonBoroughFeatures = (
  feature(t, t.objects.boroughs) as unknown as { features: AreaFeature[] }
).features
