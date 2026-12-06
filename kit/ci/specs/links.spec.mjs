/*
 * ci:links.
 *
 * 1. Crawl: start at /trends and /kit, follow every same-origin <a href>
 *    (absolute keymetrics.world links included, mapped onto the local
 *    server). Every link must answer 200 after redirects. Pages under
 *    /trends and /kit are crawled recursively; other internal pages (the
 *    portfolio) are only checked, not crawled.
 * 2. The hub (/trends), every visible project page (/trends/<slug>) and the sampled lookup result
 *    pages have og:title, og:description, og:image, og:image:alt,
 *    twitter:card=summary_large_image and twitter:image, and each og:image
 *    answers 200 image/png at exactly 1200×630.
 *
 * 3. Robots: /trends and every ready/live project page are indexable (no
 *    noindex); drafts and /kit pages are noindex. (Lighthouse skips its
 *    is-crawlable audit because of the intentional noindex; this is the
 *    exact check instead.)
 *
 * Absolute URLs on https://keymetrics.world are rewritten to the local
 * server, so the check covers this build, not the live site.
 */
import { expect, test } from "@playwright/test"

import { BASE_URL, kitPages, lookupSamples, projects } from "../pages.mjs"

const SITE = "https://keymetrics.world"
const CRAWL_ROOTS = ["/trends", "/kit"]
const MAX_PAGES = 2000

// A lookup result page (/trends/<slug>/<key>) can link to hundreds of other
// results (a district to every street in it), and those render on demand, so
// crawling them all never ends. From a result page, links to other results of
// the same lookup are sampled (first, middle, last) and only checked, not
// crawled. The landing page's own links to results are all followed.
const LOOKUPS = new Set(projects().filter((p) => p.template === "lookup").map((p) => `/trends/${p.slug}`))
const RESERVED = new Set(["card", "find", "data"])
function lookupOf(pathname) {
  const m = pathname.match(/^(\/trends\/[^/]+)\/([^/]+)$/)
  return m && LOOKUPS.has(m[1]) && !RESERVED.has(m[2]) ? m[1] : undefined
}
const sample = (xs) => [...new Set([xs[0], xs[Math.floor(xs.length / 2)], xs[xs.length - 1]])].filter(Boolean)

const local = (href) => (href.startsWith(SITE) ? href.slice(SITE.length) || "/" : href)
const unescape = (s) =>
  s.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")

/** Internal paths an HTML page links to (hash and query kept apart). */
function internalLinks(html, from) {
  const out = new Set()
  for (const m of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)) {
    const raw = unescape(m[1])
    if (!raw || raw.startsWith("#") || /^(mailto|tel|javascript):/i.test(raw)) continue
    const url = new URL(local(raw), new URL(from, BASE_URL))
    if (url.origin !== new URL(BASE_URL).origin) continue
    out.add(url.pathname + url.search)
  }
  return [...out]
}

function meta(html, key) {
  const re = new RegExp(`<meta\\b[^>]*(?:property|name)="${key.replace(/[:.]/g, "\\$&")}"[^>]*\\bcontent="([^"]*)"`, "i")
  const m = html.match(re)
  return m ? unescape(m[1]) : undefined
}

