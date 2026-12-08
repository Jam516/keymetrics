#!/usr/bin/env node
/*
 * JS bundle budget, per template. Run after `pnpm build`:
 *
 *   node kit/ci/bundle-budget.mjs        (pnpm ci:budget)
 *
 * First-load JS = what a cold visit downloads before the page is interactive:
 * the root main files (framework, runtime) plus every client chunk the route's
 * segments (layouts + page) need. It is computed from Next's own build
 * manifests, the same way Next 16 writes .next/diagnostics/route-bundle-stats.json
 * (which only Turbopack builds emit), so it works with either bundler:
 *
 *   .next/build-manifest.json                     rootMainFiles (shared)
 *   .next/server/app-paths-manifest.json          app path → route
 *   .next/server/app/<path>_client-reference-manifest.js   entryJSFiles per segment
 *
 * For each concrete project page it also unions the <script src> tags of the
 * prerendered HTML (.next/server/app/trends/<slug>.html; nomodule polyfills are
 * excluded: modern browsers never fetch them), so a chunk a page actually
 * loads can't slip past the manifest. Lazy chunks (next/dynamic, import())
 * are not first-load and are not counted: that is how map pages keep
 * maplibre-gl out of the budget, and the script fails if a map route's first
 * load contains maplibre anyway.
 *
 * Sizes are gzip (zlib default level) of each chunk file, summed.
 *
 * Budgets (KB = 1024 bytes, gzipped):
 *   chart-story, scrolly, lookup, live, map-story project pages   210 KB
 *   /kit pages, /trends hub                                            210 KB
 * Kofi accepted 210 KB over the brief's original 50 KB target for a chart
 * story page; the 50 KB line is printed as information, it does not fail.
 *
 * Exit 1 when any page is over budget or a manifest is missing.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

const ROOT = process.env.KIT_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const NEXT = join(ROOT, ".next")
const KB = 1024
const BUDGET = {
  "chart-story": 210 * KB,
  scrolly: 210 * KB,
  lookup: 210 * KB,
  live: 210 * KB,
  "map-story": 210 * KB,
  kit: 210 * KB,
  hub: 210 * KB,
}
/** The brief's original target for a chart story page (informational only). */
const ORIGINAL_CHART_STORY = 50 * KB

function die(msg) {
  console.error(`ci:budget: ${msg}`)
  process.exit(1)
}

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"))

if (!existsSync(join(NEXT, "build-manifest.json"))) die("no .next/build-manifest.json — run `pnpm build` first")
const buildManifest = readJson(join(NEXT, "build-manifest.json"))
const rootMain = (buildManifest.rootMainFiles ?? []).filter((f) => f.endsWith(".js"))
const appPaths = readJson(join(NEXT, "server", "app-paths-manifest.json"))

// route ("/kit/charts") → app path ("/(trends)/kit/charts/page")
const routeToPage = new Map()
for (const appPath of Object.keys(appPaths)) {
  if (!appPath.endsWith("/page")) continue
  const route =
    appPath
      .replace(/\/page$/, "")
      .split("/")
      .filter((s) => s && !(s.startsWith("(") && s.endsWith(")")) && !s.startsWith("@"))
      .map((s) => "/" + s)
      .join("") || "/"
  routeToPage.set(route, appPath)
}

function entryFiles(appPath) {
  const file = join(NEXT, "server", "app", `${appPath.slice(1)}_client-reference-manifest.js`)
  if (!existsSync(file)) die(`missing ${file}`)
  const prev = globalThis.__RSC_MANIFEST
  globalThis.__RSC_MANIFEST = undefined
  // The manifest is a script that assigns globalThis.__RSC_MANIFEST[path].
  new Function(readFileSync(file, "utf8"))()
  const m = globalThis.__RSC_MANIFEST
  globalThis.__RSC_MANIFEST = prev
  const entry = m?.[appPath]
  // Webpack builds don't record entryJSFiles; the prerendered HTML covers them.
  if (!entry?.entryJSFiles) return []
  return Object.values(entry.entryJSFiles)
    .flat()
    .filter((f) => f.endsWith(".js"))
}

