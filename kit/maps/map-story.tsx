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
 *   Its MapSteps take `view`, `month` and/or `play` instead of `focus`, and
 *   follow the timeline: the step whose month the playhead is on (or last
 *   passed) gets aria-current and an accent title.
 * - The site's sticky header (--k-site-header-h, kit/site.css) can sit over
 *   the top of the map: the sheet, the controls and the camera start below it.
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
          {/* focusable: the steps scroll, and their buttons are hidden until the map is live (keyboard scrolling, axe) */}
          <div className="k-mapstory-steps" role="region" aria-label="Map panel" tabIndex={0}>
            {children}
          </div>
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
 * button fly the camera there and set the timeline ("Show March 2015");
 * `play` ("YYYY-MM:YYYY-MM") plays that stretch instead ("Play 2012–2025",
 * about 120 ms a month; a cut to its end under reduced motion).
 */
export function MapStep({
  title,
  focus,
  view,
  month,
  play,
  regions,
  showLabel,
  children,
}: {
  title: string
  /** Area names to fit and outline when the reader asks. */
  focus?: string[]
  /** NightLights: the place (view id) to fly to. */
  view?: string
  /** NightLights: the month to show, "YYYY-MM". */
  month?: string
  /** NightLights: play this stretch of the timeline, "YYYY-MM:YYYY-MM" (oldest first). */
  play?: string
  /** NightLights: show its district overlay while this step is current (and only then). */
  regions?: boolean
  /** The button's text, e.g. "Show 2015" (default "Show July 2015", "Play 2012–2025" or "Show on map"). */
  showLabel?: string
  children: ReactNode
}) {
  const range = play?.split(":")
  const ranged = range?.length === 2 && /^\d{4}-\d{2}$/.test(range[0]) && /^\d{4}-\d{2}$/.test(range[1]) ? range : null
  // the month the step stands for on the timeline: its own, else where its play ends
  const at = month ?? ranged?.[1]
  return (
    <section className="k-mapstory-step" data-nl-at={at} data-nl-step-view={view} data-nl-regions={regions ? "" : undefined}>
      <h3>{title}</h3>
      <div className="k-mapstory-step-body">{children}</div>
      {view || month || ranged ? (
        <button
          type="button"
          className="k-mapstory-show"
          data-nl-view={view}
          data-nl-month={ranged ? undefined : month}
          data-nl-play={ranged ? ranged.join(":") : undefined}
          aria-pressed="false"
        >
          {showLabel ??
            (ranged
              ? `Play ${ranged[0].slice(0, 4)}\u2013${ranged[1].slice(0, 4)}`
              : month
                ? `Show ${monthLabel(month)}`
                : "Show on map")}
        </button>
      ) : focus?.length ? (
        <button
          type="button"
          className="k-mapstory-show"
          data-focus={focus.join("|")}
          aria-pressed="false"
        >
          {showLabel ?? "Show on map"}
        </button>
      ) : null}
    </section>
  )
}
