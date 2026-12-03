"use client"

import { LivePulse, StaleBanner } from "@/kit/live/status"
import type { LiveSnapshot } from "@/kit/live/types"
import { useSnapshot } from "@/kit/live/use-snapshot"

/**
 * Docs-only: one polling hook driving LivePulse and StaleBanner, plus a
 * readout of the hook's state, so /kit/live can show live, stale and offline
 * behaviour with the real carbon snapshot.
 */
export function LiveStatusDemo({
  url,
  initial,
  staleAfter,
  interval,
  retryBase,
  maxBackoff,
}: {
  url: string
  initial: LiveSnapshot
  staleAfter?: number
  interval?: number
  retryBase?: number
  maxBackoff?: number
}) {
  const s = useSnapshot(url, { initial, staleAfter, interval, retryBase, maxBackoff })
  return (
    <div className="d-live-demo" data-status={s.status} data-failures={s.failures}>
      <LivePulse generatedAt={s.generatedAt} status={s.status} />
      <StaleBanner generatedAt={s.generatedAt} status={s.status} />
      <p className="d-live-readout">
        <code>
          status: {s.now === null ? "(server render)" : s.status} · failures:{" "}
          {s.failures} · value: {s.data.current.value} {s.data.current.unit}
        </code>
      </p>
    </div>
  )
}