/** Script chunks a prerendered HTML page loads (module scripts only). */
function htmlScripts(htmlFile) {
  if (!existsSync(htmlFile)) return []
  const html = readFileSync(htmlFile, "utf8")
  const out = []
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
    const attrs = m[1]
    if (/\bnoModule\b|\bnomodule\b/.test(attrs)) continue
    const src = attrs.match(/\bsrc="([^"]+)"/)?.[1]
    if (src?.startsWith("/_next/")) out.push(decodeURIComponent(src.replace(/^\/_next\//, "").split("?")[0]))
  }
  return out
}

const gz = new Map()
function gzSize(rel) {
  if (!gz.has(rel)) {
    const p = join(NEXT, rel)
    gz.set(rel, existsSync(p) ? gzipSync(readFileSync(p)).length : 0)
  }
  return gz.get(rel)
}
const hasMaplibre = (rel) => {
  const p = join(NEXT, rel)
  return existsSync(p) && /maplibre/i.test(readFileSync(p, "utf8"))
}

function measure(route, htmlFile) {
  const page = routeToPage.get(route)
  if (!page) die(`route ${route} is not in .next/server/app-paths-manifest.json`)
  const fromManifest = entryFiles(page)
  const fromHtml = htmlFile ? htmlScripts(htmlFile) : []
  if (!fromManifest.length && !fromHtml.length)
    die(`${route}: no entryJSFiles in its client reference manifest and no prerendered HTML to read`)
  const chunks = new Set([...rootMain, ...fromManifest, ...fromHtml])
  let bytes = 0
  for (const c of chunks) bytes += gzSize(c)
  return { bytes, chunks: [...chunks] }
}

// ---- What to measure -------------------------------------------------------

const rows = []
const add = (label, route, kind, htmlFile, map = false) => {
  const { bytes, chunks } = measure(route, htmlFile)
  const budget = BUDGET[kind]
  const maplibre = map ? chunks.filter(hasMaplibre) : []
  rows.push({ label, kind, bytes, budget, ok: bytes <= budget && !maplibre.length, maplibre })
}

add("/trends", "/trends", "hub", join(NEXT, "server", "app", "20.html"))

const projectsDir = join(ROOT, "projects")
const projects = existsSync(projectsDir)
  ? readdirSync(projectsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(projectsDir, d.name, "project.json")))
      .map((d) => readJson(join(projectsDir, d.name, "project.json")))
  : []
for (const p of projects) {
  const html = join(NEXT, "server", "app", "trends", `${p.slug}.html`)
  // Hidden drafts (VERCEL_ENV=production) aren't prerendered: still measured from the route.
  add(`/trends/${p.slug}`, "/trends/[slug]", p.template, html, p.template === "map-story")
  if (p.template === "lookup") {
    const dir = join(NEXT, "server", "app", "trends", p.slug)
    const first = existsSync(dir) ? readdirSync(dir).find((f) => f.endsWith(".html")) : undefined
    // No key prerendered (remote data renders every key on demand, or a
    // draft with no rows yet): webpack manifests carry no entryJSFiles, so
    // read the project's own page instead. Same template and islands; the
    // remote result is a server component and adds no client JS.
    if (first) add(`/trends/${p.slug}/<key>`, "/trends/[slug]/[key]", "lookup", join(dir, first))
    else add(`/trends/${p.slug}/<key> (no key prerendered: its page's scripts)`, "/trends/[slug]/[key]", "lookup", html)
  }
}

const kitRoutes = [...routeToPage.keys()].filter((r) => r === "/kit" || r.startsWith("/kit/")).sort()
/** A prerendered HTML file for a route; for "/a/[key]" the first /a/<x>.html that isn't a static sibling. */
function sampleHtml(route) {
  if (!route.includes("[")) return join(NEXT, "server", "app", `${route.slice(1)}.html`)
  const parent = route.slice(0, route.lastIndexOf("/"))
  if (parent.includes("[")) return undefined
  const dir = join(NEXT, "server", "app", parent.slice(1))
  if (!existsSync(dir)) return undefined
  const f = readdirSync(dir).find((f) => f.endsWith(".html") && !routeToPage.has(`${parent}/${f.slice(0, -5)}`))
  return f && join(dir, f)
}
for (const r of kitRoutes) {
  const html = sampleHtml(r)
  add(r, r, "kit", html, r === "/kit/maps")
}

// ---- Report ----------------------------------------------------------------

const kb = (b) => (b / KB).toFixed(1)
const w = Math.max(...rows.map((r) => r.label.length), 5)
console.log(`\nFirst-load JS, gzipped (${rows.length} pages)\n`)
console.log(`${"page".padEnd(w)}  ${"template".padEnd(11)}  ${"KB".padStart(6)}  ${"budget".padStart(6)}  result`)
console.log(`${"-".repeat(w)}  ${"-".repeat(11)}  ${"-".repeat(6)}  ${"-".repeat(6)}  ------`)
for (const r of rows) {
  const why = r.maplibre.length ? ` (maplibre in first load: ${r.maplibre.join(", ")})` : ""
  console.log(
    `${r.label.padEnd(w)}  ${r.kind.padEnd(11)}  ${kb(r.bytes).padStart(6)}  ${kb(r.budget).padStart(6)}  ${r.ok ? "ok" : "OVER"}${why}`
  )
}

const stories = rows.filter((r) => r.kind === "chart-story")
for (const r of stories) {
  if (r.bytes > ORIGINAL_CHART_STORY)
    console.log(
      `\ninfo: ${r.label} misses the brief's original ${kb(ORIGINAL_CHART_STORY)} KB chart-story target by ${kb(r.bytes - ORIGINAL_CHART_STORY)} KB (accepted budget: 210 KB; React + Next runtime alone is ~${kb(rootMain.reduce((s, c) => s + gzSize(c), 0))} KB)`
    )
}

const over = rows.filter((r) => !r.ok)
if (over.length) {
  console.error(`\nci:budget: ${over.length} page(s) over budget: ${over.map((r) => r.label).join(", ")}`)
  process.exit(1)
}
console.log(`\nci:budget: all ${rows.length} pages within budget`)
