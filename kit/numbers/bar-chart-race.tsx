"use client"

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react"

import { formatNum, type NumFormat } from "@/kit/numbers/format"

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
 * The server HTML is one period (the last, or `initial`) as a static ranked
 * chart, with its annotation, and hydration keeps it: the race only goes back
 * to the first period at the moment it starts to autoplay, once, when it
 * scrolls into view (unless it is already on screen at load or the reader
 * prefers reduced motion; then the reader steps with the scrubber).
 *
 * `scale`: "frame" (default) fills the track with each period's leader;
 * "all" fixes the scale at the largest value of any period, so growth over
 * time shows as longer bars.
 *
 * Two entities are always on screen: the `highlight` (accent) and an
 * optional `compare` (ink-2, ink label, never a second accent). When either
 * ranks below the cut it is pinned, with its true rank, in its own area
 * under a dashed gap marker; a pinned highlight also brings the row ranked
 * directly above it, so a title can say "just behind X" and X is on screen.
 * An entity with no value in a period (before its first data point) shows
 * nothing, never zero, or its `missing` note. The pinned area is as tall as
 * the most rows any period pins, so the layout never jumps.
 *
 * `annotations`: a note tied to a period (shown from `at` to `until`, default
 * the last period), with a † marker on the row it names. One per chart.
 *
 * Recording (kit/cli/record/helpers.mjs playRace): the root carries
 * data-race-state ("idle" | "playing" | "done"), data-race-frame and
 * data-race-frames. Dispatch "k-race:hold" on it to go to the first period
 * and stop (and cancel autoplay); "k-race:play" to play from the first
 * period. With ?race=start in the URL every race waits at the first period
 * and plays when it scrolls into view, even if it is on screen at load.
 *
 * The label column is sized on the client to the longest label the race can
 * show, in the label font, so no name is cut off; a label wider than
 * the column's cap (42% of the race) wraps to a second line, never an
 * ellipsis.
 */

export type RaceFrame = {
  label: string
  rows: { name: string; value: number }[]
}

export type RaceAnnotation = {
  /** Label of the first period the note shows in, e.g. "Q1 2025". */
  at: string
  /** Label of the last period it shows in. Default: the last period. */
  until?: string
  /** The row the note is about; it gets a † marker while the note shows. */
  name?: string
  /** One short line, e.g. "Tether moves to El Salvador". */
  text: string
}

const noop = () => () => {}

const sorted = (f: RaceFrame) => [...f.rows].sort((a, b) => b.value - a.value)

type Pin = { name: string; kind: "row" | "note"; order: number }

