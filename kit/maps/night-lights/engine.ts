import { cleanMask, softMask } from "@/kit/maps/night-lights/mask"
import { frameStats, calibrate, veilFrame } from "@/kit/maps/night-lights/veil"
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
 *      (wide feathered edges, faded out when they would be minified), into an
 *      RGBA8 target holding r = light on the encoded log scale (decoded per
 *      FRAMES.md, bilinear over valid pixels only, cross-faded between two
 *      months), g = veil (where this month has no data), b = land mask,
 *      a = coverage. A city's no-data pixels are never filled, and at city
 *      zoom the coarse layer underneath is wiped there too (it read as
 *      dimmed light): the veil marks them, so the composite draws a fine
 *      hatch over black ("no clear view"). Pulled out to the coast, the
 *      coarse layer shows through again. The veil is the no-data mask,
 *      dilated one pixel and blurred (veil.ts), so a gap reads as cloud.
 *   2. bloom: a bright pass through the night ramp at half resolution, then
 *      Gaussian blurs at 1/2, 1/4 and 1/8 resolution; the wide halo grows as
 *      the camera pulls out, so at the coast's zoom each city glows.
 *   3. composite: land/sea ground (the page's tokens), the ramp (kit/palettes.ts
 *      `night`, as a 256×1 LUT), the glow, the veil, a faint coastline from the
 *      land mask that can draw itself west to east (the opening), a vignette
 *      into the paper and dither.
 *
 * The coarse (coast) layer is a 3×3 block mean, so its gain is calibrated in
 * the client from the data: the median, over every city and year, of the gap
 * between the city frames' 97th percentile and the coast's 97th percentile
 * inside that city's box (veil.ts `calibrate`). One offset for every year, so
 * years stay comparable.
 */

export type SafeRect = { left: number; top: number; right: number; bottom: number }
export type LabelPoint = { id: string; x: number; y: number; on: boolean }
/** Screen x = (lon − x) · scale + w / 2; screen y = (y − lat) · scale + h / 2 (CSS px). */
export type CameraState = { x: number; y: number; scale: number; w: number; h: number }
/** Colours from the page's tokens, as 0..1 RGB. */
export type EngineColours = { paper: number[]; land: number[]; coast: number[]; veil: number[] }

export type EngineOptions = {
  canvas: HTMLCanvasElement
  /** A prep.worker.ts worker the stage already made (for its WebGL probe); else the engine makes its own. */
  worker?: Worker | null
  base: string
  manifest: NightManifest
  places: NightPlace[]
  reduced: boolean
  colours: EngineColours
  /** Where it opens: a view id, a month index and the exposure. */
  view: string
  /** The view to load right after the opening one (where the camera goes next). */
  next?: string
  month: number
  exposure: number
  /** Start dark, coastline and lights hidden until sweep() (the opening). */
  hidden?: boolean
  /** The part of the canvas (CSS px) not covered by the panel or the timeline: where views are framed. */
  safe: () => SafeRect
  onLabels?: (points: LabelPoint[]) => void
  /** Every drawn frame: the camera (centre lon/lat, CSS px per degree) and the canvas size, for overlays (district outlines). */
  onCamera?: (cam: CameraState) => void
  /** Playback position (months, fractional) on every frame while playing. */
  onTime?: (pos: number) => void
  /** Playback reached its end month (index). */
  onEnd?: (at: number) => void
  /** First frame drawn with the start view's light loaded. */
  onReady?: () => void
  onLost?: () => void
}

export type Engine = {
  /** Cross-fade to month index `i` over `ms` (0: cut). Stops playback. */
  showMonth: (i: number, ms?: number) => void
  /**
   * Play from `from` to `to` (default: the last month). `rate` is in pace
   * units a second; `pace[i]` is how long month i lasts (default 1 for every
   * month), so a stretch with a higher pace plays slower.
   */
  play: (from: number, rate: number, pace?: Float32Array, to?: number) => void
  pause: () => void
  /** Fly the camera to a view (cinematic zoom-out/pan/zoom-in), or cut when `instant`. */
  flyTo: (viewId: string, instant?: boolean) => Promise<void>
  /** Animate the global exposure (0 dark … 1 full) over `ms`. */
  expose: (to: number, ms: number) => Promise<void>
  /** The opening: the coastline draws itself west to east over `ms`, the lights bloom in behind it. */
  sweep: (ms: number) => Promise<void>
  /** End the opening now: everything drawn and lit. */
  reveal: () => void
  /** Draw again (an overlay changed and needs onCamera / onLabels). */
  redraw: () => void
  destroy: () => void
}

