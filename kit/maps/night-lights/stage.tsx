"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { monthLabel, shortMonthLabel as shortLabel } from "@/kit/maps/night-lights/format"
import { prepareRegions, REGION_UNIT, type RegionsFile } from "@/kit/maps/night-lights/regions"
import type { CameraState, Engine, EngineColours, LabelPoint } from "@/kit/maps/night-lights/engine"
import type { NightSeries, NightStageProps, RegionData } from "@/kit/maps/night-lights/types"

/*
 * The night-lights island. Server-rendered (the timeline, the place buttons
 * and the readout are real HTML with JS off; the static frame is `poster`),
 * then hydrated: it owns the month, the view and playback, and loads the
 * WebGL engine (engine.ts, its own chunk) with import() once the map is near
 * the viewport. Without WebGL the poster stays and the timeline still works.
 *
 * Story steps: any button inside the same .k-mapstory with data-nl-view,
 * data-nl-month or data-nl-play (MapStep `view` / `month` / `play`) moves the
 * camera and the month, or plays a stretch; the steps follow the playhead
 * (aria-current on the step whose month it is on or last passed, or the
 * step whose button was pressed, while the map stays on it). The district
 * overlay shows only while a step with `regions` (data-nl-regions) is current.
 */

/** Seconds for the timelapse, first month to last: the play button's, and the opening's. */
const PLAY_SECONDS = 18
const INTRO_SECONDS = 12.5
/** A step's `play`: ms a month. */
const STEP_MS = 120
/** The opening's coastline sweep, ms. */
const SWEEP_MS = 3400
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches

/**
 * True when WebGL would run on the CPU (SwiftShader, llvmpipe, a "software"
 * or basic-render driver) or the browser flags a major performance caveat:
 * the map would then cost seconds of main-thread time, so the stage keeps the
 * static poster and the timeline. `?nl-gl` in the URL forces WebGL (tests).
 */
function softwareGL(): boolean {
  const c = document.createElement("canvas")
  const gl = (c.getContext("webgl", { failIfMajorPerformanceCaveat: true }) ??
    c.getContext("experimental-webgl", { failIfMajorPerformanceCaveat: true })) as WebGLRenderingContext | null
  if (!gl) return true
  const ext = gl.getExtension("WEBGL_debug_renderer_info")
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}

/**
 * The same question asked in the engine's worker (prep.worker.ts), so the
 * probe's context creation (hundreds of ms under SwiftShader) stays off the
 * main thread; on the main thread only where workers can't tell.
 */
function probeGL(worker: Worker | null): Promise<boolean> {
  if (new URLSearchParams(location.search).has("nl-gl")) return Promise.resolve(false)
  if (!worker) return Promise.resolve(softwareGL())
  return new Promise((resolve) => {
    const id = -1
    const done = (soft: boolean) => {
      worker.removeEventListener("message", on)
      resolve(soft)
    }
    const on = (ev: MessageEvent<{ id: number; soft?: boolean | null; phase: string }>) => {
      if (ev.data.id !== id) return
      done(ev.data.phase === "done" && typeof ev.data.soft === "boolean" ? ev.data.soft : softwareGL())
    }
    worker.addEventListener("message", on)
    worker.postMessage({ id, kind: "probe" })
  })
}

function makeWorker(): Worker | null {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return null
  try {
    return new Worker(new URL("./prep.worker.ts", import.meta.url), { type: "module" })
  } catch {
    return null
  }
}

/** Run `fn` when the main thread is idle (at most `ms` later); returns a cancel. */
function whenIdle(fn: () => void, ms: number) {
  if ("requestIdleCallback" in window) {
    const h = window.requestIdleCallback(fn, { timeout: ms })
    return () => window.cancelIdleCallback(h)
  }
  const h = setTimeout(fn, 200)
  return () => clearTimeout(h)
}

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

/**
 * The timeline's line on a log scale (growth reads as a slope, a dip as a
 * dent), in a viewBox of months × 100: the place's light, its area, the
 * expected line and the shortfall between them.
 */
