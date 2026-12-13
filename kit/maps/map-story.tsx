import type { ReactNode } from "react"

import { MapIsland } from "@/kit/maps/map-island"
import { monthLabel } from "@/kit/maps/night-lights/format"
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
 * - Or give `stage` instead of `fallback` + `map`: any full-bleed map that
 *   renders its own server fallback, e.g. <NightLights> (kit/maps/night-lights).
 *   Its MapSteps take `view` and/or `month` instead of `focus`.
 * - The steps scroll when the story is taller than the map. `source` ends
 *   the panel with the keymetrics.world credit; on desktop it sits below the
 *   scrolling steps (never over them), so the citation stays on screen
 *   however long the story.
 */
export function MapStory({
  id,
  label,
  fallback,
  map,
  stage,
  source,
  children,
}: {
  /** Shared with the fallback Choropleth's id and the Lookup's chartId. */
  id: string
  /** Accessible name for the whole map region. */
  label: string
  /** Static map for the server render: <Choropleth plateOnly id={id} …/>. */
  fallback?: ReactNode
  /** Serialisable props for the live map (see LiveMapProps). */
  map?: Omit<LiveMapProps, "id">
  /** Instead of fallback + map: a whole stage, e.g. <NightLights id={id} …/>. */
  stage?: ReactNode
  /** Source line, pinned to the foot of the panel, e.g. "ONS, … Boundaries: …". */
  source?: ReactNode
  /** Panel content: story steps, a Lookup, a key. */
  children: ReactNode
}) {
  return (
    <section className="k-mapstory" data-map={id} aria-label={label}>
      <div className="k-mapstory-stage">
        {stage ?? (
          <>
            <div className="k-mapstory-fallback">{fallback}</div>
            {map ? <MapIsland id={id} {...map} /> : null}
          </>
        )}
      </div>
      <div className="k-mapstory-sheet">
        <div className="k-mapstory-panel">
          <span className="k-mapstory-grip" aria-hidden="true" />
          <div className="k-mapstory-steps">{children}</div>
          {source ? (
            <footer className="k-mapstory-foot">
              <span>Source: {source}</span>{" "}
              <span className="k-wordmark">keymetrics.world · @0xKofi</span>
            </footer>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * One story step in the MapStory panel. With `focus`, a "Show on map" button
 * (visible once the live map has loaded) fits the map to those areas. On a
 * NightLights stage, `view` (a place id) and/or `month` ("YYYY-MM") make the
 * button fly the camera there and set the timeline ("Show March 2015").
 */
export function MapStep({
  title,
  focus,
  view,
  month,
  children,
}: {
  title: string
  /** Area names to fit and outline when the reader asks. */
  focus?: string[]
  /** NightLights: the place (view id) to fly to. */
  view?: string
  /** NightLights: the month to show, "YYYY-MM". */
  month?: string
  children: ReactNode
}) {
  return (
    <section className="k-mapstory-step">
      <h3>{title}</h3>
      <div className="k-mapstory-step-body">{children}</div>
      {view || month ? (
        <button
          type="button"
          className="k-mapstory-show"
          data-nl-view={view}
          data-nl-month={month}
          aria-pressed="false"
        >
          {month ? `Show ${monthLabel(month)}` : "Show on map"}
        </button>
      ) : focus?.length ? (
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
