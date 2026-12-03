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
 * Every entity that is ever in the top N has one stable row, positioned by
 * its slot with transforms only (translateY for the rank, scaleX for the bar,
 * translateX for the value, which rides the bar's end). A one-period step is
 * a FLIP: each row knows its old slot (the previous period) and its new one,
 * and the transform transitions between them over 200 ms ease-out.
 *
 * - Rows that stay in the top N glide at full opacity. Rows are opaque
 *   (paper background) and stacked by how many places they gained, so an
 *   overtaking row passes over the one it overtakes and two labels never
 *   print on top of each other.
 * - Only rows entering or leaving the top N fade, sliding from or to the cut
 *   line. The plot clips at exactly `top` rows, so a leaver never reaches the
 *   pinned area or the scrubber.
 * - A jump of more than one period (the wrap from last to first, Replay, a
 *   scrubber drag) snaps with no animation, and so does every step under
 *   prefers-reduced-motion.
 *
 * The server HTML is the final period as a static ranked chart. It autoplays
 * once, from the first period, when it scrolls into view, unless it is
 * already on screen at load or the reader prefers reduced motion; then the
 * reader steps with the scrubber.
 *
 * When the highlight ranks below the cut it is pinned under a dashed gap
 * marker, in its own area below the plot, with the row ranked directly above
 * it, so a title can say "just behind X" and X is on screen. The label column
 * is sized on the client to the longest label the race can show, in the
 * skin's label font, so no name is cut off.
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
  // `from` is the period shown before this one: the old slots of the FLIP.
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
  const pinnedIn = (f: RaceFrame) => {
    const i = sorted(f).findIndex((x) => x.name === highlight)
    const out = new Set<string>()
    if (i < 0 || i >= top) {
      out.add(highlight)
      const nb = neighbourOf(f)
      if (nb) out.add(nb)
    }
    return out
  }
  const neighbour = pinned ? neighbourOf(frame) : undefined
  const wasPinned = pinnedIn(frames[from])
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
  // Every label the race can show (plot rows, pinned neighbours, highlight):
  // the label column is sized to the widest, so it never jumps mid-play.
  const allLabels = [
    ...new Set([
      ...names,
      highlight,
      ...frames.map(neighbourOf).filter((n): n is string => !!n),
    ]),
  ].map((n) => labels[n] ?? n)

  // A one-period step animates; any other jump (the wrap, Replay, a drag
  // across several periods) snaps.
  const snap = Math.abs(index - from) !== 1

  // Size the label column to the longest label in this skin's label font.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => {
      const spans = el.querySelectorAll<HTMLElement>(".k-numbers-race-measure > span")
      let w = 0
      spans.forEach((s) => (w = Math.max(w, s.getBoundingClientRect().width)))
      if (!w) return
      const cap = el.getBoundingClientRect().width * 0.42
      el.style.setProperty("--name", `${Math.ceil(Math.min(w, cap)) + 2}px`)
    }
    measure()
    document.fonts?.ready.then(measure)
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const visible = ranked.slice(0, top)
  const fmt = (v: number) => formatNum(v, format)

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
      data-snap={snap ? "" : undefined}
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
            const p = prevRank.get(name)
            const shown = r != null && r < top
            const was = p != null && p < top
            const state = shown
              ? was
                ? "stay"
                : "enter"
              : was
                ? "leave"
                : "off"
            // rows out of the top N wait just under the cut line
            const slot = shown ? r : top
            // stacking: the row that gained most passes over the rest;
            // entering rows rise over leavers, leavers sink under everything
            const z =
              state === "enter"
                ? 2 * top + 1
                : state === "stay"
                  ? top + (p! - r!)
                  : 0
            return row(name, name, { "--slot": slot, zIndex: z } as CSSProperties, {
              "data-state": state,
            })
          })}
        </div>
        {everPinned ? (
          <div className="k-numbers-race-pin">
            {pinned && neighbour
              ? row(`nb-${neighbour}`, neighbour, {}, {
                  "data-pinned": "",
                  "data-in": !snap && !wasPinned.has(neighbour) ? "" : undefined,
                })
              : null}
            {pinned && hiRank != null
              ? row("hi", highlight, {}, {
                  "data-pinned": "",
                  "data-in": !snap && !wasPinned.has(highlight) ? "" : undefined,
                })
              : null}
            {pinned && hiRank == null && missingNote ? (
              <p className="k-numbers-race-missing">{missingNote}</p>
            ) : null}
          </div>
        ) : null}
        <div className="k-numbers-race-measure">
          {allLabels.map((l) => (
            <span key={l} className="k-numbers-race-name">
              {l}
            </span>
          ))}
        </div>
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
