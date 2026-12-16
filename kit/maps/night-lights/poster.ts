import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { cleanMask } from "@/kit/maps/night-lights/mask"
import { readGrey, writeRGB } from "@/kit/maps/night-lights/png"
import { veilFrame } from "@/kit/maps/night-lights/veil"
import type { NightManifest, NightView } from "@/kit/maps/night-lights/types"

/*
 * The static poster's frames as real files (server only). One RGB PNG per
 * view and period holds everything the poster draws: R = light (encoded,
 * 0 where there is no data), G = the no-data veil (veil.ts, as the WebGL
 * map), B = the cleaned land mask (the coastline). The poster's SVG filters
 * split the channels, so a frame is one small request.
 *
 * Served by app/(trends)/trends/[slug]/night/[file]/route.ts at
 * /trends/<slug>/night/<sub>--<view>--<period>--<hash>.png when the frames
 * live under public/trends-data/<slug>/<sub>/ (prerendered for every poster
 * a project's story declares: poster-params.ts); `hash` is frames.json's, so
 * the file is immutable. Frames elsewhere fall back to a data URL.
 */

const cache = new Map<string, { m: NightManifest; hash: string } | null>()

/** frames.json under public/ and its content hash (8 hex). */
export function loadManifest(base: string) {
  if (cache.has(base) && process.env.NODE_ENV === "production") return cache.get(base)!
  const file = join(process.cwd(), "public", base, "frames.json")
  if (!existsSync(file)) return null
  const text = readFileSync(file, "utf8")
  const out = { m: JSON.parse(text) as NightManifest, hash: createHash("sha256").update(text).digest("hex").slice(0, 8) }
  cache.set(base, out)
  return out
}

/** "/trends-data/<slug>/<sub>/" → its parts, or null when frames live elsewhere. */
function parseBase(base: string) {
  const m = base.match(/^\/trends-data\/([a-z0-9-]+)\/([a-z0-9-]+(?:\/[a-z0-9-]+)*)\/$/)
  return m ? { slug: m[1], sub: m[2] } : null
}

const period = (v: NightView, month: string) => (v.cadence === "annual" ? month.slice(0, 4) : month)

/** The poster frame of `view` for `month`: R light, G veil, B land; null if the frame is missing. */
export function posterPng(base: string, viewId: string, month: string): Buffer | null {
  const man = loadManifest(base)
  const v = man?.m.views.find((x) => x.id === viewId)
  if (!v) return null
  const k = v.periods.indexOf(period(v, month))
  const atlas = v.atlases.find((a) => k >= a.first && k < a.first + a.count)
  if (k < 0 || !atlas) return null
  const file = join(process.cwd(), "public", base, atlas.file)
  if (!existsSync(file)) return null
  const img = readGrey(readFileSync(file))
  const j = k - atlas.first
  const ox = (j % atlas.cols) * v.width
  const oy = Math.floor(j / atlas.cols) * v.height
  const veil = new Uint8Array(img.data.length)
  veilFrame(img.data, veil, img.width, ox, oy, v.width, v.height)
  let land: Uint8Array | null = null
  if (v.mask && existsSync(join(process.cwd(), "public", base, v.mask))) {
    const m = readGrey(readFileSync(join(process.cwd(), "public", base, v.mask)))
    if (m.width === v.width && m.height === v.height) land = cleanMask(m.data, m.width, m.height)
  }
  const rgb = new Uint8Array(v.width * v.height * 3)
  for (let y = 0; y < v.height; y++)
    for (let x = 0; x < v.width; x++) {
      const i = (oy + y) * img.width + ox + x
      const o = (y * v.width + x) * 3
      const val = img.data[i]
      rgb[o] = val === 255 ? 0 : val
      // the veil in 16 steps: it only masks a faint hatch, and the file shrinks by a third
      rgb[o + 1] = Math.round(veil[i] / 17) * 17
      rgb[o + 2] = land ? land[y * v.width + x] : 255
    }
  return writeRGB(v.width, v.height, rgb)
}

/** The file name the route serves for a poster frame (null: no URL for this base). */
export function posterFileName(base: string, viewId: string, month: string) {
  const b = parseBase(base)
  const man = loadManifest(base)
  const v = man?.m.views.find((x) => x.id === viewId)
  if (!b || !man || !v) return null
  return `${b.sub.replace(/\//g, "~")}--${viewId}--${period(v, month)}--${man.hash}.png`
}

/** The poster frame's URL: the route's file, or a data URL when the frames live outside public/trends-data/<slug>/. */
export function posterSrc(base: string, viewId: string, month: string): string | null {
  const b = parseBase(base)
  const name = posterFileName(base, viewId, month)
  if (b && name) return `/trends/${b.slug}/night/${name}`
  const png = posterPng(base, viewId, month)
  return png ? `data:image/png;base64,${png.toString("base64")}` : null
}

/** The route's side: a file name back to the frame's PNG, or null (stale hash, unknown view or period). */
export function posterFromFile(slug: string, file: string): Buffer | null {
  const m = file.match(/^([a-z0-9~-]+?)--([a-z0-9-]+)--(\d{4}(?:-\d{2})?)--([0-9a-f]{8})\.png$/)
  if (!m || !/^[a-z0-9-]+$/.test(slug)) return null
  const base = `/trends-data/${slug}/${m[1].replace(/~/g, "/")}/`
  const man = loadManifest(base)
  if (!man || man.hash !== m[4]) return null
  const v = man.m.views.find((x) => x.id === m[2])
  if (!v || !v.periods.includes(m[3])) return null
  // an annual view's period is a year: any month of it draws the same frame
  return posterPng(base, m[2], v.cadence === "annual" ? `${m[3]}-01` : m[3])
}
