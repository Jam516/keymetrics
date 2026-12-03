"use client"

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react"

import { formatNum, type NumFormat } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/*
 * BarChartRace island. Horizontal bars ranked by value, one period at a time.
 * Rows are positioned by rank with transforms only (translateY for the rank,
 * scaleX for the bar, translateX for the value), so a reorder is a 200 ms
 * FLIP-style glide on the compositor. The server HTML is the final period as
 * a static ranked chart. It autoplays once, from the first period, when it
 * scrolls into view, unless it is already on screen at load or the reader
 * prefers reduced motion; then the reader steps with the scrubber.
 *
 * When the highlight ranks below the cut it is pinned under a dashed gap
 * marker, with the row ranked directly above it, so a title can say
 * "just behind X" and X is on screen.
 */

export type RaceFrame = {
  label: string
  rows: { name: string; value: number }[]
}

const noop = () => () => {}

export function BarChartRace({
  frames,
  highlight,
  top = 10,
  labels = {},
  missingNote,
  holdMs = 1100,
  ...format
}: NumFormat & {
  frames: RaceFrame[]
  /** The one entity drawn in the accent. If it ranks below `top`, it gets a pinned row, with its neighbour above. */
  highlight: string
  /** Rows shown. Default 10. */
  top?: number
  /** Short display names, e.g. { "United Kingdom": "UK" }. */
  labels?: Record<string, string>
  /** Shown in the pinned row when the highlight has no value for a period. */
  missingNote?: string
  /** Milliseconds each period holds while playing. Default 1100. */
  holdMs?: number
}) {
  const last = frames.length - 1
  const [index, setIndex] = useState(last)
  const [playing, setPlaying] = useState(false)
  const live = useSyncExternalStore(noop, () => true, () => false)
  const root = useRef<HTMLDivElement>(null)

  // Advance while playing; stop on the last period.
  useEffect(() => {
    if (!playing) return
    if (index >= last) {
      const t = setTimeout(() => setPlaying(false), 0)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), holdMs)
    return () => clearTimeout(t)
  }, [playing, index, last, holdMs])

  // Autoplay once on first scroll into view.
  useEffect(() => {
    const el = root.current
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let first = true
    const io = new IntersectionObserver(
      ([entry]) => {
        if (first) {
          first = false
          if (entry.isIntersecting) io.disconnect()
          else setIndex(0) // off screen: wait at the start
          return
        }
        if (!entry.isIntersecting) return
        io.disconnect()
        setPlaying(true)
      },
      { threshold: 0.5 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const frame = frames[index]
  const ranked = [...frame.rows].sort((a, b) => b.value - a.value)
  const rank = new Map(ranked.map((r, i) => [r.name, i]))
  const value = new Map(ranked.map((r) => [r.name, r.value]))
  const scale = (ranked[0]?.value ?? 1) * 1.3
  const hiRank = rank.get(highlight)
  const pinned = hiRank == null || hiRank >= top
  // the row ranked directly above a pinned highlight, when it is below the cut
  const neighbourOf = (f: RaceFrame) => {
    const r = [...f.rows].sort((a, b) => b.value - a.value)
    const i = r.findIndex((x) => x.name === highlight)
    return i > top ? r[i - 1].name : undefined
  }
  const neighbour = neighbourOf(frame)
  // slots: 0..top-1 the leaders, top the neighbour, top+1 the highlight
  const pinSlot = neighbour ? top + 1 : top

  // Every entity that ever shows: stable DOM order, so rows glide, not remount.
  const names = [
    ...new Set(
      frames.flatMap((f) =>
        [...f.rows]
          .sort((a, b) => b.value - a.value)
          .slice(0, top)
          .map((r) => r.name)
      )
    ),
  ]
  for (const f of frames) {
    const n = neighbourOf(f)
    if (n && !names.includes(n)) names.push(n)
  }
  if (!names.includes(highlight)) names.push(highlight)

  const visible = ranked.slice(0, top)
  const fmt = (v: number) => formatNum(v, format)

  const toggle = () => {
    if (playing) return setPlaying(false)
    if (index >= last) setIndex(0)
    setPlaying(true)
  }

  return (
    <div
      ref={root}
      className="k-numbers-race"
      style={{ "--rows": top + 2, "--pin": pinSlot } as CSSProperties}
    >
      <div className="k-numbers-race-head">
        <button
          type="button"
          className="k-numbers-race-play"
          onClick={toggle}
          disabled={!live}
          aria-label={playing ? "Pause" : "Play"}
        >
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
          {playing ? "Pause" : index >= last ? "Replay" : "Play"}
        </button>
        <p className="k-numbers-race-period" aria-live={playing ? "off" : "polite"}>
          {frame.label}
        </p>
      </div>

      <ol className="k-sr">
        {visible.map((r, i) => (
          <li key={r.name}>
            {i + 1}. {r.name}: {fmt(r.value)}
          </li>
        ))}
        {neighbour ? (
          <li>
            {hiRank!}. {neighbour}: {fmt(value.get(neighbour)!)}
          </li>
        ) : null}
        {pinned && hiRank != null ? (
          <li>
            {hiRank + 1}. {highlight}: {fmt(value.get(highlight)!)}
          </li>
        ) : null}
      </ol>

      <div className="k-numbers-race-rows" aria-hidden="true">
        {pinned ? <span className="k-numbers-race-pinrule" /> : null}
        {names.map((name) => {
          const r = rank.get(name)
          const v = value.get(name)
          const isHi = name === highlight
          const isNb = name === neighbour
          const shown = r != null && (r < top || isHi || isNb)
          // Off rows wait below the clipped area. On the way there they pass
          // the pinned row's slot, so they fade out fast and the pinned row
          // sits above them on a solid background (numbers.css).
          const slot = isHi && pinned ? pinSlot : isNb ? top : shown ? r! : top + 2
          const w = v == null ? 0 : v / scale
          return (
            <div
              key={name}
              className="k-numbers-race-row"
              data-hi={isHi ? "" : undefined}
              data-off={shown ? undefined : ""}
              data-pinned={(isHi && pinned) || isNb ? "" : undefined}
              style={{ "--slot": slot, "--w": w } as CSSProperties}
            >
              <span className="k-numbers-race-rank">{r == null ? "" : r + 1}</span>
              <span className="k-numbers-race-name">{labels[name] ?? name}</span>
              <span className="k-numbers-race-track">
                <span className="k-numbers-race-bar" />
                <span className="k-numbers-race-at">
                  <span className="k-numbers-race-val">{v == null ? "" : fmt(v)}</span>
                </span>
              </span>
            </div>
          )
        })}
        {pinned && hiRank == null && missingNote ? (
          <p className="k-numbers-race-missing">{missingNote}</p>
        ) : null}
      </div>

      <input
        className="k-numbers-race-scrub"
        type="range"
        min={0}
        max={last}
        step={1}
        value={index}
        disabled={!live}
        aria-label="Period"
        aria-valuetext={frame.label}
        onChange={(e) => {
          setPlaying(false)
          setIndex(Number(e.target.value))
        }}
      />
      <p className="k-numbers-race-ends" aria-hidden="true">
        <span>{frames[0].label}</span>
        <span>{frames[last].label}</span>
      </p>
    </div>
  )
}
