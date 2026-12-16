/*
 * The night-lights engine's CPU work, off the main thread: fetch and decode
 * a frame atlas or a land mask, read its first channel, and (for an atlas)
 * each frame's statistics and veil; (for a mask) the cleaned, softened
 * coastline. The main thread only uploads the results as textures.
 *
 * It also answers whether WebGL here runs on the CPU (the probe creates a
 * context, which costs a few hundred ms under SwiftShader: here, not on the
 * page's main thread).
 *
 * Messages in:  { id, kind: "probe" }  → { id, phase: "done", soft: boolean | null } (null: can't tell here)
 *               { id, kind: "mask", url, w?, h? }
 *               { id, kind: "atlas", url, first, count, cols, fw, fh, boxes: { id, x, y, w, h }[] }
 * Messages out: { id, phase: "grey", w, h, px }            (atlas: as soon as it is decoded)
 *               { id, phase: "done", w, h, px? , p97?, nd?, box?, veil? }
 *               { id, phase: "error", message }
 */
import { cleanMask, softMask } from "@/kit/maps/night-lights/mask"
import { frameStats, veilFrame } from "@/kit/maps/night-lights/veil"

type Box = { id: string; x: number; y: number; w: number; h: number }
type Req =
  | { id: number; kind: "probe" }
  | { id: number; kind: "mask"; url: string }
  | { id: number; kind: "atlas"; url: string; first: number; count: number; cols: number; fw: number; fh: number; boxes: Box[] }

const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer)

async function grey(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" })
  const { width: w, height: h } = bmp
  const c = new OffscreenCanvas(w, h)
  const ctx = c.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new Error("no 2D context")
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const rgba = ctx.getImageData(0, 0, w, h).data
  const px = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) px[i] = rgba[i * 4]
  return { w, h, px }
}

/** true: CPU-rendered WebGL (or a major performance caveat); false: a GPU; null: no WebGL in workers here. */
function probe(): boolean | null {
  const ctx = (o?: WebGLContextAttributes) => new OffscreenCanvas(1, 1).getContext("webgl", o) as WebGLRenderingContext | null
  const gl = ctx({ failIfMajorPerformanceCaveat: true })
  if (!gl) return ctx() ? true : null
  const ext = gl.getExtension("WEBGL_debug_renderer_info")
  const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}

self.onmessage = async (ev: MessageEvent<Req>) => {
  const q = ev.data
  try {
    if (q.kind === "probe") {
      post({ id: q.id, phase: "done", soft: probe() })
      return
    }
    const g = await grey(q.url)
    if (q.kind === "mask") {
      const px = softMask(cleanMask(g.px, g.w, g.h), g.w, g.h)
      post({ id: q.id, phase: "done", w: g.w, h: g.h, px }, [px.buffer])
      return
    }
    const copy = g.px.slice()
    post({ id: q.id, phase: "grey", w: g.w, h: g.h, px: copy }, [copy.buffer])
    const p97 = new Int16Array(q.count)
    const nd = new Float32Array(q.count)
    const box: Record<string, Int16Array> = {}
    for (const b of q.boxes) box[b.id] = new Int16Array(q.count)
    const veil = new Uint8Array(g.w * g.h)
    let gaps = false
    for (let j = 0; j < q.count; j++) {
      const ox = (j % q.cols) * q.fw
      const oy = Math.floor(j / q.cols) * q.fh
      const st = frameStats(g.px, g.w, ox, oy, q.fw, q.fh)
      p97[j] = st.p97
      nd[j] = st.nd
      for (const b of q.boxes) box[b.id][j] = frameStats(g.px, g.w, ox + b.x, oy + b.y, b.w, b.h).p97
      if (st.nd > 0) {
        veilFrame(g.px, veil, g.w, ox, oy, q.fw, q.fh)
        gaps = true
      }
    }
    const transfer: Transferable[] = [p97.buffer, nd.buffer, ...Object.values(box).map((a) => a.buffer)]
    if (gaps) transfer.push(veil.buffer)
    post({ id: q.id, phase: "done", w: g.w, h: g.h, p97, nd, box, veil: gaps ? veil : null }, transfer)
  } catch (e) {
    post({ id: q.id, phase: "error", message: String(e) })
  }
}