export function BarChartRace({
  frames,
  highlight,
  compare,
  compareRank = true,
  top = 10,
  labels = {},
  missingNote,
  missing = {},
  annotations = [],
  initial,
  holdMs = 1100,
  scale: scaleMode = "frame",
  ...format
}: NumFormat & {
  frames: RaceFrame[]
  /** The one entity drawn in the accent. Always shown: pinned with its rank (and its neighbour above) when below `top`. */
  highlight: string
  /** One comparison entity in ink-2 with an ink label (never a second accent). Always shown: pinned with its rank when below `top`. */
  compare?: string
  /** False when the comparison is not one of the ranked set (e.g. a domestic holder against foreign ones): it shows no rank, and the rows below it keep the ranks they have without it. Default true. */
  compareRank?: boolean
  /** Rows shown. Default 10. */
  top?: number
  /** Short display names, e.g. { "United Kingdom": "UK" }. */
  labels?: Record<string, string>
  /** Shown in the pinned area when the highlight has no value for a period. Same as missing[highlight]. */
  missingNote?: string
  /** Per entity (highlight or compare): the note shown in the pinned area for periods with no value, e.g. before its first data point. Without one, the entity shows nothing. */
  missing?: Record<string, string>
  /** One note tied to a period, with a marker on the row it names. */
  annotations?: RaceAnnotation[]
  /** Label of the period rendered on the server (and with JS off) and shown before play. Default: the last. */
  initial?: string
  /** Milliseconds each period holds while playing. Default 1100. */
  holdMs?: number
  /** "frame": each period's leader fills the track (default). "all": one scale for every period, so growth shows. */
  scale?: "frame" | "all"
}) {
  const last = frames.length - 1
  const start = Math.max(
    0,
    initial == null ? last : frames.findIndex((f) => f.label === initial)
  )
  // `from` is the period shown before this one: the old slots of the FLIP.
  const [{ index, from }, setPos] = useState({ index: start, from: start })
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

  // Autoplay once on first scroll into view; recorder hooks.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const forced = new URLSearchParams(window.location.search).get("race") === "start"
    let io: IntersectionObserver | undefined
    const hold = () => {
      io?.disconnect()
      setPlaying(false)
      setPos({ index: 0, from: 0 })
    }
    const play = () => {
      io?.disconnect()
      setPos({ index: 0, from: 0 })
      setPlaying(true)
    }
    el.addEventListener("k-race:hold", hold)
    el.addEventListener("k-race:play", play)
    if (forced || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let first = true
      io = new IntersectionObserver(
        ([entry]) => {
          if (first) {
            first = false
            // on screen at load: no autoplay (unless ?race=start)
            if (!forced && entry.isIntersecting) return io!.disconnect()
            // ?race=start (recording) waits at the first period; otherwise
            // the server's period stays until the race starts to play
            if (forced) setPos({ index: 0, from: 0 })
          }
          if (!entry.isIntersecting) return
          io!.disconnect()
          setPos({ index: 0, from: 0 })
          setPlaying(true)
        },
        { threshold: 0.5 }
      )
      io.observe(el)
    }
    return () => {
      io?.disconnect()
      el.removeEventListener("k-race:hold", hold)
      el.removeEventListener("k-race:play", play)
    }
  }, [])

  const missingFor = (name: string) =>
    missing[name] ?? (name === highlight ? missingNote : undefined)
  const pinned = [highlight, ...(compare && compare !== highlight ? [compare] : [])]

  // What the pinned area holds in a period: the highlight and the comparison
  // when below the cut (or their missing notes), and the row directly above
  // a pinned highlight when there is a gap, in rank order, notes last.
  const pinsOf = (f: RaceFrame): Pin[] => {
    const r = sorted(f)
    const rk = new Map(r.map((x, i) => [x.name, i]))
    const out: Pin[] = []
    for (const name of pinned) {
      const i = rk.get(name)
      if (i == null) {
        if (missingFor(name)) out.push({ name, kind: "note", order: Infinity })
      } else if (i >= top) out.push({ name, kind: "row", order: i })
    }
    const hi = rk.get(highlight)
    if (hi != null && hi > top) {
      const nb = r[hi - 1].name
      if (!out.some((p) => p.name === nb)) out.push({ name: nb, kind: "row", order: hi - 1 })
    }
    return out.sort((a, b) => a.order - b.order)
  }

  const frame = frames[index]
  const ranked = sorted(frame)
  const rank = new Map(ranked.map((r, i) => [r.name, i]))
  const value = new Map(ranked.map((r) => [r.name, r.value]))
  const prevRank = new Map(sorted(frames[from]).map((r, i) => [r.name, i]))
  // The rank a reader sees (0-based), or null: the slot rank, less one below
  // an unranked comparison.
  const unranked = compare && !compareRank && compare !== highlight ? compare : undefined
  const shownRank = (name: string, r: number | undefined = rank.get(name)) => {
    if (r == null || name === unranked) return null
    const c = unranked == null ? undefined : rank.get(unranked)
    return c != null && c < r ? r - 1 : r
  }
  // the leader's bar fills the track; the track stops short of the row's
  // end by the widest value label (--valw), so no value is ever clipped
  const top1 =
    scaleMode === "all"
      ? Math.max(0, ...frames.flatMap((f) => f.rows.map((r) => r.value)))
      : (ranked[0]?.value ?? 0)
  const scale = (top1 || 1) * 1.04
  const pins = pinsOf(frame)
  const wasPinned = new Set(pinsOf(frames[from]).map((p) => `${p.kind}-${p.name}`))
  // reserve the pinned area for the most rows any period pins: no jumps
  const pinSlots = Math.max(0, ...frames.map((f) => pinsOf(f).length))

  // The annotation showing in this period, if any.
  const at = (label: string | undefined, fallback: number) => {
    const i = label == null ? -1 : frames.findIndex((f) => f.label === label)
    return i < 0 ? fallback : i
  }
  const notes = annotations.map((a) => ({
    ...a,
    from: at(a.at, Infinity),
    to: at(a.until, last),
  }))
  const note = [...notes].reverse().find((a) => a.from <= index && index <= a.to)

  // Every entity that is ever in the top N: stable DOM order, so rows glide,
  // not remount.
  const names = [
    ...new Set(frames.flatMap((f) => sorted(f).slice(0, top).map((r) => r.name))),
  ]
  // Every label the race can show (plot rows, pinned rows, notes' marked
  // rows with their marker): the label column is sized to the widest, so it
  // never jumps mid-play.
  const label = (n: string) => labels[n] ?? n
  const marked = new Set(notes.map((a) => a.name).filter((n): n is string => !!n))
  const allLabels = [
    ...new Set([
      ...names,
      ...pinned,
      ...frames.flatMap((f) => pinsOf(f).map((p) => p.name)),
    ]),
  ].map((n) => ({ text: label(n), mark: marked.has(n) }))

  // A one-period step animates; any other jump (the wrap, Replay, a drag
  // across several periods) snaps.
  const snap = Math.abs(index - from) !== 1

  // Size the label column to the longest label in the label font.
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
    // the measured copy changes width when the web font swaps in (after
    // fonts.ready can have resolved): re-measure then too
    el.querySelectorAll(".k-numbers-race-measure > span").forEach((s) => ro.observe(s))
    document.fonts?.addEventListener("loadingdone", measure)
    return () => {
      ro.disconnect()
      document.fonts?.removeEventListener("loadingdone", measure)
    }
  }, [])

  const visible = ranked.slice(0, top)
  const fmt = (v: number) => formatNum(v, format)
  // widest value label any period shows: 12px mono (0.6em a glyph), 6px
  // padding, 2px for the bold weight
  const valChars = Math.max(0, ...frames.flatMap((f) => f.rows.map((r) => fmt(r.value).length)))
  const valw = Math.ceil(valChars * 7.2 + 8)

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
        data-cmp={name === compare && name !== highlight ? "" : undefined}
        {...attrs}
        style={{ ...style, "--w": w } as CSSProperties}
      >
        <span className="k-numbers-race-rank">{shownRank(name, r) == null ? "" : shownRank(name, r)! + 1}</span>
        <span className="k-numbers-race-name">
          {label(name)}
          {note?.name === name ? <span className="k-numbers-race-mark"> †</span> : null}
        </span>
        <span className="k-numbers-race-track">
          <span className="k-numbers-race-bar" />
          <span className="k-numbers-race-at">
            <span className="k-numbers-race-val">{v == null ? "" : fmt(v)}</span>
          </span>
        </span>
      </div>
    )
  }

  const state = playing ? "playing" : index >= last ? "done" : "idle"

  return (
    <div
      ref={root}
      className="k-numbers-race"
      data-snap={snap ? "" : undefined}
      data-race-state={state}
      data-race-frame={index}
      data-race-frames={frames.length}
      data-hold-ms={holdMs}
      style={{ "--top": top, "--pins": pinSlots, "--valw": `${valw}px` } as CSSProperties}
    >
      <div className="k-numbers-race-head">
        <button
          type="button"
          className="k-numbers-race-play"
          onClick={toggle}
          disabled={!live}
        >
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
          {playing ? "Pause" : index >= last ? "Replay" : "Play"}
        </button>
        <p className="k-numbers-race-period" aria-live={playing ? "off" : "polite"}>
          {frame.label}
        </p>
      </div>

      {notes.length ? (
        <p className="k-numbers-race-note" data-on={note ? "" : undefined}>
          {note ? (
            <>
              {note.name ? <span className="k-numbers-race-mark" aria-hidden="true">† </span> : null}
              {note.name ? <span className="k-sr">{label(note.name)}: </span> : null}
              {note.text}
            </>
          ) : null}
        </p>
      ) : null}

      <ol className="k-sr">
        {visible.map((r) => (
          <li key={r.name}>
            {shownRank(r.name) == null ? "" : `${shownRank(r.name)! + 1}. `}
            {r.name}: {fmt(r.value)}
          </li>
        ))}
        {pins.map((p) =>
          p.kind === "row" ? (
            <li key={`row-${p.name}`}>
              {shownRank(p.name) == null ? "" : `${shownRank(p.name)! + 1}. `}
              {p.name}: {fmt(value.get(p.name)!)}
            </li>
          ) : (
            <li key={`note-${p.name}`}>{missingFor(p.name)}</li>
          )
        )}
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
        {pinSlots ? (
          <div className="k-numbers-race-pin">
            {pins.map((p) => {
              const key = `${p.kind}-${p.name}`
              const fresh = !snap && !wasPinned.has(key) ? "" : undefined
              return p.kind === "row" ? (
                row(key, p.name, {}, { "data-pinned": "", "data-in": fresh })
              ) : (
                <p key={key} className="k-numbers-race-missing" data-in={fresh}>
                  {missingFor(p.name)}
                </p>
              )
            })}
          </div>
        ) : null}
        <div className="k-numbers-race-measure">
          {allLabels.map((l) => (
            <span key={l.text} className="k-numbers-race-name">
              {l.text}
              {l.mark ? <span className="k-numbers-race-mark"> †</span> : null}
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
