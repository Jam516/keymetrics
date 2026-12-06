/*
 * The page lists every CI check uses, discovered from the repo and the build
 * output so a new /kit area or a new project is covered without editing CI.
 *
 *   kitPages()      /kit and every static /kit/** page (app/(trends)/kit/**\/page.tsx
 *                   with no [dynamic] segment)
 *   projects()      every projects/<dir>/project.json, with `visible` = its page
 *                   was prerendered (drafts aren't under VERCEL_ENV=production)
 *   lookupSamples() a few prerendered lookup result pages per lookup project
 *                   (/trends/<slug>/<key>), plus the /kit lookup demo results
 *
 * Needs `pnpm build` to have run (it reads .next/server/app for prerendered pages).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export const ROOT = process.env.KIT_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const APP_KIT = join(ROOT, "app", "(trends)", "kit")
const PRERENDERED = join(ROOT, ".next", "server", "app")

export function kitPages() {
  const out = []
  const walk = (dir, route) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name === "page.tsx") out.push(route)
      if (e.isDirectory() && !e.name.startsWith("[") && !e.name.startsWith("_")) {
        const seg = e.name.startsWith("(") ? "" : `/${e.name}`
        walk(join(dir, e.name), route + seg)
      }
    }
  }
  walk(APP_KIT, "/kit")
  return out.sort()
}

export function projects() {
  const dir = join(ROOT, "projects")
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "project.json")))
    .map((d) => {
      const p = JSON.parse(readFileSync(join(dir, d.name, "project.json"), "utf8"))
      return {
        dir: d.name,
        slug: p.slug,
        template: p.template,
        status: p.status,
        title: p.title,
        visible: existsSync(join(PRERENDERED, "trends", `${p.slug}.html`)),
      }
    })
    .sort((a, b) => a.dir.localeCompare(b.dir))
}

/** Prerendered result keys under .next/server/app/<base>/ (first `n`, skipping reserved names). */
function keysUnder(base, n) {
  const dir = join(PRERENDERED, ...base.split("/").filter(Boolean))
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith(".html"))
    .map((f) => f.slice(0, -5))
    .filter((k) => !["card", "find", "data", "partitioned", "remote"].includes(k))
    .sort()
    .filter((_, i, all) => i === 0 || i === all.length - 1 || i === Math.floor(all.length / 2))
    .slice(0, n)
    .map((k) => `${base}/${k}`)
}

/** A sample of lookup result pages: first, middle and last key of each lookup. */
export function lookupSamples() {
  const out = []
  for (const p of projects()) if (p.template === "lookup" && p.visible) out.push(...keysUnder(`/trends/${p.slug}`, 3))
  out.push(
    ...keysUnder("/kit/templates/lookup", 3),
    ...keysUnder("/kit/templates/lookup/partitioned", 1),
    // remote mode: the prerendered key; every other street renders on demand
    ...keysUnder("/kit/templates/lookup/remote", 1)
  )
  return out
}

export const PORT = Number(process.env.CI_PORT ?? 4317)
export const BASE_URL = `http://127.0.0.1:${PORT}`
