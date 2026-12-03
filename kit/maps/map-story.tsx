import type { ReactNode } from "react"

import { MapIsland } from "@/kit/maps/map-island"
import type { LiveMapProps } from "@/kit/maps/live-map"

import "./maps.css"

/*
 * MapStory template: a full-bleed map with the story beside it.
 * - Desktop (≥768px): the panel floats over the map's left edge.
 * - Mobile: the panel is a bottom sheet that snaps between "peek" and "open"
 *   with CSS scroll-snap (no JS). The map stays touchable above it.
 * - Server HTML shows `fallback` (a <Choropleth plateOnly>) in the map's
 *   place, so it works with JS off; the MapLibre island swaps in on load.
 * - Put a <Lookup chartId={id} param={map.param}> and/or <MapStep>s in the panel.
 */
export function MapStory({
  id,
  label,
  fallback,
  map,
  children,
}: {
  /** Shared with the fallback Choropleth's id and the Lookup's chartId. */
  id: string
  /** Accessible name for the whole map region. */
  label: string
  /** Static map for the server render: <Choropleth plateOnly id={id} …/>. */
  fallback: ReactNode
  /** Serialisable props for the live map (see LiveMapProps). */
  map: Omit<LiveMapProps, "id">
  /** Panel content: story steps, a Lookup, a key. */
  children: ReactNode
}) {
  return (
    <section className="k-mapstory" data-map={id} aria-label={label}>
      <div className="k-mapstory-stage">
        <div className="k-mapstory-fallback">{fallback}</div>
        <MapIsland id={id} {...map} />
      </div>
      <div className="k-mapstory-sheet">
        <div className="k-mapstory-panel">
          <span className="k-mapstory-grip" aria-hidden="true" />
          {children}
        </div>
      </div>
    </section>
  )
}

/**
 * One story step in the MapStory panel. With `focus`, a "Show on map" button
 * (visible once the live map has loaded) fits the map to those areas.
 */
export function MapStep({
  title,
  focus,
  children,
}: {
  title: string
  /** Area names to fit and outline when the reader asks. */
  focus?: string[]
  children: ReactNode
}) {
  return (
    <section className="k-mapstory-step">
      <h3>{title}</h3>
      <div className="k-mapstory-step-body">{children}</div>
      {focus?.length ? (
        <button
          type="button"
          className="k-mapstory-show"
          data-focus={focus.join("|")}
          aria-pressed="false"
        >
          Show on map
        </button>
      ) : null}
    </section>
  )
}
