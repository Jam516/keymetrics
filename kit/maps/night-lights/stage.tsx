"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { monthLabel, shortMonthLabel as shortLabel } from "@/kit/maps/night-lights/format"
import type { Engine, EngineColours, LabelPoint } from "@/kit/maps/night-lights/engine"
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


/** Seconds for the timelapse, first month to last: the play button's, and the opening's. */
const PLAY_SECONDS = 18
const INTRO_SECONDS = 12.5
/** The opening's coastline sweep, ms. */
const SWEEP_MS = 3400
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A token's colour as 0..1 RGB (any CSS colour, normalised by a 2D canvas). */
function tokenRgb(el: Element, name: string, fallback: number[]): number[] {
  const v = getComputedStyle(el).getPropertyValue(name).trim()
  const ctx = document.createElement("canvas").getContext("2d")
  if (!v || !ctx) return fallback
  ctx.fillStyle = "#000"
  ctx.fillStyle = v
  const s = String(ctx.fillStyle)
  if (s.startsWith("#") && s.length === 7) return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255)
  const m = s.match(/[\d.]+/g)
  return m && m.length >= 3 ? m.slice(0, 3).map((x) => +x / 255) : fallback
}
const mixRgb = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k)

export function NightStage({ poster, alt, ...p }: NightStageProps & { poster: ReactNode; alt: string }) {
  const { manifest, places, outages, series } = p
  const months = manifest.months
  const n = months.length
  const last = n - 1
  const startMonth = Math.max(0, months.indexOf(p.start.month))
  const bboxArea = (b: [number, number, number, number]) => (b[2] - b[0]) * (b[3] - b[1])
  const wide = [...manifest.views].sort((a, b) => bboxArea(b.bbox) - bboxArea(a.bbox))[0]?.id ?? p.start.view

  const bands = outages
    .map((o) => {
      const s = months.indexOf(o.start)
      const e = months.indexOf(o.end)
      return s < 0 || e < 0 ? null : { ...o, s, e }
    })
    .filter((b): b is NonNullable<typeof b> => b !== null)
  /*
   * The timelapse's pace: how long each month lasts (1 = the base). It slows
   * through the long outage periods (three months or more; overnight cuts
   * most) and holds on the start month, the story's month, so the dimming
   * reads; smoothed so the readout eases in and out rather than jumping.
   */
  const pace = (() => {
    const raw = months.map((_, i) => {
      let w = 1
      for (const b of bands) {
        if (b.e - b.s < 2 || i < b.s || i > b.e) continue
        w = Math.max(w, b.kind === "overnight" ? 3.4 : 2.6)
      }
      return w + 9 * Math.exp(-(((i - startMonth) / 1.3) ** 2))
    })
    const k = [0.1, 0.2, 0.4, 0.2, 0.1]
    return Float32Array.from(raw, (_, i) => k.reduce((acc, kw, j) => acc + kw * raw[Math.min(n - 1, Math.max(0, i + j - 2))], 0))
  })()
  const paceTotal = pace.reduce((a, b) => a + b, 0)

  const [month, setMonth] = useState(startMonth)
  const [view, setView] = useState(p.start.view)
  const [playing, setPlaying] = useState(false)
  const [live, setLive] = useState(false)

  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const head = useRef<HTMLSpanElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const labels = useRef(new Map<string, HTMLSpanElement>())
  const engine = useRef<Engine | null>(null)
  const monthRef = useRef(month)
  const introRun = useRef(0) // > 0 while the opening runs; bumping it cancels it
  const introPlay = useRef(false) // the opening's timelapse is running
  const touched = useRef(false)
  const reduced = useRef(false)

  const setHead = (pos: number) => {
    const at = `${(pos / Math.max(1, last)) * 100}%`
    if (head.current) head.current.style.left = at
    track.current?.style.setProperty("--pos", at)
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
      engine.current?.reveal()
      void engine.current?.expose(1, 250)
    }
    if (introPlay.current) {
      introPlay.current = false
      engine.current?.pause()
      setPlaying(false)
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
    e.play(from, paceTotal / PLAY_SECONDS, pace)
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

    /*
     * Direct labels: the story's place first, then west to east. Each tries
     * right of its point, then left, above and below, and takes the first
     * spot that stays on the map, covers no other lit point and meets no
     * label already placed; a label that fits nowhere hides rather than
     * overlap.
     */
    type Box = { l: number; r: number; t: number; b: number }
    const pills = new Map<string, number>()
    const onLabels = (pts: LabelPoint[]) => {
      const cw = cv.clientWidth
      const ch = cv.clientHeight
      const shown = pts
        .filter((pt) => pt.on && labels.current.has(pt.id))
        .sort((a, b) => (b.id === p.start.view ? 1 : 0) - (a.id === p.start.view ? 1 : 0) || a.x - b.x)
      const pill = (id: string) => {
        let w = pills.get(id)
        if (!w) pills.set(id, (w = (labels.current.get(id)!.firstElementChild as HTMLElement | null)?.offsetWidth || 72))
        return w
      }
      const placed: Box[] = []
      const where = new Map<string, "r" | "l" | "u" | "d">()
      for (const pt of shown) {
        const w = pill(pt.id)
        const { x, y } = pt
        const spots: ["r" | "l" | "u" | "d", Box][] = [
          ["r", { l: x - 4, r: x + 18 + w, t: y - 12, b: y + 12 }],
          ["l", { l: x - 18 - w, r: x + 4, t: y - 12, b: y + 12 }],
          ["u", { l: x - w / 2, r: x + w / 2, t: y - 40, b: y + 4 }],
          ["d", { l: x - w / 2, r: x + w / 2, t: y - 4, b: y + 40 }],
        ]
        const free = (bx: Box) =>
          bx.l > 2 &&
          bx.r < cw - 2 &&
          bx.t > 2 &&
          bx.b < ch - 2 &&
          !placed.some((o) => bx.l < o.r + 4 && bx.r > o.l - 4 && bx.t < o.b + 2 && bx.b > o.t - 2) &&
          !shown.some((q) => q !== pt && q.x > bx.l - 6 && q.x < bx.r + 6 && q.y > bx.t - 6 && q.y < bx.b + 6)
        const spot = spots.find(([, bx]) => free(bx))
        if (spot) {
          where.set(pt.id, spot[0])
          placed.push(spot[1])
        }
      }
      for (const pt of pts) {
        const s = labels.current.get(pt.id)
        if (!s) continue
        const pos = where.get(pt.id)
        const shift = pos === "l" ? " translateX(-100%)" : pos === "u" ? " translate(-50%, -100%)" : pos === "d" ? " translateX(-50%)" : ""
        s.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)${shift}`
        if (pos) s.dataset.pos = pos
        s.dataset.on = pt.on && pos ? "1" : "0"
      }
    }

    /*
     * The opening (never under reduced motion; any touch, click or key ends
     * it): black, then the coastline draws itself west to east with the
     * cities lighting up behind it (Dakar first, Lagos last), the camera
     * glides down to the start view, and the timelapse runs 2012 to the end,
     * slowing through the long outage periods and holding on the start month.
     */
    const runIntro = async () => {
      const e = engine.current
      if (!e || !opening || touched.current) return
      const run = ++introRun.current
      const alive = () => introRun.current === run && !cancelled
      await sleep(450)
      if (!alive()) return
      await e.sweep(SWEEP_MS)
      if (!alive()) return
      await sleep(500)
      if (!alive()) return
      setView(p.start.view)
      await e.flyTo(p.start.view)
      if (!alive()) return
      await sleep(350)
      if (!alive()) return
      introRun.current = 0
      introPlay.current = true
      setPlaying(true)
      e.play(0, paceTotal / INTRO_SECONDS, pace)
    }

    const start = async () => {
      const mod = await import("@/kit/maps/night-lights/engine")
      if (cancelled) return
      const paper = tokenRgb(el, "--k-paper", [0.02, 0.024, 0.03])
      const colours: EngineColours = {
        paper,
        land: mixRgb(paper, tokenRgb(el, "--k-rule", [0.15, 0.16, 0.19]), 0.25),
        coast: tokenRgb(el, "--k-grey", [0.29, 0.32, 0.36]),
        veil: tokenRgb(el, "--k-ink-2", [0.76, 0.78, 0.81]),
      }
      const e = mod.createEngine({
        canvas: cv,
        base: p.base,
        manifest,
        places,
        reduced: reduced.current,
        colours,
        view: opening ? wide : p.start.view,
        next: p.start.view,
        month: opening ? 0 : startMonth,
        exposure: 1,
        hidden: opening,
        safe,
        onLabels,
        onTime: (pos) => {
          setHead(pos)
          setM(Math.floor(pos))
        },
        onEnd: () => {
          introPlay.current = false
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
    // any touch, click or key on the map or its story ends the opening
    const onTouch = () => {
      if (introRun.current || introPlay.current) takeOver()
    }
    const scope = story ?? el
    scope.addEventListener("pointerdown", onTouch, { capture: true })
    scope.addEventListener("keydown", onTouch, { capture: true })

    return () => {
      cancelled = true
      near.disconnect()
      inView.disconnect()
      story?.removeEventListener("click", onStep)
      scope.removeEventListener("pointerdown", onTouch, { capture: true })
      scope.removeEventListener("keydown", onTouch, { capture: true })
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
  const line = series.find((s) => s.view === view) ?? series[0]
  // the line and, under it, its area (one closed shape per run of months with data)
  const { path, area } = (() => {
    if (!line) return { path: "", area: "" }
    const vals = line.values.filter((v): v is number => v !== null)
    const lo = Math.min(...vals)
    const hi = Math.max(...vals)
    let d = ""
    let a = ""
    let run: [number, string][] = []
    const close = () => {
      if (run.length) a += `M${run[0][0]} 100L${run.map(([i, y]) => `${i} ${y}`).join("L")}L${run[run.length - 1][0]} 100Z`
      run = []
    }
    line.values.forEach((v, i) => {
      if (v === null) {
        close()
        return
      }
      const y = (92 - ((v - lo) / Math.max(1e-9, hi - lo)) * 84).toFixed(1)
      d += `${run.length ? "L" : "M"}${i} ${y}`
      run.push([i, y])
    })
    close()
    return { path: d, area: a }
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
                data-pos="r"
                ref={(s) => {
                  if (s) labels.current.set(pl.id, s)
                  else labels.current.delete(pl.id)
                }}
              >
                <span>{pl.label}</span>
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
          style={{ ["--pos" as string]: `${at(month)}%` }}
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
                <path className="k-nl-area" d={area} />
                <path d={path} />
              </svg>
              {/* the months already played: the same line, lit, clipped at the playhead */}
              <svg className="k-nl-lit" viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" aria-hidden="true">
                <path className="k-nl-area" d={area} />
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
                  data-on={month >= b.s && month <= b.e ? "" : undefined}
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
