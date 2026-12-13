import { cleanMask } from "@/kit/maps/night-lights/mask"
import { nightAt } from "@/kit/palettes"
import type { NightManifest, NightPlace, NightView } from "@/kit/maps/night-lights/types"

/*
 * The night-lights renderer: raw WebGL (a WebGL2 context when there is one,
 * else WebGL1; the shaders are GLSL ES 1.00 so one code path serves both).
 * Only ever loaded with import() from the island (stage.tsx), so none of this
 * is in the first-load JS. No dependency.
 *
 * Per frame, on demand (the loop sleeps when nothing moves, and while the map
 * is offscreen or the tab is hidden):
 *   1. scene: every view in sight, coarse first, fine city views on top
 *      (feathered edges, faded out when they would be minified), into an
 *      RGBA8 target holding r = light on the encoded log scale (decoded per
 *      FRAMES.md, bilinear over valid pixels only, cross-faded between two
 *      months), g = no-data weight, b = land mask, a = coverage;
 *   2. bloom: a bright pass through the night ramp at half resolution, two
 *      separable Gaussian blurs at 1/2 and 1/4 resolution;
 *   3. composite: land/sea ground, the ramp (kit/palettes.ts `night`, as a
 *      256×1 LUT), the glow, a faint hatch where there is no data (never
 *      filled), a faint coastline from the land mask, vignette and dither.
 */

export type SafeRect = { left: number; top: number; right: number; bottom: number }
export type LabelPoint = { id: string; x: number; y: number; on: boolean }

export type EngineOptions = {
  canvas: HTMLCanvasElement
  base: string
  manifest: NightManifest
  places: NightPlace[]
  reduced: boolean
  /** Where it opens: a view id, a month index and the exposure (0 for an opening that blooms in). */
  view: string
  /** The view to load right after the opening one (where the camera goes next). */
  next?: string
  month: number
  exposure: number
  /** The part of the canvas (CSS px) not covered by the panel or the timeline: where views are framed. */
  safe: () => SafeRect
  onLabels?: (points: LabelPoint[]) => void
  /** Playback position (months, fractional) on every frame while playing. */
  onTime?: (pos: number) => void
  onEnd?: () => void
  /** First frame drawn with the start view's light loaded. */
  onReady?: () => void
  onLost?: () => void
}

export type Engine = {
  /** Cross-fade to month index `i` over `ms` (0: cut). Stops playback. */
  showMonth: (i: number, ms?: number) => void
  /** Play from `from` to the last month at `rate` months a second. */
  play: (from: number, rate: number) => void
  pause: () => void
  /** Fly the camera to a view (cinematic zoom-out/pan/zoom-in), or cut when `instant`. */
  flyTo: (viewId: string, instant?: boolean) => Promise<void>
  /** Animate the global exposure (0 dark … 1 full) over `ms`. */
  expose: (to: number, ms: number) => Promise<void>
  destroy: () => void
}

type GL = WebGLRenderingContext | WebGL2RenderingContext
type Cam = { x: number; y: number; w: number }
type Target = { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])

const VS_FULL = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`

const VS_VIEW = `
attribute vec2 aPos;
uniform vec4 uBBox;   // west, south, east, north
uniform vec3 uCam;    // centre lon, lat, CSS px per degree
uniform vec2 uHalf;   // half the canvas, CSS px
varying vec2 vUv;     // 0..1 across the frame, v = 0 at the north edge
void main() {
  vec2 q = aPos * 0.5 + 0.5;
  vUv = vec2(q.x, 1.0 - q.y);
  vec2 ll = vec2(mix(uBBox.x, uBBox.z, q.x), mix(uBBox.y, uBBox.w, q.y));
  gl_Position = vec4((ll - uCam.xy) * uCam.z / uHalf, 0.0, 1.0);
}`

const FS_VIEW = `
precision highp float;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uMask;
uniform vec4 uA;        // frame A: origin x, y in its atlas (px), atlas w, h
uniform vec4 uB;
uniform vec2 uSize;     // frame w, h (px)
uniform float uT;       // 0 = A, 1 = B
uniform float uHasA;
uniform float uHasB;
uniform float uHasMask;
uniform float uFeather; // edge feather, frame px (0 = none)
uniform float uAlpha;
uniform float uK;       // frame px per device px (> 1: minified)
varying vec2 vUv;

