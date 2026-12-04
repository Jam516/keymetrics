#!/usr/bin/env node
/**
 * Verify a page's social card tags and image.
 *
 *   node kit/cli/og-verify.mjs <page url> [--origin <url>]
 *
 * Fetches the page and checks: og:title, og:image, og:image:alt,
 * twitter:card = summary_large_image and twitter:image are set; each image
 * returns 200 with content-type image/png and is 1200×630 (read from the
 * PNG's IHDR chunk, no image library).
 *
 * `--origin` rewrites image URLs to another origin. Page metadata uses the
 * site's metadataBase (https://keymetrics.world), so against a local
 * `pnpm build && pnpm start` server pass `--origin http://localhost:3000` to
 * fetch the images from it rather than the live site.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const CARD = { width: 1200, height: 630 }

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")

/** Every <meta> tag's property/name → content (first one wins). */
export function metaTags(html) {
  const out = {}
  for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = {}
    for (const a of m[1].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))
      attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3])
    const key = attrs.property ?? attrs.name
    if (key && attrs.content !== undefined && !(key in out)) out[key] = attrs.content
  }
  return out
}

/** Width and height from a PNG's IHDR chunk, or null when the bytes are not a PNG. */
export function pngSize(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null
  if (buf.toString("latin1", 12, 16) !== "IHDR") return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/**
 * Check one page. Returns { ok, failures[], tags, images[] }; never throws
 * for a network error (it becomes a failure).
 */
export async function verifyOg(pageUrl, { origin, fetchImpl = globalThis.fetch } = {}) {
  const failures = []
  const images = []
  let html
  try {
    const res = await fetchImpl(pageUrl, { redirect: "follow" })
    if (res.status !== 200) failures.push(`page ${pageUrl} returned ${res.status}`)
    html = await res.text()
  } catch (e) {
    return { ok: false, failures: [`page ${pageUrl} could not be fetched: ${e.message}`], tags: {}, images }
  }
  const tags = metaTags(html)
  for (const k of ["og:title", "og:image", "og:image:alt", "twitter:card", "twitter:image"])
    if (!tags[k]?.trim()) failures.push(`${k} missing`)
  if (tags["twitter:card"] && tags["twitter:card"] !== "summary_large_image")
    failures.push(`twitter:card is "${tags["twitter:card"]}", not summary_large_image`)

  const urls = [...new Set(["og:image", "twitter:image"].map((k) => tags[k]).filter(Boolean))]
  for (const raw of urls) {
    let url = new URL(raw, pageUrl)
    if (origin) url = new URL(url.pathname + url.search, origin)
    const img = { url: url.href }
    images.push(img)
    try {
      const res = await fetchImpl(url.href, { redirect: "follow" })
      img.status = res.status
      img.type = (res.headers.get("content-type") ?? "").split(";")[0].trim()
      const buf = Buffer.from(await res.arrayBuffer())
      const size = pngSize(buf)
      Object.assign(img, size ?? {})
      if (res.status !== 200) failures.push(`image ${url.href} returned ${res.status}`)
      if (img.type !== "image/png") failures.push(`image ${url.href} is ${img.type || "untyped"}, not image/png`)
      if (!size) failures.push(`image ${url.href} is not a PNG`)
      else if (size.width !== CARD.width || size.height !== CARD.height)
        failures.push(`image ${url.href} is ${size.width}×${size.height}, not ${CARD.width}×${CARD.height}`)
    } catch (e) {
      failures.push(`image ${url.href} could not be fetched: ${e.message}`)
    }
  }
  return { ok: failures.length === 0, failures, tags, images }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const i = args.indexOf("--origin")
  const origin = i >= 0 ? args.splice(i, 2)[1] : undefined
  const url = args[0]
  if (!url) {
    console.error("Usage: node kit/cli/og-verify.mjs <page url> [--origin <url>]")
    process.exitCode = 1
  } else {
    const r = await verifyOg(url, { origin })
    for (const k of ["og:title", "og:image", "og:image:alt", "twitter:card", "twitter:image"])
      console.log(`${k}: ${r.tags[k] ?? "(missing)"}`)
    for (const img of r.images)
      console.log(`image ${img.url}: ${img.status ?? "-"} ${img.type ?? ""} ${img.width ?? "?"}×${img.height ?? "?"}`)
    if (r.ok) console.log("OG OK")
    else {
      for (const f of r.failures) console.error(`FAIL ${f}`)
      process.exitCode = 1
    }
  }
}
