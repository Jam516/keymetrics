"use client"

import { useEffect, useState, useSyncExternalStore } from "react"

import type { SnapshotStatus } from "@/kit/live/types"

/*
 * The wall clock, rounded to the minute, shared by every live component.
 * On the server and during hydration it is null, so static HTML never
 * depends on the build machine's clock (no hydration mismatch); components
 * fall back to absolute times there.
 */
const MINUTE = 60_000
let minute = 0
const listeners = new Set<() => void>()
let clock: ReturnType<typeof setInterval> | undefined

function tickClock() {
  const m = Math.floor(Date.now() / MINUTE) * MINUTE
  if (m !== minute) {
    minute = m
    listeners.forEach((l) => l())
  }
}

function subscribeClock(cb: () => void) {
  listeners.add(cb)
  if (!clock) clock = setInterval(tickClock, 5_000)
  return () => {
    listeners.delete(cb)
    if (!listeners.size && clock) {
      clearInterval(clock)
      clock = undefined
    }
  }
}

/** Current time rounded to the minute; null on the server. Re-renders once a minute. */
export function useNow(): number | null {
  return useSyncExternalStore(
    subscribeClock,
    () => {
      if (!minute) tickClock()
      return minute
    },
    () => null
  )
}

export type SnapshotOptions<T> = {
  /** Snapshot baked in at build time. Rendered first, kept on any failure. */
  initial: T
  /** Poll interval while healthy, ms. Default 60 s. */
  interval?: number
  /** Older than this (ms since generatedAt) counts as stale. Default 15 min. */
  staleAfter?: number
  /** First retry after a failure, ms; doubles each failure. Default 5 s. */
  retryBase?: number
  /** Backoff cap, ms. Default 5 min. */
  maxBackoff?: number
}

export type SnapshotResult<T> = {
  data: T
  generatedAt: string
  /** live: fresh and polling; stale: older than staleAfter; offline: polls failing. */
  status: SnapshotStatus
  /** Consecutive failed polls (0 when healthy). */
  failures: number
  /** Minute-rounded clock; null until hydrated. */
  now: number | null
}

/**
 * Polls a static snapshot file, once on mount and then, while healthy, every `interval` (±10% jitter).
 * Failing: exponential backoff from `retryBase` with jitter, capped at
 * `maxBackoff`. Pauses while the tab is hidden and resumes on return or when
 * the browser comes back online. Skips re-renders when the file hasn't
 * changed: a 304 on its ETag, or an identical `generatedAt`.
 */
export function useSnapshot<T extends { generatedAt: string }>(
  url: string,
  {
    initial,
    interval = 60_000,
    staleAfter = 15 * MINUTE,
    retryBase = 5_000,
    maxBackoff = 5 * MINUTE,
  }: SnapshotOptions<T>
): SnapshotResult<T> {
  const [data, setData] = useState(initial)
  const [failures, setFailures] = useState(0)
  const now = useNow()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let controller: AbortController | undefined
    let fails = 0
    let etag: string | null = null
    let seen = initial.generatedAt
    let dueAt = Date.now()

    const delay = () =>
      fails === 0
        ? jitter(interval, 0.1)
        : // "equal jitter": half fixed, half random, so retries spread out
          Math.min(maxBackoff, retryBase * 2 ** (fails - 1)) *
          (0.5 + Math.random() * 0.5)

    const schedule = (ms: number) => {
      clearTimeout(timer)
      dueAt = Date.now() + ms
      if (document.visibilityState === "visible") timer = setTimeout(poll, ms)
    }

    async function poll() {
      controller?.abort()
      controller = new AbortController()
      try {
        const res = await fetch(url, {
          cache: "no-store",
          headers: etag ? { "If-None-Match": etag } : undefined,
          signal: controller.signal,
        })
        if (res.status !== 304) {
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const next = (await res.json()) as T
          if (typeof next?.generatedAt !== "string") throw new Error("bad snapshot")
          etag = res.headers.get("etag")
          // Only a newer snapshot replaces what's on screen.
          if (
            next.generatedAt !== seen &&
            Date.parse(next.generatedAt) >= Date.parse(seen)
          ) {
            seen = next.generatedAt
            setData(next)
          }
        }
        if (fails) setFailures((fails = 0))
      } catch (err) {
        if ((err as Error).name === "AbortError") return
        setFailures(++fails)
      }
      schedule(delay())
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        // Resume where the schedule left off; never skip a pending backoff.
        clearTimeout(timer)
        timer = setTimeout(poll, Math.max(0, dueAt - Date.now()))
      } else {
        clearTimeout(timer)
        controller?.abort()
      }
    }
    const onOnline = () => {
      clearTimeout(timer)
      poll()
    }

    // Check once on mount: the build-time snapshot is usually older than the file.
    schedule(0)
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("online", onOnline)
    return () => {
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("online", onOnline)
    }
    // `initial` is only the seed; a new object each render must not restart polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, interval, retryBase, maxBackoff])

  const age = now === null ? 0 : now - Date.parse(data.generatedAt)
  const status: SnapshotStatus =
    failures > 0 ? "offline" : age > staleAfter ? "stale" : "live"

  return { data, generatedAt: data.generatedAt, status, failures, now }
}

function jitter(ms: number, spread: number) {
  return ms * (1 - spread + Math.random() * spread * 2)
}
