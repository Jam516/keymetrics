import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { deflateSync } from "node:zlib"

import { nightAt } from "@/kit/palettes"
import { readGrey } from "@/kit/maps/night-lights/png"
import type { NightManifest } from "@/kit/maps/night-lights/types"

/*
 * Server only: one night-lights frame as a coloured RGB PNG data URL, for the
 * social cards (Satori cannot run the SVG filter the static frame uses). The
 * frame is upscaled bilinearly in the encoded (log) value, coloured with the
 * kit's one `night` ramp (kit/palettes.ts), and given a soft glow (two box
 * blurs of the light added back), so a card reads like the live map. No-data
 * pixels (255) are drawn black: a card makes no claim about them.
 */

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(b: Buffer) {
  let c = 0xffffffff
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, "latin1"), data])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, c])
}
function writeRgb(w: number, h: number, rgb: Uint8Array) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1)
  const ih = Buffer.alloc(13)
  ih.writeUInt32BE(w)
  ih.writeUInt32BE(h, 4)
  ih[8] = 8
  ih[9] = 2
  return Buffer.concat([SIG, chunk("IHDR", ih), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))])
}

function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let y = 0; y < h; y++) {
    let s = 0
    for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / n
      s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

/** `base` is the URL folder under public/ (e.g. "/trends-data/<slug>/v1/"). Null if the frame is missing. */
export function nightFrameDataUrl(base: string, viewId: string, period: string, scale = 3): string | null {
  const dir = join(process.cwd(), "public", base)
  const manifestFile = join(dir, "frames.json")
  if (!existsSync(manifestFile)) return null
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as NightManifest
  const v = manifest.views.find((x) => x.id === viewId)
  if (!v) return null
  const k = v.periods.indexOf(period)
  const atlas = v.atlases.find((a) => k >= a.first && k < a.first + a.count)
  if (k < 0 || !atlas) return null
  const img = readGrey(readFileSync(join(dir, atlas.file)))
  const j = k - atlas.first
  const ox = (j % atlas.cols) * v.width
  const oy = Math.floor(j / atlas.cols) * v.height
  const at = (x: number, y: number) => {
    const val = img.data[(oy + Math.min(v.height - 1, Math.max(0, y))) * img.width + ox + Math.min(v.width - 1, Math.max(0, x))]
    return val === 255 ? 0 : val / 254
  }
  const W = v.width * scale
  const H = v.height * scale
  const t = new Float32Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const fx = (x + 0.5) / scale - 0.5
      const fy = (y + 0.5) / scale - 0.5
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const ax = fx - x0
      const ay = fy - y0
      t[y * W + x] =
        at(x0, y0) * (1 - ax) * (1 - ay) + at(x0 + 1, y0) * ax * (1 - ay) + at(x0, y0 + 1) * (1 - ax) * ay + at(x0 + 1, y0 + 1) * ax * ay
    }
  const g1 = boxBlur(t, W, H, Math.max(1, Math.round(scale * 1.5)))
  const g2 = boxBlur(g1, W, H, Math.max(2, Math.round(scale * 5)))
  const rgb = new Uint8Array(W * H * 3)
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = nightAt(Math.min(1, t[i] + 0.2 * g1[i] + 0.25 * g2[i]))
    rgb[i * 3] = r
    rgb[i * 3 + 1] = g
    rgb[i * 3 + 2] = b
  }
  return `data:image/png;base64,${writeRgb(W, H, rgb).toString("base64")}`
}
