"use client"

import { clockTime, DEFAULT_TZ, fullTime, relativeTime, smartTime } from "@/kit/live/format"
import type { SnapshotStatus } from "@/kit/live/types"
import { useNow } from "@/kit/live/use-snapshot"

import "./live.css"

/**
 * Pulsing dot plus "Live · 3 min ago" (or "Updated 2 h ago" when stale or
 * offline). Server HTML shows the absolute time; the relative text takes over
 * after hydration and refreshes every minute. The full time is always in
 * <time dateTime> and its title.
 */
export function LivePulse({
  generatedAt,
  status,
  timeZone = DEFAULT_TZ,
}: {
  generatedAt: string
  status: SnapshotStatus
  timeZone?: string
}) {
  const now = useNow()
  const live = now !== null && status === "live"
  return (
    <span className="k-live-pulse" data-status={now === null ? "static" : status}>
      <span className="k-live-dot" aria-hidden="true" />
      <span>
        {live ? <b>Live</b> : "Updated"}
        {live ? " · " : " "}
        <time dateTime={generatedAt} title={fullTime(generatedAt, timeZone)}>
          {now === null ? clockTime(generatedAt, timeZone) : relativeTime(generatedAt, now)}
        </time>
      </span>
    </span>
  )
}

/**
 * Inline notice (never an overlay) when the data on screen isn't live: the
 * snapshot is older than the threshold, or polls are failing. It says which
 * moment the reader is looking at. Renders nothing while live, and nothing in
 * server HTML (the build can't know how old the page will be when read).
 */
export function StaleBanner({
  generatedAt,
  status,
  timeZone = DEFAULT_TZ,
}: {
  generatedAt: string
  status: SnapshotStatus
  timeZone?: string
}) {
  const now = useNow()
  const show = now !== null && status !== "live"
  return (
    <div className="k-live-banner-slot" role="status" aria-live="polite">
      {show ? (
        <p className="k-live-banner" data-status={status}>
          <b>
            Showing data from{" "}
            <time dateTime={generatedAt} title={fullTime(generatedAt, timeZone)}>
              {smartTime(generatedAt, now, timeZone)}
            </time>{" "}
            ({relativeTime(generatedAt, now)}); live updates paused.
          </b>{" "}
          {status === "offline"
            ? "We can't reach the data feed right now and will keep retrying."
            : "The feed hasn't published a newer snapshot yet; this page checks again automatically."}
        </p>
      ) : null}
    </div>
  )
}