function lineGeometry(line: NightSeries | undefined) {
  if (!line) return null
  const exp = line.expected ?? []
  const pos = [...line.values, ...exp].filter((v): v is number => v !== null && v > 0)
  if (!pos.length) return null
  const lo = Math.log10(Math.min(...pos))
  const hi = Math.log10(Math.max(...pos))
  const y = (v: number) => 92 - ((Math.log10(Math.max(v, 1e-9)) - lo) / Math.max(1e-9, hi - lo)) * 84
  const ok = (v: number | null | undefined): v is number => v !== null && v !== undefined && v > 0
  const f = (v: number) => v.toFixed(1)
  let path = ""
  let area = ""
  let run: [number, string][] = []
  const close = () => {
    if (run.length) area += `M${run[0][0]} 100L${run.map(([i, yy]) => `${i} ${yy}`).join("L")}L${run[run.length - 1][0]} 100Z`
    run = []
  }
  line.values.forEach((v, i) => {
    if (!ok(v)) return close()
    const yy = f(y(v))
    path += `${run.length ? "L" : "M"}${i} ${yy}`
    run.push([i, yy])
  })
  close()
  // expected: dashed, one segment per run of months it covers
  let expected = ""
  let prev = false
  exp.forEach((v, i) => {
    if (!ok(v)) return void (prev = false)
    expected += `${prev ? "L" : "M"}${i} ${f(y(v))}`
    prev = true
  })
  // the shortfall: between the expected line (above) and min(actual, expected), per run where both exist
  let short = ""
  let pair: number[] = []
  const flush = () => {
    if (pair.length > 1 && pair.some((i) => line.values[i]! < exp[i]!)) {
      const top = pair.map((i) => `${i} ${f(y(exp[i]!))}`)
      const bot = pair
        .slice()
        .reverse()
        .map((i) => `${i} ${f(y(Math.min(line.values[i]!, exp[i]!)))}`)
      short += `M${top.join("L")}L${bot.join("L")}Z`
    }
    pair = []
  }
  line.values.forEach((v, i) => (ok(v) && ok(exp[i]) ? pair.push(i) : flush()))
  flush()
  const expIdx = exp.flatMap((v, i) => (ok(v) ? [i] : []))
  return {
    path,
    area,
    expected,
    short,
    /** y (0..100) of the actual and expected line at month i, or null. */
    at: (i: number) => ({ a: ok(line.values[i]) ? y(line.values[i]!) : null, e: ok(exp[i]) ? y(exp[i]!) : null }),
    expFirst: expIdx[0] ?? -1,
    expLast: expIdx[expIdx.length - 1] ?? -1,
  }
}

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
  const [rdata, setRdata] = useState<RegionData | null>(p.regions?.data ?? null)

  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const head = useRef<HTMLSpanElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const lineBox = useRef<HTMLDivElement>(null)
  const expRow = useRef<HTMLSpanElement>(null)
  const labels = useRef(new Map<string, HTMLSpanElement>())
  const rgG = useRef<SVGGElement>(null)
  const rgCall = useRef<HTMLSpanElement>(null)
  const rgBox = useRef<{ l: number; r: number; t: number; b: number } | null>(null)
  const rgOnRef = useRef(false)
  const rgSvg = useRef<SVGSVGElement>(null)
  /** The step whose button was pressed: current while the map stays on its month and view. */
  const pinned = useRef<HTMLElement | null>(null)
  /** Bumped by every step click: a click on a step at the map's month and view changes neither. */
  const [stepTick, setStepTick] = useState(0)
  const rgView = useRef<[number, number, number, number] | null>(null)
  const rgAt = useRef<{ x: number; y: number } | null>(null)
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

  /** A step's `play`: months a..z at STEP_MS a month; a cut to z under reduced motion. */
  const playRange = (a: number, z: number) => {
    takeOver()
    const e = engine.current
    if (!e || reduced.current) return go(z, 0)
    e.showMonth(a, 0)
    setM(a)
    setHead(a)
    setPlaying(true)
    e.play(a, 1000 / STEP_MS, undefined, z)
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
    /** The part of the canvas no control covers (the place buttons, the timeline, the panel), CSS px. */
    const safe = () => {
      const c = cv.getBoundingClientRect()
      const r = { left: 0, top: 0, right: c.width, bottom: c.height }
      const pad = 16
      const top = el.querySelector(".k-nl-places")?.getBoundingClientRect()
      const time = el.querySelector(".k-nl-time")?.getBoundingClientRect()
      if (top) r.top = top.bottom - c.top + pad
      if (time) r.bottom = time.top - c.top - pad
      if (isDesktop()) {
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
     * spot that stays inside the safe area (never under the panel, the place
     * buttons or the timeline), covers no other lit point and meets no label
     * already placed (the district callout included); a label that fits
     * nowhere hides rather than overlap.
     */
    type Box = { l: number; r: number; t: number; b: number }
    const pills = new Map<string, number>()
    const onLabels = (pts: LabelPoint[]) => {
      const sr = safe()
      const shown = pts
        .filter((pt) => pt.on && labels.current.has(pt.id))
        .sort((a, b) => (b.id === p.start.view ? 1 : 0) - (a.id === p.start.view ? 1 : 0) || a.x - b.x)
      const pill = (id: string) => {
        let w = pills.get(id)
        if (!w) pills.set(id, (w = (labels.current.get(id)!.firstElementChild as HTMLElement | null)?.offsetWidth || 72))
        return w
      }
      const placed: Box[] = rgOnRef.current && rgBox.current ? [rgBox.current] : []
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
          bx.l > sr.left - 8 &&
          bx.r < sr.right + 8 &&
          bx.t > sr.top - 8 &&
          bx.b < sr.bottom + 8 &&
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

    /** The district overlay follows the camera: one transform for the outlines, the callout kept in the safe area. */
    const onCamera = (cam: CameraState) => {
      const g = rgG.current
      const v = rgView.current
      if (!g || !v) return
      const [w, , , nn] = v
      const k = cam.scale / REGION_UNIT
      const tx = (w - cam.x) * cam.scale + cam.w / 2
      const ty = (cam.y - nn) * cam.scale + cam.h / 2
      g.setAttribute("transform", `matrix(${k.toFixed(5)} 0 0 ${k.toFixed(5)} ${tx.toFixed(1)} ${ty.toFixed(1)})`)
      const c = rgCall.current
      const at = rgAt.current
      if (c && at) {
        const sr = safe()
        const cw = c.offsetWidth || 120
        const ch = (c.offsetHeight || 28) / 2
        const x = Math.min(Math.max(tx + at.x * k, sr.left + cw / 2), sr.right - cw / 2)
        const y = Math.min(Math.max(ty + at.y * k, sr.top + ch), sr.bottom - ch)
        c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
        rgBox.current = { l: x - cw / 2, r: x + cw / 2, t: y - ch, b: y + ch }
      }
    }

    /*
     * The opening (never under reduced motion; any touch, click or key ends
     * it): black, then the coastline draws itself west to east with the
     * cities lighting up behind it (Dakar first, Lagos last), the camera
     * glides down to the start view, and the timelapse runs 2012 to the end,
     * slowing through the long outage periods and holding on the start month.
     * It waits until the timeline card is in view, so the month ticks where
     * the reader can see it.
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
      // a CPU-rendered map would block the page for seconds: keep the poster and the timeline
      const worker = makeWorker()
      // probe first: a CPU-rendered page never downloads the engine
      const soft = await probeGL(worker)
      if (cancelled || soft) {
        worker?.terminate()
        if (soft) el.dataset.gl = "soft"
        return
      }
      const mod = await import("@/kit/maps/night-lights/engine")
      if (cancelled) {
        worker?.terminate()
        return
      }
      const paper = tokenRgb(el, "--k-paper", [0.02, 0.024, 0.03])
      const colours: EngineColours = {
        paper,
        land: mixRgb(paper, tokenRgb(el, "--k-rule", [0.15, 0.16, 0.19]), 0.25),
        coast: tokenRgb(el, "--k-grey", [0.29, 0.32, 0.36]),
        veil: tokenRgb(el, "--k-ink-2", [0.76, 0.78, 0.81]),
      }
      const e = mod.createEngine({
        canvas: cv,
        worker,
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
        onCamera,
        onTime: (pos) => {
          setHead(pos)
          setM(Math.floor(pos))
        },
        onEnd: (at) => {
          introPlay.current = false
          setPlaying(false)
          setM(at)
          setHead(at)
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
        worker?.terminate()
        el.dataset.gl = "none"
        return
      }
      engine.current = e
      // the district outlines: never in the page (path data would weigh it twice, HTML and RSC); fetched with the engine
      const spec = p.regions?.spec
      const bbox = manifest.views.find((v) => v.id === spec?.view)?.bbox
      if (spec && bbox && !p.regions?.data?.shapes.length)
        fetch(spec.url)
          .then((r) => (r.ok ? (r.json() as Promise<RegionsFile>) : null))
          .then((f) => {
            if (f && !cancelled) setRdata(prepareRegions(f, spec, bbox))
          })
          .catch(() => {})
    }

    // the engine boots once the stage is near the viewport and the main thread is idle
    let unIdle = () => {}
    const near = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) {
          near.disconnect()
          unIdle = whenIdle(() => void start(), 2000)
        }
      },
      { rootMargin: "400px 0px" }
    )
    near.observe(el)
    const time = el.querySelector(".k-nl-time") ?? el
    const inView = new IntersectionObserver(
      (es) => {
        const v = es.some((x) => x.isIntersecting && x.intersectionRatio >= 0.85)
        if (v && !seen) {
          seen = true
          inView.disconnect()
          if (ready) void runIntro()
        }
      },
      { threshold: [0.5, 0.9, 1] }
    )
    inView.observe(time)

    // story steps: buttons with data-nl-view / data-nl-month / data-nl-play in the same MapStory
    const onStep = (ev: Event) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-nl-view],[data-nl-month],[data-nl-play]")
      if (!b || !story?.contains(b)) return
      story.querySelectorAll("[data-nl-view],[data-nl-month],[data-nl-play]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)))
      pinned.current = b.closest<HTMLElement>(".k-mapstory-step")
      setStepTick((t) => t + 1)
      const m = b.dataset.nlMonth
      const v = b.dataset.nlView
      const pl = b.dataset.nlPlay?.split(":").map((x) => months.indexOf(x))
      if (m && !pl) {
        const i = months.indexOf(m)
        if (i >= 0) go(i, 600)
      }
      if (v) fly(v)
      if (pl && pl[0] >= 0 && pl[1] >= pl[0]) playRange(pl[0], pl[1])
      // phone: the sheet slides back down to its peek, so the map is in sight
      if (!isDesktop()) story.querySelector(".k-mapstory-sheet")?.scrollTo({ top: 0, behavior: reduced.current ? "auto" : "smooth" })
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
      unIdle()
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

  /*
   * The steps follow the playhead: a step is current from its month until
   * the next step's month, for a year at most (so a month far from every
   * step lights none); its view breaks a tie between steps on one month. A
   * step whose button was pressed stays current while the map stays on its
   * month and view (two steps can share a month). The district overlay
   * follows: on only while a step with `regions` is current (else, with no
   * such step in the story, whenever its view is shown in its `months`).
   */
  useEffect(() => {
    const story = root.current?.closest<HTMLElement>(".k-mapstory")
    if (!story) return
    const steps = [...story.querySelectorAll<HTMLElement>(".k-mapstory-step[data-nl-at]")]
    const at = steps.map((s) => months.indexOf(s.dataset.nlAt ?? ""))
    let best: HTMLElement | null = null
    let score = -1
    const pin = pinned.current
    if (pin && pin.dataset.nlAt === months[month] && (!pin.dataset.nlStepView || pin.dataset.nlStepView === view)) best = pin
    else pinned.current = null
    if (!best)
      for (const [k, s] of steps.entries()) {
      const i = at[k]
      if (i < 0 || i > month) continue
      const next = Math.min(i + 12, ...at.filter((j) => j > i))
      if (month >= next) continue
      const sc = i * 2 + (s.dataset.nlStepView === view ? 1 : 0)
      if (sc > score) {
        score = sc
        best = s
      }
    }
    const scoped = !!story.querySelector(".k-mapstory-step[data-nl-regions]")
    const rgOn =
      live &&
      !!rdata &&
      view === rdata.view &&
      (scoped ? !!best?.hasAttribute("data-nl-regions") : !rdata.months || rdata.months.includes(months[month]))
    if (rgOnRef.current !== rgOn) {
      rgOnRef.current = rgOn
      for (const n of [rgSvg.current, rgCall.current]) n?.toggleAttribute("data-on", rgOn)
      engine.current?.redraw()
    }
    if (!live) return
    for (const s of steps) {
      if (s === best) s.setAttribute("aria-current", "step")
      else s.removeAttribute("aria-current")
    }
    // while it plays, the desktop panel keeps the current step in sight (the panel scrolls, never the page)
    const list = story.querySelector<HTMLElement>(".k-mapstory-steps")
    if (best && list && playing && isDesktop() && list.scrollHeight > list.clientHeight) {
      const lr = list.getBoundingClientRect()
      const br = best.getBoundingClientRect()
      if (br.top < lr.top || br.bottom > lr.bottom)
        list.scrollTo({ top: list.scrollTop + br.top - lr.top - 16, behavior: reduced.current ? "auto" : "smooth" })
    }
  }, [month, view, live, playing, months, rdata, stepTick])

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
  const geo = lineGeometry(line)
  const noteI = line?.note ? months.indexOf(line.note.month) : -1
  const noteAt = geo && noteI >= 0 ? geo.at(noteI) : null
  const hasExp = !!(geo && geo.expected && line?.expectedLabel)

  /*
   * The line's direct labels, placed once the line has a size: the note sits
   * above both lines over its own width, right of its month (else left); the
   * expected line's label sits on the dashed line, above it at its end (else
   * at its start), never over the note or the line's own label. With no room
   * (or no JS) the expected label stays in the line's label row.
   */
  useLayoutEffect(() => {
    const box = lineBox.current
    if (!box || !geo) return
    const place = () => {
      const W = box.clientWidth
      const H = box.clientHeight
      const X = (i: number) => (i / Math.max(1, last)) * W
      const Y = (v: number) => (v / 100) * H
      /** The highest point (smallest y, px) of either line between x0 and x1. */
      const ceil = (x0: number, x1: number) => {
        let m = Infinity
        const i0 = Math.max(0, Math.floor((x0 / W) * last) - 1)
        const i1 = Math.min(last, Math.ceil((x1 / W) * last) + 1)
        for (let i = i0; i <= i1; i++) {
          const { a, e } = geo.at(i)
          if (a !== null) m = Math.min(m, Y(a))
          if (e !== null) m = Math.min(m, Y(e))
        }
        return m
      }
      type B = { l: number; r: number; t: number; b: number }
      const hit = (a: B, b: B) => a.l < b.r + 6 && a.r > b.l - 6 && a.t < b.b + 2 && a.b > b.t - 2
      const obstacles: B[] = []
      const note = box.querySelector<HTMLElement>(".k-nl-note")
      const dot = box.querySelector<HTMLElement>(".k-nl-note-dot")
      if (note && noteAt && noteI >= 0) {
        const w = note.offsetWidth
        const h = note.offsetHeight
        const x = X(noteI)
        // end-anchored left of its tick (the playhead on the note's month never crosses it), else right of it
        const tries = [x - 6 - w, x + 6].map((l) => {
          const lc = Math.max(0, Math.min(W - w, l))
          const top = Math.min(ceil(lc, lc + w), Y(Math.min(noteAt.a ?? 100, noteAt.e ?? 100))) - 5 - h
          return { l: lc, r: lc + w, t: top, b: top + h }
        })
        const clear = (b: B) => b.t >= 0 && (b.r <= x - 4 || b.l >= x + 4) && !obstacles.some((o) => hit(b, o))
        const b = tries.find(clear) ?? tries.reduce((p, q) => (q.t > p.t ? q : p))
        b.t = Math.max(0, b.t)
        b.b = b.t + h
        note.style.right = "auto"
        note.style.left = `${b.l}px`
        note.style.top = `${b.t}px`
        note.dataset.placed = ""
        obstacles.push(b)
        if (dot && noteAt.a !== null) {
          dot.style.left = `${x}px`
          dot.style.top = `${Y(noteAt.a)}px`
          // the tick from the note down to the line's top at the month
          dot.style.setProperty("--tick", `${Math.max(0, Y(noteAt.a) - b.b - 2)}px`)
        }
      }
      const lab = box.querySelector<HTMLElement>(".k-nl-exp-label")
      const row = expRow.current
      if (lab && row) {
        const w = lab.offsetWidth
        const h = lab.offsetHeight
        const cands: B[] = []
        if (geo.expLast >= 0) {
          const l = Math.max(0, X(geo.expLast) - w)
          const t = ceil(l, l + w) - 4 - h
          cands.push({ l, r: l + w, t, b: t + h })
        }
        if (geo.expFirst >= 0) {
          const l = Math.min(W - w, X(geo.expFirst) + 2)
          const t = ceil(l, l + w) - 4 - h
          cands.push({ l, r: l + w, t, b: t + h })
        }
        const fit = cands.find((b) => b.t >= 0 && b.l >= 0 && b.r <= W && !obstacles.some((o) => hit(b, o)))
        if (fit) {
          lab.style.left = `${fit.l}px`
          lab.style.top = `${fit.t}px`
          lab.dataset.placed = ""
          row.hidden = true
        } else {
          delete lab.dataset.placed
          row.hidden = false
        }
      }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(box)
    return () => ro.disconnect()
    // placed again only when the line changes or resizes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line])

  // the year axis: each label centred in its year, a tick at each January
  const years = months.flatMap((m, i) => {
    if (!m.endsWith("-01") && i !== 0) return []
    let j = i
    while (j + 1 <= last && months[j + 1].slice(0, 4) === m.slice(0, 4)) j++
    return [{ y: m.slice(0, 4), i, j }]
  })
  const firstYear = years[0] ? +years[0].y : 0
  const inBand = bands.find((b) => month >= b.s && month <= b.e)
  const cur = manifest.views.find((v) => v.id === view)
  const cloudy = !!cur?.clear && cur.clear[month] === false
  const anyCloud = manifest.views.some((v) => v.clear?.some((c) => !c))
  const valueText = `${monthLabel(months[month])}${inBand ? `, ${inBand.label}` : ""}${cloudy ? ", too cloudy to see" : ""}`

  // the district overlay's geometry for onCamera (whether it shows is the step effect's call)
  useEffect(() => {
    rgView.current = rdata ? (manifest.views.find((v) => v.id === rdata.view)?.bbox ?? null) : null
    rgAt.current = rdata?.callout ?? null
    engine.current?.redraw()
  }, [rdata, manifest])

  return (
    <div ref={root} className="k-nl" data-live={live ? "" : undefined} data-view={view}>
      <p className="k-sr">{alt}</p>
      <div className="k-nl-map">
        <div className="k-nl-poster">{poster}</div>
        <canvas ref={canvas} className="k-nl-canvas" aria-hidden="true" />
        {rdata ? (
          <svg ref={rgSvg} className="k-nl-regions" aria-hidden="true">
            <g ref={rgG} className="k-nl-rg">
              {rdata.shapes.map((r, i) => (
                <path
                  key={i}
                  d={r.d}
                  data-ranked={r.dim !== null ? "" : undefined}
                  style={r.dim !== null ? { ["--rg" as string]: (Math.max(0, -r.dim) / rdata.maxDim).toFixed(3) } : undefined}
                />
              ))}
            </g>
          </svg>
        ) : null}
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
          {rdata?.callout ? (
            <span ref={rgCall} className="k-nl-rg-callout">
              <span>
                <b>{rdata.callout.text}</b>
                {rdata.caption ? <small>{rdata.caption}</small> : null}
              </span>
            </span>
          ) : null}
        </div>
        <p className="k-nl-cloud" data-on={cloudy ? "" : undefined} aria-hidden="true">
          Too cloudy to see this month
        </p>
      </div>
      {rdata?.list.length ? (
        <ul className="k-sr" aria-label={rdata.label} data-k-data="">
          {rdata.list.map((r) => (
            <li key={r.name} data-k-row="">
              {r.name}: {r.value}
            </li>
          ))}
        </ul>
      ) : null}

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
        {line && geo ? (
          <p className="k-nl-line-label" aria-hidden="true">
            {line.label}
            {hasExp ? (
              <span ref={expRow} className="k-nl-exp-row">
                {" "}
                <i />
                {line.expectedLabel}
              </span>
            ) : null}
          </p>
        ) : null}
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
          {line && geo ? (
            <div ref={lineBox} className="k-nl-line" aria-hidden="true">
              <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none">
                {geo.short ? <path className="k-nl-short" d={geo.short} /> : null}
                <path className="k-nl-area" d={geo.area} />
                <path d={geo.path} />
                {geo.expected ? <path className="k-nl-exp" d={geo.expected} /> : null}
              </svg>
              {/* the months already played: the same line, lit, clipped at the playhead */}
              <svg className="k-nl-lit" viewBox={`0 0 ${last} 100`} preserveAspectRatio="none">
                <path className="k-nl-area" d={geo.area} />
                <path d={geo.path} />
              </svg>
              {hasExp ? <span className="k-nl-exp-label">{line.expectedLabel}</span> : null}
              {line.note && noteAt ? (
                <>
                  <span className="k-nl-note-dot" style={{ left: `${at(noteI)}%`, top: `${(noteAt.a ?? 50).toFixed(1)}%` }} />
                  <span
                    className="k-nl-note"
                    style={noteI > last / 2 ? { right: `${(100 - at(noteI)).toFixed(2)}%` } : { left: `${at(noteI).toFixed(2)}%` }}
                  >
                    {line.note.text}
                  </span>
                </>
              ) : null}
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
          {years.map(({ y, i, j }) => (
            <span
              key={y}
              style={{ left: `${at((i + j) / 2)}%` }}
              data-major={(+y - firstYear) % 3 === 0 ? "" : undefined}
              data-short={j - i < 5 ? "" : undefined}
            >
              {y}{" "}
            </span>
          ))}
          {years.slice(1).map(({ y, i }) => (
            <i key={`t${y}`} style={{ left: `${at(i - 0.5)}%` }} />
          ))}
        </div>
        {line?.note ? <p className="k-sr">{line.note.text}</p> : null}
        {bands.length ? (
          <ul className="k-sr" aria-label={p.outagesLabel} data-k-data="">
            {bands.map((b) => (
              <li key={`${b.start}-${b.kind}-sr`} data-k-row="">
                {b.label}: {shortLabel(b.start)} to {shortLabel(b.end)} (
                {b.kind === "overnight" ? "overnight cuts" : b.kind === "evening" ? "cuts outside the night" : "hours not known"})
              </li>
            ))}
          </ul>
        ) : null}
        {bands.length || anyCloud ? (
          <p className="k-nl-key" aria-hidden="true">
            {bands.length ? <b>{p.outagesLabel}</b> : null}
            {(["overnight", "evening", "unknown"] as const)
              .filter((k) => bands.some((b) => b.kind === k))
              .map((k) => (
                <span key={k} data-kind={k}>
                  {k === "overnight" ? "overnight cuts" : k === "evening" ? "not overnight" : "hours unknown"}
                </span>
              ))}
            {anyCloud ? <span data-kind="cloud">no clear view (cloud)</span> : null}
          </p>
        ) : null}
      </div>
    </div>
  )
}
