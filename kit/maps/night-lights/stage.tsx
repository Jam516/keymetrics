"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { monthLabel, shortMonthLabel as shortLabel } from "@/kit/maps/night-lights/format"
import type { Engine, LabelPoint } from "@/kit/maps/night-lights/engine"
import type { NightStageProps } from "@/kit/maps/night-lights/types"

/*
 * The night-lights island. Server-rendered (the timeline, the place buttons
 * and the readout are real HTML with JS off; the static frame is `poster`),
 * then hydrated: it owns the month, the view and playback, and loads the
 * WebGL engine (engine.ts, its own chunk) with import() once the map is near
 * the viewport. Without WebGL the poster stays and the timeline still works.
 *
 * Story steps: any button inside the same .k-mapstory with data-nl-view
 * and/or data-nl-month (MapStep `view` / `month`) moves the camera and the
 * month.
 */


/** Seconds for the opening timelapse, first month to last. */
const PLAY_SECONDS = 18
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function NightStage({ poster, alt, ...p }: NightStageProps & { poster: ReactNode; alt: string }) {
  const { manifest, places, outages, series } = p
  const months = manifest.months
  const n = months.length
  const last = n - 1
  const startMonth = Math.max(0, months.indexOf(p.start.month))
  const area = (b: [number, number, number, number]) => (b[2] - b[0]) * (b[3] - b[1])
  const wide = [...manifest.views].sort((a, b) => area(b.bbox) - area(a.bbox))[0]?.id ?? p.start.view

  const [month, setMonth] = useState(startMonth)
  const [view, setView] = useState(p.start.view)
  const [playing, setPlaying] = useState(false)
  const [live, setLive] = useState(false)

  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const head = useRef<HTMLSpanElement>(null)
  const labels = useRef(new Map<string, HTMLSpanElement>())
  const engine = useRef<Engine | null>(null)
  const monthRef = useRef(month)
  const introRun = useRef(0) // > 0 while the opening runs; bumping it cancels it
  const touched = useRef(false)
  const reduced = useRef(false)

  const setHead = (pos: number) => {
    if (head.current) head.current.style.left = `${(pos / Math.max(1, last)) * 100}%`
  }
  const setM = (i: number) => {
    if (monthRef.current !== i) {
      monthRef.current = i
      setMonth(i)
    }
  }

  /** The reader took over: stop the opening, light everything up. */
  const takeOver = () => {
    touched.current = true
    if (introRun.current) {
      introRun.current = 0
      void engine.current?.expose(1, 250)
    }
  }

  const go = (i: number, ms = 320) => {
    const k = Math.max(0, Math.min(last, i))
    takeOver()
    setPlaying(false)
    engine.current?.showMonth(k, ms)
    setM(k)
    setHead(k)
  }

  const fly = (id: string) => {
    takeOver()
    setView(id)
    void engine.current?.flyTo(id)
  }

  const togglePlay = () => {
    takeOver()
    const e = engine.current
    if (playing) {
      e?.pause()
      setPlaying(false)
      return
    }
    const from = monthRef.current >= last ? 0 : monthRef.current
    if (!e) return
    setPlaying(true)
    e.play(from, last / PLAY_SECONDS)
  }

  // ---------------------------------------------------------- the engine
  useEffect(() => {
    const el = root.current
    const cv = canvas.current
    if (!el || !cv) return
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const story = el.closest<HTMLElement>(".k-mapstory")
    let cancelled = false
    let seen = false
    let ready = false

    const opening = p.intro && !reduced.current
    const safe = () => {
      const c = cv.getBoundingClientRect()
      const r = { left: 0, top: 0, right: c.width, bottom: c.height }
      const pad = 16
      const top = el.querySelector(".k-nl-places")?.getBoundingClientRect()
      const time = el.querySelector(".k-nl-time")?.getBoundingClientRect()
      if (top) r.top = top.bottom - c.top + pad
      if (time) r.bottom = time.top - c.top - pad
      if (window.matchMedia("(min-width: 768px)").matches) {
        const panel = story?.querySelector(".k-mapstory-sheet")?.getBoundingClientRect()
        if (panel) r.left = panel.right - c.left + 32
        r.right -= 32
      } else {
        r.left += pad
        r.right -= pad
      }
      return r
    }

    const onLabels = (pts: LabelPoint[]) => {
      for (const pt of pts) {
        const s = labels.current.get(pt.id)
        if (!s) continue
        const flip = pt.x > cv.clientWidth - 110
        s.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)${flip ? " translateX(-100%)" : ""}`
        s.dataset.flip = flip ? "1" : "0"
        s.dataset.on = pt.on ? "1" : "0"
      }
    }

    const runIntro = async () => {
      const e = engine.current
      if (!e || !opening || touched.current) return
      const run = ++introRun.current
      const alive = () => introRun.current === run && !cancelled
      await sleep(350)
      if (!alive()) return
      await e.expose(1, 2600)
      if (!alive()) return
      await sleep(250)
      if (!alive()) return
      setView(p.start.view)
      await e.flyTo(p.start.view)
      if (!alive()) return
      await sleep(250)
      if (!alive()) return
      setPlaying(true)
      e.play(0, last / PLAY_SECONDS)
      introRun.current = 0
    }

    const start = async () => {
      const mod = await import("@/kit/maps/night-lights/engine")
      if (cancelled) return
      const e = mod.createEngine({
        canvas: cv,
        base: p.base,
        manifest,
        places,
        reduced: reduced.current,
        view: opening ? wide : p.start.view,
        next: p.start.view,
        month: opening ? 0 : startMonth,
        exposure: opening ? 0 : 1,
        safe,
        onLabels,
        onTime: (pos) => {
          setHead(pos)
          setM(Math.floor(pos))
        },
        onEnd: () => {
          setPlaying(false)
          setM(last)
          setHead(last)
        },
        onReady: () => {
          ready = true
          setLive(true)
          if (opening) {
            setM(0)
            setHead(0)
            setView(wide)
          }
          if (seen) void runIntro()
        },
        onLost: () => setLive(false),
      })
      if (!e) {
        el.dataset.gl = "none"
        return
      }
      engine.current = e
    }

    const near = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) {
          near.disconnect()
          void start()
        }
      },
      { rootMargin: "400px 0px" }
    )
    near.observe(el)
    const inView = new IntersectionObserver(
      (es) => {
        const v = es.some((x) => x.isIntersecting)
        if (v && !seen) {
          seen = true
          if (ready) void runIntro()
        }
      },
      { threshold: 0.35 }
    )
    inView.observe(el)

    // story steps: buttons with data-nl-view / data-nl-month in the same MapStory
    const onStep = (ev: Event) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-nl-view],[data-nl-month]")
      if (!b || !story?.contains(b)) return
      story.querySelectorAll("[data-nl-view],[data-nl-month]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)))
      const m = b.dataset.nlMonth
      const v = b.dataset.nlView
      if (m) {
        const i = months.indexOf(m)
        if (i >= 0) go(i, 600)
      }
      if (v) fly(v)
    }
    story?.addEventListener("click", onStep)

    return () => {
      cancelled = true
      near.disconnect()
      inView.disconnect()
      story?.removeEventListener("click", onStep)
      engine.current?.destroy()
      engine.current = null
    }
    // the engine is created once; props are static for a page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // MapStory's step buttons show once the live map is there
  useEffect(() => {
    const story = root.current?.closest<HTMLElement>(".k-mapstory")
    if (!story) return
    if (live) story.dataset.live = ""
    else delete story.dataset.live
  }, [live])

  // ---------------------------------------------------------- the scrubber
  const track = useRef<HTMLDivElement>(null)
  const fromX = (x: number) => {
    const r = track.current!.getBoundingClientRect()
    return Math.round(((x - r.left) / Math.max(1, r.width)) * last)
  }
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    engine.current?.pause()
    go(fromX(e.clientX), 140)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const i = Math.max(0, Math.min(last, fromX(e.clientX)))
    if (i !== monthRef.current) go(i, 140)
  }
  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 12, PageDown: -12 }
    let i: number | undefined
    if (e.key in step) i = monthRef.current + step[e.key]
    else if (e.key === "Home") i = 0
    else if (e.key === "End") i = last
    if (i === undefined) return
    e.preventDefault()
    go(i, e.key.startsWith("Arrow") ? 220 : 400)
  }

  // ---------------------------------------------------------- geometry
  const at = (i: number) => (i / Math.max(1, last)) * 100
  const bands =
      outages
        .map((o) => {
          const s = months.indexOf(o.start)
          const e = months.indexOf(o.end)
          return s < 0 || e < 0 ? null : { ...o, s, e }
        })
        .filter((b): b is NonNullable<typeof b> => b !== null)
  const line = series.find((s) => s.view === view) ?? series[0]
  const path = (() => {
    if (!line) return ""
    const vals = line.values.filter((v): v is number => v !== null)
    const lo = Math.min(...vals)
    const hi = Math.max(...vals)
    let d = ""
    let pen = false
    line.values.forEach((v, i) => {
      if (v === null) {
        pen = false
        return
      }
      const y = 92 - ((v - lo) / Math.max(1e-9, hi - lo)) * 84
      d += `${pen ? "L" : "M"}${i} ${y.toFixed(1)}`
      pen = true
    })
    return d
  })()
  const years = months.flatMap((m, i) => (m.endsWith("-01") ? [{ y: m.slice(0, 4), i }] : []))
  const firstYear = years[0] ? +years[0].y : 0
  const inBand = bands.find((b) => month >= b.s && month <= b.e)
  const valueText = `${monthLabel(months[month])}${inBand ? `, ${inBand.label}` : ""}`

  return (
    <div ref={root} className="k-nl" data-live={live ? "" : undefined} data-view={view}>
      <p className="k-sr">{alt}</p>
      <div className="k-nl-map">
        <div className="k-nl-poster">{poster}</div>
        <canvas ref={canvas} className="k-nl-canvas" aria-hidden="true" />
        <div className="k-nl-labels" aria-hidden="true">
          {places
            .filter((pl) => pl.mapLabel !== false)
            .map((pl) => (
              <span
                key={pl.id}
                className="k-nl-label"
                data-on="0"
                ref={(s) => {
                  if (s) labels.current.set(pl.id, s)
                  else labels.current.delete(pl.id)
                }}
              >
                {pl.label}
              </span>
            ))}
        </div>
      </div>

      <div className="k-nl-places" role="group" aria-label="Fly the map to">
        {places.map((pl) => (
          <button
            key={pl.id}
            type="button"
            className="k-nl-place"
            aria-pressed={view === pl.id}
            disabled={!live}
            onClick={() => fly(pl.id)}
          >
            {pl.label}
          </button>
        ))}
      </div>

      <div className="k-nl-time">
        <div className="k-nl-top">
          <button
            type="button"
            className="k-nl-play"
            onClick={togglePlay}
            disabled={!live}
            aria-label={playing ? "Pause the timelapse" : "Play the timelapse"}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M4.5 2.5v11l9-5.5z" />}
            </svg>
          </button>
          <p className="k-nl-readout" aria-hidden="true">
            <span className="k-nl-month">{monthLabel(months[month]).split(" ")[0]}</span>{" "}
            <span className="k-nl-year">{months[month].slice(0, 4)}</span>
          </p>
          <p className="k-nl-caption" aria-hidden="true" data-kind={inBand?.kind}>
            {inBand ? inBand.label : ""}
          </p>
        </div>
        <div
          ref={track}
          className="k-nl-track"
          role="slider"
          tabIndex={0}
          aria-label="Month"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={month}
          aria-valuetext={valueText}
          onKeyDown={onKey}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
        >
          {line ? (
            <div className="k-nl-line">
              <span className="k-nl-line-label">{line.label}</span>
              <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" aria-hidden="true">
                <path d={path} />
              </svg>
            </div>
          ) : null}
          {bands.length ? (
            <div className="k-nl-bands" aria-hidden="true">
              {bands.map((b) => (
                <span
                  key={`${b.start}-${b.kind}`}
                  className="k-nl-band"
                  data-kind={b.kind}
                  style={{ left: `${at(b.s - 0.5)}%`, width: `${Math.max(0.35, at(b.e - b.s + 1))}%` }}
                />
              ))}
            </div>
          ) : null}
          <span ref={head} className="k-nl-head" style={{ left: `${at(month)}%` }} aria-hidden="true" />
        </div>
        <div className="k-nl-years" aria-hidden="true">
          {years.map(({ y, i }) => (
            <span key={y} style={{ left: `${at(i)}%` }} data-major={(+y - firstYear) % 3 === 0 ? "" : undefined}>
              {y}
            </span>
          ))}
        </div>
        {bands.length ? (
          <ul className="k-sr" aria-label={p.outagesLabel}>
            {bands.map((b) => (
              <li key={`${b.start}-${b.kind}-sr`}>
                {b.label}: {shortLabel(b.start)} to {shortLabel(b.end)} (
                {b.kind === "overnight" ? "overnight cuts" : b.kind === "evening" ? "cuts outside the night" : "hours not known"})
              </li>
            ))}
          </ul>
        ) : null}
        {bands.length ? (
          <p className="k-nl-key" aria-hidden="true">
            <b>{p.outagesLabel}</b>
            {(["overnight", "evening", "unknown"] as const)
              .filter((k) => bands.some((b) => b.kind === k))
              .map((k) => (
                <span key={k} data-kind={k}>
                  {k === "overnight" ? "overnight cuts" : k === "evening" ? "not overnight" : "hours unknown"}
                </span>
              ))}
          </p>
        ) : null}
      </div>
    </div>
  )
}