type GL = WebGLRenderingContext | WebGL2RenderingContext
type Cam = { x: number; y: number; w: number }
type Target = { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
/** Far past either edge of any view: the reveal fronts when nothing is hidden. */
const ALL = 1e4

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
uniform sampler2D uVeilA;
uniform sampler2D uVeilB;
uniform sampler2D uMask;
uniform vec4 uA;        // frame A: origin x, y in its atlas (px), atlas w, h
uniform vec4 uB;
uniform vec2 uVA;       // veil atlas w, h for A (1 × 1 when the atlas has no gaps)
uniform vec2 uVB;
uniform vec2 uSize;     // frame w, h (px)
uniform float uT;       // 0 = A, 1 = B
uniform float uHasA;
uniform float uHasB;
uniform float uHasMask;
uniform float uFeather; // edge feather, frame px (0 = none)
uniform float uAlpha;
uniform float uK;       // frame px per device px (> 1: minified)
uniform float uGain;    // encoded-scale offset (the coarse layer's calibration)
uniform float uStale;   // this view shows another period than the month's: veil it
uniform float uPass;    // 0: base view (all channels); 1: light, mask, coverage; 2: veil; 3: wipe the light under the veil
uniform float uDrop;    // pass 3: how much of the coarse layer to wipe under this view's gaps (1 at city zoom)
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
  float sv = 0.0; float sw = 0.0; float nd = 0.0; float mx = 0.0;
  if (uK > 1.25) {
    // minified: a 2×2 box over the footprint, leaning to its brightest
    // sample so a town's point of light survives the zoom-out
    float r = 0.25 * uK;
    vec2 c = uv * uSize - 0.5;
    for (int k = 0; k < 4; k++) {
      vec2 d = vec2(k == 1 || k == 3 ? r : -r, k >= 2 ? r : -r);
      float v = texel(t, a, floor(c + d + 0.5));
      if (v > 254.5) nd += 0.25; else { sv += 0.25 * v / 254.0; sw += 0.25; mx = max(mx, v / 254.0); }
    }
    float mean = sw > 0.0001 ? sv / sw : 0.0;
    return vec2(mix(mean, mx, 0.55), nd);
  }
  for (int k = 0; k < 4; k++) {
    vec2 d = vec2(k == 1 || k == 3 ? 1.0 : 0.0, k >= 2 ? 1.0 : 0.0);
    float w = mix(1.0 - f.x, f.x, d.x) * mix(1.0 - f.y, f.y, d.y);
    float v = texel(t, a, i + d);
    if (v > 254.5) nd += w; else { sv += w * v / 254.0; sw += w; }
  }
  return vec2(sw > 0.0001 ? sv / sw : 0.0, nd);
}
float veilAt(sampler2D v, vec4 a, vec2 va, vec2 uv) {
  if (va.x < 1.5) return 0.0;
  vec2 p = a.xy + clamp(uv * uSize, vec2(0.5), uSize - 0.5);
  return texture2D(v, p / va).r;
}
void main() {
  vec2 a = uHasA > 0.5 ? sampleFrame(uTexA, uA, vUv) : vec2(0.0, 1.0);
  vec2 b = uHasB > 0.5 ? sampleFrame(uTexB, uB, vUv) : vec2(0.0, 1.0);
  float va = uHasA > 0.5 ? max(veilAt(uVeilA, uA, uVA, vUv), a.y) : 1.0;
  float vb = uHasB > 0.5 ? max(veilAt(uVeilB, uB, uVB, vUv), b.y) : 1.0;
  float wa = (1.0 - uT) * (1.0 - a.y);
  float wb = uT * (1.0 - b.y);
  float s = (wa * a.x + wb * b.x) / max(wa + wb, 0.0001);
  s = s > 0.0 ? min(1.0, s + uGain * smoothstep(0.0, 0.3, s)) : 0.0;
  float veil = max(mix(va, vb, uT), uStale);
  float m = uHasMask > 0.5 ? texture2D(uMask, vUv).r : 1.0;
  float alpha = uAlpha;
  if (uFeather > 0.0) {
    // a wide, rounded feather: the city's sharp frame melts into the coast
    vec2 e = min(vUv, 1.0 - vUv) * uSize / uFeather;
    alpha *= smoothstep(0.0, 1.0, e.x) * smoothstep(0.0, 1.0, e.y);
  }
  if (uPass < 0.5) gl_FragColor = vec4(s, veil, m, alpha);
  else if (uPass < 1.5) gl_FragColor = vec4(s, 0.0, m, alpha * (1.0 - veil));
  else if (uPass < 2.5) gl_FragColor = vec4(0.0, veil, 0.0, alpha);
  else gl_FragColor = vec4(0.0, 0.0, 0.0, alpha * veil * uDrop);
}`

// shared by the bright pass and the composite: the tone curve and the reveal
const TONE = `
uniform float uExpo;
uniform float uLift;   // extra light for small, far-off cities (grows as the camera pulls out)
uniform vec4 uLon;     // lon at the left and right edges of the canvas, the lights' front, the coastline's front
float litAt(vec2 uv) {
  float lon = mix(uLon.x, uLon.y, uv.x);
  return 1.0 - smoothstep(uLon.z - 1.8, uLon.z, lon);
}
float tone(float s, float lit) {
  s += uLift * smoothstep(0.12, 0.75, s);
  return clamp(s * uExpo * lit, 0.0, 1.0);
}`

const FS_BRIGHT = `
precision mediump float;
uniform sampler2D uScene;
uniform sampler2D uLut;
uniform float uThresh;
varying vec2 vUv;
${TONE}
void main() {
  vec4 sc = texture2D(uScene, vUv);
  float s = tone(sc.r, litAt(vUv));
  vec3 c = texture2D(uLut, vec2(s, 0.5)).rgb;
  gl_FragColor = vec4(c * smoothstep(uThresh, 0.95, s) * (1.0 - 0.9 * sc.g * sc.a) * smoothstep(0.0, 0.5, sc.a), 1.0);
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
uniform sampler2D uG3;
uniform sampler2D uLut;
uniform vec2 uPx;      // one device px in uv
uniform vec3 uGlow;    // weights of the three halos
uniform float uDpr;
uniform float uSeed;
uniform vec3 uPaper;
uniform vec3 uLand;
uniform vec3 uCoast;
uniform vec3 uVeil;
uniform vec4 uRect;    // the widest view's box on the canvas (uv: left, bottom, right, top)
uniform vec2 uCss;     // the canvas, CSS px
varying vec2 vUv;
${TONE}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main() {
  vec4 sc = texture2D(uScene, vUv);
  float cov = sc.a;
  float veil = sc.g * cov;
  float lit = litAt(vUv);
  float s = tone(sc.r, lit);
  float lon = mix(uLon.x, uLon.y, vUv.x);
  float drawn = 1.0 - smoothstep(uLon.w - 0.35, uLon.w, lon);
  // the land's tint fades out well inside the widest view's edges (no box), and in behind the coastline's front
  vec2 rim = min(vUv - uRect.xy, uRect.zw - vUv) * uCss / 90.0;
  float rimK = smoothstep(0.0, 1.0, rim.x) * smoothstep(0.0, 1.0, rim.y);
  float landK = rimK * (1.0 - smoothstep(uLon.w - 2.5, uLon.w, lon));
  // the veil marks land (or light) only, never open sea, and never the box's edge
  veil *= rimK * max(sc.b, smoothstep(0.05, 0.3, sc.r));
  vec3 ground = mix(uPaper, uLand, sc.b * cov * landK);
  vec3 light = texture2D(uLut, vec2(s, 0.5)).rgb * smoothstep(0.0, 0.5, cov);
  // where this month has no data: the layer underneath, desaturated and dimmed
  float lum = dot(light, vec3(0.2126, 0.7152, 0.0722));
  light = mix(light, vec3(lum) * 0.3, veil * 0.9);
  vec3 glow = texture2D(uG1, vUv).rgb * uGlow.x + texture2D(uG2, vUv).rgb * uGlow.y + texture2D(uG3, vUv).rgb * uGlow.z;
  // coastline: the land mask's edge, about one CSS px wide, drawn up to its front
  vec2 o = uPx * uDpr;
  vec4 tl = texture2D(uScene, vUv - vec2(o.x, 0.0));
  vec4 tr = texture2D(uScene, vUv + vec2(o.x, 0.0));
  vec4 td = texture2D(uScene, vUv - vec2(0.0, o.y));
  vec4 tu = texture2D(uScene, vUv + vec2(0.0, o.y));
  float inside = step(0.98, min(min(tl.a, tr.a), min(td.a, tu.a)));
  // an anti-aliased line along the mask's 0.5 contour: distance (CSS px) = offset / gradient
  float grad = 0.5 * (abs(tr.b - tl.b) + abs(tu.b - td.b));
  float dist = abs(sc.b - 0.5) / max(grad, 0.001);
  float edge = (1.0 - smoothstep(0.3, 1.1, dist)) * smoothstep(0.015, 0.06, grad) * inside;
  float tip = exp(-pow((lon - uLon.w + 0.25) / 0.45, 2.0));
  vec3 col = ground + light + glow;
  col += uCoast * edge * drawn * (0.55 + 1.4 * tip);
  // the veil: a fine hatch, faint, soft-edged with the veil itself
  float h = mod(gl_FragCoord.x - gl_FragCoord.y, 5.0 * uDpr);
  float line = 1.0 - smoothstep(0.45 * uDpr, 1.25 * uDpr, h);
  col = mix(col, uVeil, veil * (0.035 + 0.075 * line));
  // vignette into the paper
  vec2 v = vUv - 0.5;
  col = mix(col, uPaper, 0.6 * smoothstep(0.42, 0.9, length(v * vec2(1.15, 1.0))));
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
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
const sine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))

