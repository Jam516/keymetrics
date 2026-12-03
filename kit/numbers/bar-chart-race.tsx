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
 * scaleX for the bar, translateX for the value, which rides the bar's end),
 * so a reorder is a 200 ms FLIP-style glide on the compositor. The server
 * HTML is the final period as a static ranked chart. It autoplays once, from
 * the first period, when it scrolls into view, unless it is already on screen
 * at load or the reader prefers reduced motion; then the reader steps with
 * the scrubber.
 *
 * The plot is clipped to exactly `top` rows (overflow: hidden), so a row
 * leaving the top N glides out under the clip and never reaches the pinned
 * area or the scrubber. Labels never sit on top of each other: a row that
 * leaves fades out before the one that enters fades in, and a row that loses
 * places dips out while the row overtaking it passes.
 *
 * When the highlight ranks below the cut it is pinned under a dashed gap
 * marker, in its own area below the plot, with the row ranked directly above
 * it, so a title can say "just behind X" and X is on screen.
 */

export type RaceFrame = {
  label: string
  rows: { name: string; value: number }[]
}

const noop = () => () => {}

const sorted = (f: RaceFrame) => [...f.rows].sort((a, b) => b.value - a.value)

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
  // `from` is the period shown before this one, so a row that lost places
  // can dip while it is overtaken.
  const [{ index, from }, setPos] = useState({ index: last, from: last })
  const setIndex = (next: number | ((i: number) => number)) =>
    setPos((p) => {
      const i = typeof next === "function" ? next(p.index) : next
      return i === p.index ? p : { index: i, from: p.index }
    })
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
    const t = setTimeout(
      () =>
        setPos((p) => ({ index: Math.min(last, p.index + 1), from: p.index })),
      holdMs
    )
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
          // off screen: wait at the start
          else setPos({ index: 0, from: 0 })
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
  const ranked = sorted(frame)
  const rank = new Map(ranked.map((r, i) => [r.name, i]))
  const value = new Map(ranked.map((r) => [r.name, r.value]))
  const prevRank = new Map(sorted(frames[from]).map((r, i) => [r.name, i]))
  const scale = (ranked[0]?.value ?? 1) * 1.3
  const hiRank = rank.get(highlight)
  const pinned = hiRank == null || hiRank >= top
  // the row ranked directly above a pinned highlight, when it is below the cut
  const neighbourOf = (f: RaceFrame) => {
    const r = sorted(f)
    const i = r.findIndex((x) => x.name === highlight)
    return i > top ? r[i - 1].name : undefined
  }
  const neighbour = pinned ? neighbourOf(frame) : undefined
  // reserve the pinned area if any period needs it, so the layout never jumps
  const everPinned = frames.some((f) => {
    const i = sorted(f).findIndex((x) => x.name === highlight)
    return i < 0 || i >= top
  })

  // Every entity that is ever in the top N: stable DOM order, so rows glide,
  // not remount.
  const names = [
    ...new Set(frames.flatMap((f) => sorted(f).slice(0, top).map((r) => r.name))),
  ]

  const visible = ranked.slice(0, top)
  const fmt = (v: number) => formatNum(v, format)
  const parity = index % 2 ? "b" : "a"

  const toggle = () => {
    if (playing) return setPlaying(false)
    if (index >= last) setIndex(0)
    setPlaying(true)
  }

  const row = (
    key: string,
    name: string,
    style: CSSProperties,
    attrs: Record<string, string | undefined> = {}
  ) => {
    const r = rank.get(name)
    const v = value.get(name)
    const w = v == null ? 0 : v / scale
    return (
      <div
        key={key}
        className="k-numbers-race-row"
        data-hi={name === highlight ? "" : undefined}
        {...attrs}
        style={{ ...style, "--w": w } as CSSProperties}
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
  }

  return (
    <div
      ref={root}
      className="k-numbers-race"
      style={{ "--top": top } as CSSProperties}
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
        <div className="k-numbers-race-plot">
          {names.map((name) => {
            const r = rank.get(name)
            const shown = r != null && r < top
            const p = prevRank.get(name)
            // Off rows wait just under the clip; they fade out first, then
            // the row taking their place fades in.
            const slot = shown ? r : top
            // lost places while still in the top N: dip while overtaken
            const dip = shown && p != null && p < top && r > p ? parity : undefined
            return row(name, name, { "--slot": slot } as CSSProperties, {
              "data-off": shown ? undefined : "",
              "data-dip": dip,
            })
          })}
        </div>
        {everPinned ? (
          <div className="k-numbers-race-pin">
            {pinned && neighbour
              ? row(`nb-${neighbour}`, neighbour, {}, { "data-pinned": "" })
              : null}
            {pinned && hiRank != null
              ? row("hi", highlight, {}, { "data-pinned": "" })
              : null}
            {pinned && hiRank == null && missingNote ? (
              <p className="k-numbers-race-missing">{missingNote}</p>
            ) : null}
          </div>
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