function pngSize(buf) {
  const sig = buf.subarray(0, 8).toString("hex")
  if (sig !== "89504e470d0a1a0a") return undefined
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

test("internal links from /trends and /kit all return 200", async ({ request }) => {
  test.setTimeout(10 * 60_000)
  const seen = new Map() // path → status
  const linkedFrom = new Map() // path → first page linking to it
  const checkOnly = new Set() // sampled lookup results: checked, not crawled
  const queue = [...CRAWL_ROOTS]
  CRAWL_ROOTS.forEach((r) => linkedFrom.set(r, "(start)"))
  while (queue.length && seen.size < MAX_PAGES) {
    const batch = queue.splice(0, 8)
    await Promise.all(
      batch.map(async (path) => {
        if (seen.has(path)) return
        seen.set(path, 0)
        const res = await request.get(path, { maxRedirects: 5, failOnStatusCode: false })
        seen.set(path, res.status())
        const pathname = path.split("?")[0]
        const crawl = CRAWL_ROOTS.some((r) => pathname === r || pathname.startsWith(r + "/"))
        const type = res.headers()["content-type"] ?? ""
        if (!crawl || checkOnly.has(path) || res.status() !== 200 || !type.includes("text/html")) return
        const links = internalLinks(await res.text(), path)
        const base = lookupOf(pathname)
        const sameLookup = base ? links.filter((l) => lookupOf(l.split("?")[0]) === base) : []
        const sampled = new Set(sample(sameLookup))
        for (const link of links) {
          if (sameLookup.includes(link) && !sampled.has(link)) continue
          if (!linkedFrom.has(link)) linkedFrom.set(link, path)
          if (seen.has(link) || queue.includes(link)) continue
          if (sampled.has(link)) checkOnly.add(link)
          queue.push(link)
        }
      })
    )
  }
  const broken = [...seen].filter(([, s]) => s !== 200).map(([p, s]) => `${s} ${p} (linked from ${linkedFrom.get(p)})`)
  console.log(`links: checked ${seen.size} internal URLs, ${broken.length} broken`)
  expect(broken, "broken internal links").toEqual([])
  expect(queue.length, `crawl stopped at ${MAX_PAGES} pages`).toBe(0)
})

const ogPages = [
  "/trends",
  ...projects()
    .filter((p) => p.visible)
    .map((p) => `/trends/${p.slug}`),
  ...lookupSamples().filter((p) => p.startsWith("/trends/")),
]

for (const path of ogPages) {
  test(`og tags ${path}`, async ({ request }) => {
    const res = await request.get(path)
    expect(res.status()).toBe(200)
    const html = await res.text()
    const tags = {}
    for (const k of ["og:title", "og:description", "og:image", "og:image:alt", "twitter:card", "twitter:image"]) {
      tags[k] = meta(html, k)
      expect(tags[k]?.trim(), `${path}: ${k}`).toBeTruthy()
    }
    expect(tags["twitter:card"]).toBe("summary_large_image")

    for (const key of ["og:image", "twitter:image"]) {
      const img = await request.get(local(tags[key]))
      expect(img.status(), `${path}: ${key} ${tags[key]} status`).toBe(200)
      expect(img.headers()["content-type"], `${path}: ${key} content-type`).toContain("image/png")
      const size = pngSize(await img.body())
      expect(size, `${path}: ${key} is a PNG`).toBeTruthy()
      expect(size, `${path}: ${key} size`).toEqual({ width: 1200, height: 630 })
    }
  })
}

// The hero and portrait cards pnpm assets saves (/trends/<slug>/card/hero|portrait).
const CARD_SIZES = [
  ["/card", { width: 1200, height: 630 }],
  ["/card/hero", { width: 1600, height: 900 }],
  ["/card/portrait", { width: 1080, height: 1350 }],
]
// The hub's card (/trends/card) at the same three sizes, then every visible project's.
for (const base of ["/trends", ...projects().filter((p) => p.visible).map((p) => `/trends/${p.slug}`)]) {
  test(`card sizes ${base}`, async ({ request }) => {
    for (const [suffix, want] of CARD_SIZES) {
      const path = `${base}${suffix}`
      const img = await request.get(path)
      expect(img.status(), `${path} status`).toBe(200)
      expect(img.headers()["content-type"], `${path} content-type`).toContain("image/png")
      expect(pngSize(await img.body()), `${path} size`).toEqual(want)
    }
  })
}

test("robots: /trends and ready/live projects indexable; drafts and /kit noindex", async ({ request }) => {
  const want = [
    ["/trends", true],
    ...projects()
      .filter((p) => p.visible)
      .map((p) => [`/trends/${p.slug}`, p.status !== "draft"]),
    ...kitPages().map((p) => [p, false]),
  ]
  const wrong = []
  for (const [path, indexable] of want) {
    const html = await (await request.get(path)).text()
    const noindex = /noindex/i.test(meta(html, "robots") ?? "")
    if (noindex === indexable) wrong.push(`${path}: ${indexable ? "should be indexable" : "should be noindex"}`)
  }
  expect(wrong).toEqual([])
})