type AtlasState = {
  tex: WebGLTexture
  /** Blurred no-data mask, same layout; 1 × 1 (all clear) when the atlas has no gaps. */
  veil: WebGLTexture
  vw: number
  vh: number
}

type ViewState = {
  v: NightView
  area: number
  monthToFrame: Int32Array
  /** 1 where the month's frame is another period's (an annual view past its last year). */
  stale: Uint8Array
  atlases: (AtlasState | null)[]
  mask: WebGLTexture | null
  maxSide: boolean
  /** Per frame: the 97th percentile of valid lit pixels (encoded 1..254), -1 unknown; and the no-data share. */
  p97: Int16Array
  nd: Float32Array
  /** Coarse view only: per fine view id, per frame, the 97th percentile inside that view's box. */
  boxP97: Map<string, Int16Array>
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
  const greyTexture = (filter: number, w: number, h: number, px: Uint8Array) => {
    const t = texture(filter)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, px)
    return t
  }
  /** A big texture uploaded in strips of ~0.5 Mpx, yielding between them (no long task on a slow phone). */
  const greyTextureSliced = async (filter: number, w: number, h: number, px: Uint8Array) => {
    if (w * h <= 6e5) return greyTexture(filter, w, h, px)
    const t = texture(filter)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, null)
    const rows = Math.max(1, Math.floor(5e5 / w))
    for (let y = 0; y < h; y += rows) {
      const r = Math.min(rows, h - y)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, r, gl.LUMINANCE, gl.UNSIGNED_BYTE, px.subarray(y * w, (y + r) * w))
      await yieldNow()
      if (dead) break
    }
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
  const clearVeil = greyTexture(gl.NEAREST, 1, 1, new Uint8Array([0]))

  // views, coarse (largest) first; month → frame lookups
  const n = manifest.months.length
  const views: ViewState[] = manifest.views
    .map((v) => {
      const idx = new Map(v.periods.map((p, i) => [p, i]))
      const monthToFrame = new Int32Array(n).fill(-1)
      const stale = new Uint8Array(n)
      manifest.months.forEach((m, i) => {
        const k = idx.get(v.cadence === "annual" ? m.slice(0, 4) : m)
        if (k !== undefined) monthToFrame[i] = k
        else if (v.cadence === "annual" && v.periods.length) {
          // an annual layer past (or before) its years: the nearest year, veiled as not this period's
          const y = +m.slice(0, 4)
          let best = 0
          v.periods.forEach((p, j) => {
            if (Math.abs(+p - y) < Math.abs(+v.periods[best] - y)) best = j
          })
          monthToFrame[i] = best
          stale[i] = 1
        }
      })
      const [w, s, e, nn] = v.bbox
      const maxSide = v.atlases.every((a) => a.cols * v.width <= maxTex && Math.ceil(a.count / a.cols) * v.height <= maxTex)
      return {
        v,
        area: (e - w) * (nn - s),
        monthToFrame,
        stale,
        atlases: v.atlases.map(() => null),
        mask: null,
        maxSide,
        p97: new Int16Array(v.periods.length).fill(-1),
        nd: new Float32Array(v.periods.length),
        boxP97: new Map(),
      }
    })
    .sort((a, b) => b.area - a.area)
  const byId = new Map(views.map((s) => [s.v.id, s]))
  const wide = views[0]
  const [WW, , WE] = wide?.v.bbox ?? [0, 0, 1, 0]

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
  /** A decoded greyscale PNG's first channel, read back through a 2D canvas. */
  const greyOf = (img: ImageBitmap | HTMLImageElement) => {
    const w = img.width
    const h = img.height
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const ctx = c.getContext("2d", { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)
    const rgba = ctx.getImageData(0, 0, w, h).data
    if ("close" in img) img.close()
    const grey = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) grey[i] = rgba[i * 4]
    c.width = c.height = 0
    return { w, h, grey }
  }
  const yieldNow = () => new Promise<void>((r) => setTimeout(r, 0))

  /*
   * The decoding and the per-frame statistics run in a worker (prep.worker.ts)
   * so the main thread only uploads textures; where workers or OffscreenCanvas
   * are missing, or the worker fails, the same work runs here in slices.
   */
  type WorkerMsg = {
    id: number
    phase: "grey" | "done" | "error"
    w: number
    h: number
    px?: Uint8Array
    p97?: Int16Array
    nd?: Float32Array
    box?: Record<string, Int16Array>
    veil?: Uint8Array | null
    message?: string
  }
  let worker: Worker | null = o.worker ?? null
  if (!worker && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      worker = new Worker(new URL("./prep.worker.ts", import.meta.url), { type: "module" })
    } catch {
      worker = null
    }
  }
  const waiting = new Map<number, (m: WorkerMsg) => void>()
  let reqId = 0
  if (worker)
    worker.addEventListener("message", (ev: MessageEvent<WorkerMsg>) => {
      waiting.get(ev.data.id)?.(ev.data)
    })
  /** Ask the worker; `onMsg` sees every message for the request, the promise ends with "done" (or throws). */
  const ask = (req: Record<string, unknown>, onMsg: (m: WorkerMsg) => void) =>
    new Promise<WorkerMsg>((resolve, reject) => {
      const id = ++reqId
      waiting.set(id, (m) => {
        if (m.phase === "error") {
          waiting.delete(id)
          reject(new Error(m.message))
          return
        }
        onMsg(m)
        if (m.phase === "done") {
          waiting.delete(id)
          resolve(m)
        }
      })
      worker!.postMessage({ id, url: new URL(o.base + (req.file as string), location.href).href, ...req })
    })

  const jobs: (() => Promise<void>)[] = []
  const queued = new Set<string>()
  const enqueue = (s: ViewState, first: boolean) => {
    if (!s.maxSide || queued.has(s.v.id)) return
    queued.add(s.v.id)
    const list: (() => Promise<void>)[] = []
    if (s.v.mask) {
      const file = s.v.mask
      list.push(async () => {
        if (worker) {
          try {
            const m = await ask({ kind: "mask", file }, () => {})
            if (dead || !m.px) return
            s.mask = greyTexture(gl.LINEAR, m.w, m.h, m.px)
            dirty = true
            kick()
            return
          } catch (e) {
            console.warn("night-lights: worker failed, decoding on the main thread", e)
          }
        }
        const g = greyOf(await decode(file))
        if (dead || !g) return
        // clean the specks out of the coastline, then soften it so its contour runs smooth
        s.mask = greyTexture(gl.LINEAR, g.w, g.h, softMask(cleanMask(g.grey, g.w, g.h), g.w, g.h))
        dirty = true
        kick()
      })
    }
    s.v.atlases.forEach((a, i) =>
      list.push(async () => {
        if (worker) {
          const boxes =
            s === wide
              ? views.flatMap((f) => {
                  const b = f === wide ? null : boxOf(f.v, s.v)
                  return b ? [{ id: f.v.id, ...b }] : []
                })
              : []
          try {
            let up: Promise<WebGLTexture | null> | null = null
            const m = await ask({ kind: "atlas", file: a.file, first: a.first, count: a.count, cols: a.cols, fw: s.v.width, fh: s.v.height, boxes }, (g) => {
              if (g.phase !== "grey" || dead || !g.px) return
              const px = g.px
              up = greyTextureSliced(gl.NEAREST, g.w, g.h, px).then((t) => {
                if (dead) return null
                s.atlases[i] = { tex: t, veil: clearVeil, vw: 1, vh: 1 }
                dirty = true
                kick()
                return t
              })
            })
            const tex = up ? await up : null
            if (dead || !tex) return
            for (let j = 0; j < a.count; j++) {
              s.p97[a.first + j] = m.p97![j]
              s.nd[a.first + j] = m.nd![j]
            }
            for (const [id, arr] of Object.entries(m.box ?? {})) {
              let all = s.boxP97.get(id)
              if (!all) s.boxP97.set(id, (all = new Int16Array(s.v.periods.length).fill(-1)))
              for (let j = 0; j < a.count; j++) all[a.first + j] = arr[j]
            }
            if (m.veil) {
              const veil = await greyTextureSliced(gl.LINEAR, m.w, m.h, m.veil)
              if (dead) return
              s.atlases[i] = { tex, veil, vw: m.w, vh: m.h }
            }
            recalibrate()
            dirty = true
            kick()
            return
          } catch (e) {
            console.warn("night-lights: worker failed, decoding on the main thread", e)
          }
        }
        const g = greyOf(await decode(a.file))
        if (dead || !g) return
        const tex = greyTexture(gl.NEAREST, g.w, g.h, g.grey)
        s.atlases[i] = { tex, veil: clearVeil, vw: 1, vh: 1 }
        dirty = true
        kick()
        // the frames' statistics (for the coarse layer's gain) and their veils
        const { width: fw, height: fh } = s.v
        const veil = new Uint8Array(g.w * g.h)
        let gaps = false
        for (let j = 0; j < a.count; j++) {
          const k = a.first + j
          const ox = (j % a.cols) * fw
          const oy = Math.floor(j / a.cols) * fh
          const st = frameStats(g.grey, g.w, ox, oy, fw, fh)
          s.p97[k] = st.p97
          s.nd[k] = st.nd
          if (s === wide) {
            for (const f of views) {
              if (f === wide) continue
              const box = boxOf(f.v, s.v)
              if (!box) continue
              let arr = s.boxP97.get(f.v.id)
              if (!arr) s.boxP97.set(f.v.id, (arr = new Int16Array(s.v.periods.length).fill(-1)))
              arr[k] = frameStats(g.grey, g.w, ox + box.x, oy + box.y, box.w, box.h).p97
            }
          }
          if (st.nd > 0) {
            veilFrame(g.grey, veil, g.w, ox, oy, fw, fh)
            gaps = true
          }
          if (j % 6 === 5) await yieldNow()
          if (dead) return
        }
        if (gaps) s.atlases[i] = { tex, veil: greyTexture(gl.LINEAR, g.w, g.h, veil), vw: g.w, vh: g.h }
        recalibrate()
        dirty = true
        kick()
      })
    )
    if (first) jobs.unshift(...list)
    else jobs.push(...list)
  }
  /** A fine view's box in the coarse view's pixels. */
  const boxOf = (f: NightView, c: NightView) => {
    const [cw, cs, ce, cn] = c.bbox
    const [w, s, e, nn] = f.bbox
    const x = Math.max(0, Math.round(((w - cw) / (ce - cw)) * c.width))
    const x1 = Math.min(c.width, Math.round(((e - cw) / (ce - cw)) * c.width))
    const y = Math.max(0, Math.round(((cn - nn) / (cn - cs)) * c.height))
    const y1 = Math.min(c.height, Math.round(((cn - s) / (cn - cs)) * c.height))
    return x1 - x >= 4 && y1 - y >= 4 ? { x, y, w: x1 - x, h: y1 - y } : null
  }
  let gain = 0
  let gainTarget = 0
  const recalibrate = () => {
    if (!wide) return
    const pairs: { coast: number; city: number[] }[] = []
    for (const f of views) {
      if (f === wide) continue
      const arr = wide.boxP97.get(f.v.id)
      if (!arr) continue
      wide.v.periods.forEach((period, k) => {
        if (arr[k] < 0) return
        const city: number[] = []
        f.v.periods.forEach((p, j) => {
          if (p.startsWith(period) && f.p97[j] >= 0 && f.nd[j] < 0.5) city.push(f.p97[j])
        })
        if (city.length) pairs.push({ coast: arr[k], city })
      })
    }
    gainTarget = calibrate(pairs)
    kick()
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
  let scene!: Target, h1a!: Target, h1b!: Target, h2a!: Target, h2b!: Target, h3a!: Target, h3b!: Target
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
    h3a = mkTarget(Math.max(1, hw >> 2), Math.max(1, hh >> 2))
    h3b = mkTarget(Math.max(1, hw >> 2), Math.max(1, hh >> 2))
    targets = [scene, h1a, h1b, h2a, h2b, h3a, h3b]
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
    const isWide = s === views[0]
    // a city keeps a margin of its own frame's feather around it
    const scale = Math.min(sw / (e - w), sh / (no - so)) * (isWide ? 0.98 : 1.08)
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
  let playing: { pos: number; rate: number; pace?: Float32Array; to: number } | null = null
  let expo = o.exposure
  let expoAnim: { from: number; to: number; start: number; dur: number; done: () => void } | null = null
  // the reveal fronts (lon): the coastline drawn west of `drawLon`, the lights lit west of `litLon`
  let drawLon = o.hidden ? -ALL : ALL
  let litLon = o.hidden ? -ALL : ALL
  let sweepAnim: { start: number; dur: number; done: () => void } | null = null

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

  const paceAt = (p: Float32Array | undefined, pos: number) => {
    if (!p) return 1
    const i = Math.min(p.length - 1, Math.max(0, Math.floor(pos)))
    const j = Math.min(p.length - 1, i + 1)
    const f = pos - Math.floor(pos)
    return Math.max(0.05, p[i] + (p[j] - p[i]) * f)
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
    if (sweepAnim) {
      const k = Math.min(1, (now - sweepAnim.start) / sweepAnim.dur)
      // the coastline over the first 70%, the lights behind it from 22% to the end
      drawLon = WW - 0.5 + (WE - WW + 1) * sine(k / 0.7)
      litLon = WW - 2 + (WE - WW + 4) * sine((k - 0.22) / 0.78)
      if (k >= 1) {
        drawLon = litLon = ALL
        const done = sweepAnim.done
        sweepAnim = null
        done()
      } else animating = true
      dirty = true
    }
    if (Math.abs(gainTarget - gain) > 0.0005) {
      gain += (gainTarget - gain) * Math.min(1, dt * 5 || 0.2)
      animating = true
      dirty = true
    } else if (gain !== gainTarget) {
      gain = gainTarget
      dirty = true
    }
    if (playing) {
      const end = playing.to
      playing.pos = Math.min(end, playing.pos + (dt * playing.rate) / paceAt(playing.pace, playing.pos))
      fa = Math.floor(playing.pos)
      fb = Math.min(n - 1, fa + 1)
      t = playing.pos - fa
      o.onTime?.(playing.pos)
      if (playing.pos >= end) {
        playing = null
        fa = fb = end
        t = 0
        o.onEnd?.(end)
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
    if (k < 0) return { has: false, a: null as AtlasState | null, x: 0, y: 0, aw: 1, ah: 1, loaded: true, stale: 0 }
    const ai = s.v.atlases.findIndex((a) => k >= a.first && k < a.first + a.count)
    const a = s.v.atlases[ai]
    const j = k - a.first
    const rows = Math.ceil(a.count / a.cols)
    return {
      has: true,
      a: s.atlases[ai],
      x: (j % a.cols) * s.v.width,
      y: Math.floor(j / a.cols) * s.v.height,
      aw: a.cols * s.v.width,
      ah: rows * s.v.height,
      loaded: !!s.atlases[ai],
      stale: s.stale[month],
    }
  }

  const bindTarget = (target: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null)
    gl.viewport(0, 0, target ? target.w : W, target ? target.h : H)
  }

  const c = o.colours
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
    gl.uniform1i(progView.u("uVeilA"), 3)
    gl.uniform1i(progView.u("uVeilB"), 4)
    // how far out the camera is: 0 at a city, 1 at the whole coast
    const zoomOut = wide ? smooth(Math.log(0.08), Math.log(0.7), Math.log(cam.w / (WE - WW))) : 0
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
      const uT = fa === fb ? 0 : t
      bindTex(0, A.a?.tex ?? null)
      bindTex(1, B.a?.tex ?? null)
      bindTex(2, s.mask)
      bindTex(3, A.a?.veil ?? clearVeil)
      bindTex(4, B.a?.veil ?? clearVeil)
      gl.uniform4f(progView.u("uBBox"), w, so, e, no)
      gl.uniform4f(progView.u("uA"), A.x, A.y, A.aw, A.ah)
      gl.uniform4f(progView.u("uB"), B.x, B.y, B.aw, B.ah)
      gl.uniform2f(progView.u("uVA"), A.a?.vw ?? 1, A.a?.vh ?? 1)
      gl.uniform2f(progView.u("uVB"), B.a?.vw ?? 1, B.a?.vh ?? 1)
      gl.uniform2f(progView.u("uSize"), s.v.width, s.v.height)
      gl.uniform1f(progView.u("uT"), uT)
      gl.uniform1f(progView.u("uHasA"), A.has ? 1 : 0)
      gl.uniform1f(progView.u("uHasB"), B.has ? 1 : 0)
      gl.uniform1f(progView.u("uHasMask"), s.mask ? 1 : 0)
      gl.uniform1f(progView.u("uFeather"), Math.min(s.v.width, s.v.height) * (i === 0 ? 0.008 : 0.22))
      gl.uniform1f(progView.u("uAlpha"), alpha)
      gl.uniform1f(progView.u("uK"), pxPerCss / dpr)
      gl.uniform1f(progView.u("uGain"), i === 0 ? gain : 0)
      gl.uniform1f(progView.u("uStale"), (A.stale * (1 - uT) + B.stale * uT) * 0.45)
      if (i === 0) {
        // the base view writes straight in: light unweighted, its feather in coverage (the ground fades, not the cities)
        gl.disable(gl.BLEND)
        gl.uniform1f(progView.u("uPass"), 0)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.enable(gl.BLEND)
      } else {
        // light, mask and coverage where this month has data; then the veil over the whole frame
        gl.uniform1f(progView.u("uPass"), 1)
        gl.colorMask(true, false, true, true)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.uniform1f(progView.u("uPass"), 2)
        gl.colorMask(false, true, false, false)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        // at city zoom, no coarse light under the gaps (it read as dimmed light): hatch over black
        gl.uniform1f(progView.u("uPass"), 3)
        gl.uniform1f(progView.u("uDrop"), 1 - zoomOut)
        gl.colorMask(true, false, false, false)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.colorMask(true, true, true, true)
      }
      if (s.v.id === viewId || i === 0) startDrawn = true
    })
    gl.disable(gl.BLEND)

    const lonL = cam.x - cam.w / 2
    const lonR = cam.x + cam.w / 2
    const tone = (p: ReturnType<typeof compile>) => {
      // far out, a city is a few pixels: expose it a little brighter so it reads as it does up close
      gl.uniform1f(p.u("uExpo"), expo * (1 + 0.22 * zoomOut))
      gl.uniform1f(p.u("uLift"), 0.15 * zoomOut)
      gl.uniform4f(p.u("uLon"), lonL, lonR, litLon, drawLon)
    }

    // 2. bloom
    gl.useProgram(progBright.p)
    bindTarget(h1a)
    bindTex(0, scene.tex)
    bindTex(1, lut)
    gl.uniform1i(progBright.u("uScene"), 0)
    gl.uniform1i(progBright.u("uLut"), 1)
    gl.uniform1f(progBright.u("uThresh"), 0.42 - 0.18 * zoomOut)
    tone(progBright)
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
    // several narrow passes rather than one wide one: a wide tap spacing leaves blocks
    for (const r of [1, 1.5, 2]) {
      blur(h2a, h2b, r, 0)
      blur(h2b, h2a, 0, r)
    }
    blur(h2a, h3a, 0.5, 0.5) // downsample (a 4-texel average)
    for (const r of [1, 1.4, 1.8, 2.2]) {
      blur(h3a, h3b, r, 0)
      blur(h3b, h3a, 0, r)
    }

    // 3. composite
    bindTarget(null)
    gl.useProgram(progComp.p)
    bindTex(0, scene.tex)
    bindTex(1, h1a.tex)
    bindTex(2, h2a.tex)
    bindTex(3, h3a.tex)
    bindTex(4, lut)
    gl.uniform1i(progComp.u("uScene"), 0)
    gl.uniform1i(progComp.u("uG1"), 1)
    gl.uniform1i(progComp.u("uG2"), 2)
    gl.uniform1i(progComp.u("uG3"), 3)
    gl.uniform1i(progComp.u("uLut"), 4)
    gl.uniform2f(progComp.u("uPx"), 1 / W, 1 / H)
    tone(progComp)
    const g = Math.pow(Math.max(0, expo), 1.5)
    gl.uniform3f(progComp.u("uGlow"), g * (0.5 + 0.9 * zoomOut), g * (0.75 + 3.2 * zoomOut), g * (0.22 + 5 * zoomOut))
    gl.uniform1f(progComp.u("uDpr"), dpr)
    seed = (seed + 1) % 97
    gl.uniform1f(progComp.u("uSeed"), seed)
    gl.uniform3fv(progComp.u("uPaper"), c.paper)
    gl.uniform3fv(progComp.u("uLand"), c.land)
    gl.uniform3fv(progComp.u("uCoast"), c.coast)
    gl.uniform3fv(progComp.u("uVeil"), c.veil)
    if (wide) {
      const [bw, bs, be, bn] = wide.v.bbox
      const ux = (lon: number) => ((lon - cam.x) * vw.scale + cssW / 2) / cssW
      const uy = (lat: number) => ((lat - cam.y) * vw.scale + cssH / 2) / cssH
      gl.uniform4f(progComp.u("uRect"), ux(bw), uy(bs), ux(be), uy(bn))
    } else gl.uniform4f(progComp.u("uRect"), -9, -9, 9, 9)
    gl.uniform2f(progComp.u("uCss"), cssW, cssH)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    o.onCamera?.({ x: cam.x, y: cam.y, scale: vw.scale, w: cssW, h: cssH })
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
            return { id: p.id, x, y, on: x > 8 && x < cssW - 8 && y > 8 && y < cssH - 8 && lon < litLon - 1.2 }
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
    play(from, rate, pace, to = n - 1) {
      fade = null
      playing = { pos: from, rate, pace, to: Math.max(from, Math.min(n - 1, to)) }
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
      const dur = Math.min(2200, Math.max(1300, path.S * 950))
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
    sweep(ms) {
      if (sweepAnim) sweepAnim.done()
      if (o.reduced || ms <= 0 || !wide) {
        sweepAnim = null
        drawLon = litLon = ALL
        dirty = true
        kick()
        return Promise.resolve()
      }
      return new Promise((done) => {
        sweepAnim = { start: performance.now(), dur: ms, done }
        kick()
      })
    },
    reveal() {
      if (sweepAnim) {
        const done = sweepAnim.done
        sweepAnim = null
        done()
      }
      drawLon = litLon = ALL
      dirty = true
      kick()
    },
    redraw() {
      dirty = true
      kick()
    },
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      worker?.terminate()
      waiting.clear()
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