float texel(sampler2D t, vec4 a, vec2 q) {
  q = clamp(q, vec2(0.0), uSize - 1.0);
  return texture2D(t, (a.xy + q + 0.5) / a.zw).r * 255.0;
}
// x: light 0..1 on the encoded log scale over valid pixels; y: no-data weight
vec2 sampleFrame(sampler2D t, vec4 a, vec2 uv) {
  vec2 p = uv * uSize - 0.5;
  vec2 i = floor(p);
  vec2 f = p - i;
  float sv = 0.0; float sw = 0.0; float nd = 0.0;
  if (uK > 1.25) {
    // minified: a 2×2 box over the footprint instead of bilinear
    float r = 0.25 * uK;
    vec2 c = uv * uSize - 0.5;
    for (int k = 0; k < 4; k++) {
      vec2 d = vec2(k == 1 || k == 3 ? r : -r, k >= 2 ? r : -r);
      float v = texel(t, a, floor(c + d + 0.5));
      if (v > 254.5) nd += 0.25; else { sv += 0.25 * v / 254.0; sw += 0.25; }
    }
  } else {
    for (int k = 0; k < 4; k++) {
      vec2 d = vec2(k == 1 || k == 3 ? 1.0 : 0.0, k >= 2 ? 1.0 : 0.0);
      float w = mix(1.0 - f.x, f.x, d.x) * mix(1.0 - f.y, f.y, d.y);
      float v = texel(t, a, i + d);
      if (v > 254.5) nd += w; else { sv += w * v / 254.0; sw += w; }
    }
  }
  return vec2(sw > 0.0001 ? sv / sw : 0.0, nd);
}
void main() {
  vec2 a = uHasA > 0.5 ? sampleFrame(uTexA, uA, vUv) : vec2(0.0, 1.0);
  vec2 b = uHasB > 0.5 ? sampleFrame(uTexB, uB, vUv) : vec2(0.0, 1.0);
  float wa = (1.0 - uT) * (1.0 - a.y);
  float wb = uT * (1.0 - b.y);
  float s = (wa * a.x + wb * b.x) / max(wa + wb, 0.0001);
  float nd = mix(a.y, b.y, uT);
  float m = uHasMask > 0.5 ? texture2D(uMask, vUv).r : 1.0;
  float alpha = uAlpha;
  if (uFeather > 0.0) {
    vec2 e = min(vUv, 1.0 - vUv) * uSize;
    alpha *= smoothstep(0.0, uFeather, min(e.x, e.y));
  }
  gl_FragColor = vec4(s, nd, m, alpha);
}`

const FS_BRIGHT = `
precision mediump float;
uniform sampler2D uScene;
uniform sampler2D uLut;
uniform float uExpo;
varying vec2 vUv;
void main() {
  float s = texture2D(uScene, vUv).r * uExpo;
  vec3 c = texture2D(uLut, vec2(s, 0.5)).rgb;
  gl_FragColor = vec4(c * smoothstep(0.4, 0.95, s), 1.0);
}`

// 9-tap Gaussian with linear sampling (5 fetches)
const FS_BLUR = `
precision mediump float;
uniform sampler2D uSrc;
uniform vec2 uDir; // texel step × direction
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uSrc, vUv).rgb * 0.2270270270;
  c += texture2D(uSrc, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uSrc, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uSrc, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(uSrc, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`

const FS_COMPOSITE = `
precision mediump float;
uniform sampler2D uScene;
uniform sampler2D uG1;
uniform sampler2D uG2;
uniform sampler2D uLut;
uniform vec2 uPx;      // one device px in uv
uniform float uExpo;
uniform float uGlow;
uniform float uDpr;
uniform float uSeed;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main() {
  vec4 sc = texture2D(uScene, vUv);
  float cov = sc.a;
  float s = sc.r * uExpo;
  vec3 ground = mix(vec3(0.010, 0.013, 0.020), vec3(0.030, 0.032, 0.040), sc.b) * cov;
  vec3 light = texture2D(uLut, vec2(s, 0.5)).rgb * cov;
  vec3 glow = (texture2D(uG1, vUv).rgb * 0.55 + texture2D(uG2, vUv).rgb * 0.85) * uGlow;
  // coastline: the land mask's edge, about one CSS px wide
  vec2 o = uPx * uDpr;
  vec4 tl = texture2D(uScene, vUv - vec2(o.x, 0.0));
  vec4 tr = texture2D(uScene, vUv + vec2(o.x, 0.0));
  vec4 td = texture2D(uScene, vUv - vec2(0.0, o.y));
  vec4 tu = texture2D(uScene, vUv + vec2(0.0, o.y));
  // only inside the data: the edge of a view is not a coast
  float inside = step(0.98, min(min(tl.a, tr.a), min(td.a, tu.a)));
  float edge = smoothstep(0.12, 0.5, abs(tr.b - tl.b) + abs(tu.b - td.b)) * inside;
  // no data: a faint diagonal hatch, never a fill
  float h = mod(gl_FragCoord.x + gl_FragCoord.y, 7.0 * uDpr);
  float hatch = (1.0 - smoothstep(0.6 * uDpr, 1.4 * uDpr, h)) * smoothstep(0.15, 0.6, sc.g) * cov;
  vec3 col = ground + light + glow;
  col += vec3(0.20, 0.24, 0.31) * edge * 0.55;
  col = mix(col, max(col, vec3(0.17, 0.18, 0.21)), hatch);
  vec2 v = vUv - 0.5;
  col *= mix(1.0, 0.78, smoothstep(0.35, 0.85, length(v * vec2(1.25, 1.0))));
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`

function compile(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram()!
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader")
    gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, "aPos")
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link")
  const loc = new Map<string, WebGLUniformLocation | null>()
  return {
    p,
    u(name: string) {
      if (!loc.has(name)) loc.set(name, gl.getUniformLocation(p, name))
      return loc.get(name)!
    },
  }
}

/** van Wijk & Nuij (2003) smooth zoom-and-pan: the camera rises, pans, then settles. */
function zoomPath(a: Cam, b: Cam) {
  const rho = Math.SQRT2
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d2 = dx * dx + dy * dy
  if (d2 < 1e-12) {
    const S = Math.log(b.w / a.w) / rho
    return { S: Math.abs(S), at: (t: number): Cam => ({ x: a.x + t * dx, y: a.y + t * dy, w: a.w * Math.exp(rho * t * S) }) }
  }
  const d1 = Math.sqrt(d2)
  const b0 = (b.w * b.w - a.w * a.w + rho ** 4 * d2) / (2 * a.w * rho * rho * d1)
  const b1 = (b.w * b.w - a.w * a.w - rho ** 4 * d2) / (2 * b.w * rho * rho * d1)
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
  const S = (r1 - r0) / rho
  return {
    S,
    at(t: number): Cam {
      const s = t * S
      const c0 = Math.cosh(r0)
      const u = (a.w / (rho * rho * d1)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0))
      return { x: a.x + u * dx, y: a.y + u * dy, w: (a.w * c0) / Math.cosh(rho * s + r0) }
    },
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3

type ViewState = {
  v: NightView
  area: number
  monthToFrame: Int32Array
  atlases: (WebGLTexture | null)[]
  mask: WebGLTexture | null
  maxSide: boolean
}

export function createEngine(o: EngineOptions): Engine | null {
  const { canvas, manifest } = o
  const attrs: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "high-performance" }
  const gl = (canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs)) as GL | null
  if (!gl) return null

  let progView, progBright, progBlur, progComp
  try {
    progView = compile(gl, VS_VIEW, FS_VIEW)
    progBright = compile(gl, VS_FULL, FS_BRIGHT)
    progBlur = compile(gl, VS_FULL, FS_BLUR)
    progComp = compile(gl, VS_FULL, FS_COMPOSITE)
  } catch (e) {
    console.warn("night-lights: WebGL shaders failed", e)
    return null
  }
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)

  const texture = (filter: number) => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  // the ramp, once, from kit/palettes.ts
  const lut = texture(gl.LINEAR)
  const lutPx = new Uint8Array(256 * 4)
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = nightAt(i / 255)
    lutPx.set([r, g, b, 255], i * 4)
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutPx)

  // views, coarse (largest) first; month → frame lookups
  const n = manifest.months.length
  const views: ViewState[] = manifest.views
    .map((v) => {
      const idx = new Map(v.periods.map((p, i) => [p, i]))
      const monthToFrame = new Int32Array(n).fill(-1)
      manifest.months.forEach((m, i) => {
        const k = idx.get(v.cadence === "annual" ? m.slice(0, 4) : m)
        if (k !== undefined) monthToFrame[i] = k
      })
      const [w, s, e, nn] = v.bbox
      const maxSide = v.atlases.every((a) => a.cols * v.width <= maxTex && Math.ceil(a.count / a.cols) * v.height <= maxTex)
      return { v, area: (e - w) * (nn - s), monthToFrame, atlases: v.atlases.map(() => null), mask: null, maxSide }
    })
    .sort((a, b) => b.area - a.area)
  const byId = new Map(views.map((s) => [s.v.id, s]))

  // ------------------------------------------------------------ loading
  let dead = false
  const decode = async (file: string) => {
    const res = await fetch(o.base + file)
    if (!res.ok) throw new Error(`${file}: ${res.status}`)
    const blob = await res.blob()
    if ("createImageBitmap" in window)
      return createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" })
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    await img.decode()
    return img
  }
  const upload = (src: ImageBitmap | HTMLImageElement, filter: number) => {
    const t = texture(filter)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, src)
    if ("close" in src) src.close()
    return t
  }
  const jobs: (() => Promise<void>)[] = []
  const queued = new Set<string>()
  const enqueue = (s: ViewState, first: boolean) => {
    if (!s.maxSide || queued.has(s.v.id)) return
    queued.add(s.v.id)
    const list: (() => Promise<void>)[] = []
    if (s.v.mask) {
      const file = s.v.mask
      list.push(async () => {
        const img = await decode(file)
        if (dead) return
        // read the pixels back to clean the specks out of the coastline
        const w = img.width
        const h = img.height
        const c = document.createElement("canvas")
        c.width = w
        c.height = h
        const ctx = c.getContext("2d", { willReadFrequently: true })
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const rgba = ctx.getImageData(0, 0, w, h).data
        const grey = new Uint8Array(w * h)
        for (let i = 0; i < w * h; i++) grey[i] = rgba[i * 4]
        const t = texture(gl.LINEAR)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, cleanMask(grey, w, h))
        s.mask = t
        dirty = true
      })
    }
    s.v.atlases.forEach((a, i) =>
      list.push(async () => {
        const img = await decode(a.file)
        if (!dead) s.atlases[i] = upload(img, gl.NEAREST)
        dirty = true
        kick()
      })
    )
    if (first) jobs.unshift(...list)
    else jobs.push(...list)
  }
  let running = 0
  const pump = () => {
    while (running < 2 && jobs.length && !dead) {
      const job = jobs.shift()!
      running++
      job()
        .catch((e) => console.warn("night-lights:", e))
        .finally(() => {
          running--
          pump()
        })
    }
  }

  // ------------------------------------------------------------ targets
  let W = 1
  let H = 1
  let cssW = 1
  let cssH = 1
  let dpr = 1
  const mkTarget = (w: number, h: number): Target => {
    const tex = texture(gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return { fb, tex, w, h }
  }
  let targets: Target[] = []
  let scene!: Target, h1a!: Target, h1b!: Target, h2a!: Target, h2b!: Target
  const resize = () => {
    const r = canvas.getBoundingClientRect()
    cssW = Math.max(1, r.width)
    cssH = Math.max(1, r.height)
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    // cap the drawing buffer at ~4.2 Mpx
    const cap = Math.sqrt(4.2e6 / (cssW * cssH * dpr * dpr))
    if (cap < 1) dpr *= cap
    W = Math.max(1, Math.round(cssW * dpr))
    H = Math.max(1, Math.round(cssH * dpr))
    canvas.width = W
    canvas.height = H
    for (const t of targets) {
      gl.deleteFramebuffer(t.fb)
      gl.deleteTexture(t.tex)
    }
    scene = mkTarget(W, H)
    const hw = Math.max(1, W >> 1)
    const hh = Math.max(1, H >> 1)
    h1a = mkTarget(hw, hh)
    h1b = mkTarget(hw, hh)
    h2a = mkTarget(Math.max(1, hw >> 1), Math.max(1, hh >> 1))
    h2b = mkTarget(Math.max(1, hw >> 1), Math.max(1, hh >> 1))
    targets = [scene, h1a, h1b, h2a, h2b]
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!flight) cam = fit(viewId)
    dirty = true
  }

  // ------------------------------------------------------------ camera
  let viewId = byId.has(o.view) ? o.view : views[0]?.v.id
  const fit = (id: string): Cam => {
    const s = byId.get(id) ?? views[0]
    const [w, so, e, no] = s.v.bbox
    const r = o.safe()
    const sw = Math.max(40, r.right - r.left)
    const sh = Math.max(40, r.bottom - r.top)
    const wide = s === views[0]
    const scale = Math.min(sw / (e - w), sh / (no - so)) * (wide ? 0.98 : 0.9)
    const x = (w + e) / 2 - ((r.left + r.right) / 2 - cssW / 2) / scale
    const y = (so + no) / 2 + ((r.top + r.bottom) / 2 - cssH / 2) / scale
    return { x, y, w: cssW / scale }
  }
  let cam: Cam = { x: 0, y: 0, w: 1 }
  let flight: { path: ReturnType<typeof zoomPath>; start: number; dur: number; done: () => void } | null = null

  // ------------------------------------------------------------ time
  let fa = o.month
  let fb = o.month
  let t = 0
  let fade: { start: number; dur: number } | null = null
  let playing: { pos: number; rate: number } | null = null
  let expo = o.exposure
  let expoAnim: { from: number; to: number; start: number; dur: number; done: () => void } | null = null

  // ------------------------------------------------------------ loop
  let dirty = true
  let raf = 0
  let visible = true
  let last = 0
  let readyFired = false
  let seed = 0

  const kick = () => {
    if (!raf && visible && !dead && !document.hidden) raf = requestAnimationFrame(frame)
  }

  const frame = (now: number) => {
    raf = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
    last = now
    let animating = false
    if (flight) {
      const k = Math.min(1, (now - flight.start) / flight.dur)
      cam = flight.path.at(easeInOut(k))
      if (k >= 1) {
        const done = flight.done
        flight = null
        done()
      } else animating = true
      dirty = true
    }
    if (expoAnim) {
      const k = Math.min(1, (now - expoAnim.start) / expoAnim.dur)
      expo = expoAnim.from + (expoAnim.to - expoAnim.from) * easeOut(k)
      if (k >= 1) {
        const done = expoAnim.done
        expoAnim = null
        done()
      } else animating = true
      dirty = true
    }
    if (playing) {
      playing.pos = Math.min(n - 1, playing.pos + dt * playing.rate)
      fa = Math.floor(playing.pos)
      fb = Math.min(n - 1, fa + 1)
      t = playing.pos - fa
      o.onTime?.(playing.pos)
      if (playing.pos >= n - 1) {
        playing = null
        fa = fb = n - 1
        t = 0
        o.onEnd?.()
      } else animating = true
      dirty = true
    } else if (fade) {
      const k = Math.min(1, (now - fade.start) / fade.dur)
      t = easeOut(k)
      if (k >= 1) {
        fade = null
        fa = fb
        t = 0
      } else animating = true
      dirty = true
    }
    if (dirty) {
      dirty = false
      draw()
    }
    if (animating) kick()
    else last = 0
  }

  const visibleWorld = () => {
    const scale = cssW / cam.w
    return { w: cam.x - cssW / 2 / scale, e: cam.x + cssW / 2 / scale, s: cam.y - cssH / 2 / scale, n: cam.y + cssH / 2 / scale, scale }
  }

  const bindTex = (unit: number, tex: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
  }

  const where = (s: ViewState, month: number) => {
    const k = s.monthToFrame[month]
    if (k < 0) return { has: false, tex: null as WebGLTexture | null, x: 0, y: 0, aw: 1, ah: 1, loaded: true }
    const ai = s.v.atlases.findIndex((a) => k >= a.first && k < a.first + a.count)
    const a = s.v.atlases[ai]
    const j = k - a.first
    const rows = Math.ceil(a.count / a.cols)
    return {
      has: true,
      tex: s.atlases[ai],
      x: (j % a.cols) * s.v.width,
      y: Math.floor(j / a.cols) * s.v.height,
      aw: a.cols * s.v.width,
      ah: rows * s.v.height,
      loaded: !!s.atlases[ai],
    }
  }

  const bindTarget = (target: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null)
    gl.viewport(0, 0, target ? target.w : W, target ? target.h : H)
  }

  const draw = () => {
    const vw = visibleWorld()
    // 1. scene
    bindTarget(scene)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(progView.p)
    gl.uniform3f(progView.u("uCam"), cam.x, cam.y, vw.scale)
    gl.uniform2f(progView.u("uHalf"), cssW / 2, cssH / 2)
    gl.uniform1i(progView.u("uTexA"), 0)
    gl.uniform1i(progView.u("uTexB"), 1)
    gl.uniform1i(progView.u("uMask"), 2)
    let startDrawn = false
    views.forEach((s, i) => {
      const [w, so, e, no] = s.v.bbox
      if (e < vw.w || w > vw.e || no < vw.s || so > vw.n) return
      const pxPerCss = s.v.width / (e - w) / vw.scale
      // a fine view drawn tiny would shimmer: hand over to the coarse one
      const alpha = i === 0 ? 1 : 1 - smooth(1.6, 3.2, pxPerCss)
      if (alpha <= 0.001) return
      let A = where(s, fa)
      let B = where(s, fb)
      if (!A.loaded && !B.loaded) return
      if (!A.loaded) A = B
      if (!B.loaded) B = A
      bindTex(0, A.tex)
      bindTex(1, B.tex)
      bindTex(2, s.mask)
      gl.uniform4f(progView.u("uBBox"), w, so, e, no)
      gl.uniform4f(progView.u("uA"), A.x, A.y, A.aw, A.ah)
      gl.uniform4f(progView.u("uB"), B.x, B.y, B.aw, B.ah)
      gl.uniform2f(progView.u("uSize"), s.v.width, s.v.height)
      gl.uniform1f(progView.u("uT"), fa === fb ? 0 : t)
      gl.uniform1f(progView.u("uHasA"), A.has ? 1 : 0)
      gl.uniform1f(progView.u("uHasB"), B.has ? 1 : 0)
      gl.uniform1f(progView.u("uHasMask"), s.mask ? 1 : 0)
      gl.uniform1f(progView.u("uFeather"), i === 0 ? 0 : Math.min(s.v.width, s.v.height) * 0.06)
      gl.uniform1f(progView.u("uAlpha"), alpha)
      gl.uniform1f(progView.u("uK"), pxPerCss / dpr)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      if (s.v.id === viewId || i === 0) startDrawn = true
    })
    gl.disable(gl.BLEND)

    // 2. bloom
    gl.useProgram(progBright.p)
    bindTarget(h1a)
    bindTex(0, scene.tex)
    bindTex(1, lut)
    gl.uniform1i(progBright.u("uScene"), 0)
    gl.uniform1i(progBright.u("uLut"), 1)
    gl.uniform1f(progBright.u("uExpo"), expo)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.useProgram(progBlur.p)
    gl.uniform1i(progBlur.u("uSrc"), 0)
    const blur = (src: Target, dst: Target, dx: number, dy: number) => {
      bindTarget(dst)
      bindTex(0, src.tex)
      gl.uniform2f(progBlur.u("uDir"), dx / src.w, dy / src.h)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    const r1 = Math.max(1, dpr * 0.9)
    blur(h1a, h1b, r1, 0)
    blur(h1b, h1a, 0, r1)
    blur(h1a, h2a, 0, 0) // downsample
    const r2 = Math.max(1, dpr * 1.6)
    blur(h2a, h2b, r2, 0)
    blur(h2b, h2a, 0, r2)
    blur(h2a, h2b, r2 * 1.8, 0)
    blur(h2b, h2a, 0, r2 * 1.8)

    // 3. composite
    bindTarget(null)
    gl.useProgram(progComp.p)
    bindTex(0, scene.tex)
    bindTex(1, h1a.tex)
    bindTex(2, h2a.tex)
    bindTex(3, lut)
    gl.uniform1i(progComp.u("uScene"), 0)
    gl.uniform1i(progComp.u("uG1"), 1)
    gl.uniform1i(progComp.u("uG2"), 2)
    gl.uniform1i(progComp.u("uLut"), 3)
    gl.uniform2f(progComp.u("uPx"), 1 / W, 1 / H)
    gl.uniform1f(progComp.u("uExpo"), expo)
    gl.uniform1f(progComp.u("uGlow"), Math.pow(expo, 1.5) * 0.85)
    gl.uniform1f(progComp.u("uDpr"), dpr)
    seed = (seed + 1) % 97
    gl.uniform1f(progComp.u("uSeed"), seed)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    if (o.onLabels) {
      o.onLabels(
        o.places
          .filter((p) => p.mapLabel !== false)
          .map((p) => {
            const s = byId.get(p.id)
            const [w, so, e, no] = s?.v.bbox ?? [0, 0, 0, 0]
            const lon = p.lon ?? (w + e) / 2
            const lat = p.lat ?? (so + no) / 2
            const x = (lon - cam.x) * vw.scale + cssW / 2
            const y = (cam.y - lat) * vw.scale + cssH / 2
            return { id: p.id, x, y, on: x > 8 && x < cssW - 8 && y > 8 && y < cssH - 8 }
          })
      )
    }
    if (!readyFired && startDrawn) {
      readyFired = true
      o.onReady?.()
    }
  }

  // ------------------------------------------------------------ wiring
  const ro = new ResizeObserver(() => {
    resize()
    kick()
  })
  ro.observe(canvas)
  const io = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
    if (visible) kick()
  })
  io.observe(canvas)
  const onVis = () => {
    if (!document.hidden) kick()
  }
  document.addEventListener("visibilitychange", onVis)
  const onLost = (e: Event) => {
    e.preventDefault()
    dead = true
    o.onLost?.()
  }
  canvas.addEventListener("webglcontextlost", onLost)

  resize()
  // the start view and the wide view first, then the rest in place order
  const startView = byId.get(viewId)
  if (startView) enqueue(startView, false)
  const nextView = o.next ? byId.get(o.next) : undefined
  if (nextView) enqueue(nextView, false)
  if (views[0]) enqueue(views[0], false)
  for (const p of o.places) {
    const s = byId.get(p.id)
    if (s) enqueue(s, false)
  }
  pump()
  kick()

  const engine: Engine = {
    showMonth(i, ms = 320) {
      playing = null
      const base = fade && t >= 0.5 ? fb : fade ? fa : fb
      if (o.reduced || ms <= 0 || base === i) {
        fa = fb = i
        t = 0
        fade = null
      } else {
        fa = base
        fb = i
        t = 0
        fade = { start: performance.now(), dur: ms }
      }
      dirty = true
      kick()
    },
    play(from, rate) {
      fade = null
      playing = { pos: from, rate }
      kick()
    },
    pause() {
      if (playing) {
        const i = Math.round(playing.pos)
        playing = null
        fa = fb = i
        t = 0
        dirty = true
        kick()
      }
    },
    flyTo(id, instant) {
      const s = byId.get(id)
      if (!s) return Promise.resolve()
      viewId = id
      enqueue(s, true)
      pump()
      const to = fit(id)
      if (flight) flight.done()
      if (instant || o.reduced) {
        flight = null
        cam = to
        dirty = true
        kick()
        return Promise.resolve()
      }
      const path = zoomPath(cam, to)
      const dur = Math.min(2000, Math.max(1200, path.S * 900))
      return new Promise((done) => {
        flight = { path, start: performance.now(), dur, done }
        kick()
      })
    },
    expose(to, ms) {
      if (expoAnim) expoAnim.done()
      if (o.reduced || ms <= 0) {
        expo = to
        expoAnim = null
        dirty = true
        kick()
        return Promise.resolve()
      }
      return new Promise((done) => {
        expoAnim = { from: expo, to, start: performance.now(), dur: ms, done }
        kick()
      })
    },
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener("visibilitychange", onVis)
      canvas.removeEventListener("webglcontextlost", onLost)
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    },
  }
  return engine
}

function smooth(a: number, b: number, x: number) {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
