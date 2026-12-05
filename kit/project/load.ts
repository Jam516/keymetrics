import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import type {
  CardSpec,
  Claim,
  Project,
  ProjectSource,
  ProjectStatus,
  TemplateId,
} from "@/kit/project/types"
import { skins, type SkinId } from "@/kit/skins"
import type { BuildCost, ShipOverride } from "@/kit/story/how-i-built-this"
import type { DayEntry } from "@/kit/story/prev-next"

/*
 * Build-time project loader. Server only (node:fs): import it from pages,
 * metadata and image routes, never from a "use client" file.
 *
 * Discovers projects/<dir>/project.json, validates each one against the
 * contract in kit/project/types.ts with plain checks, and throws (failing the
 * build) with the file and field named when one is invalid. Drafts are always
 * validated, even in production, so a broken draft is caught early; they are
 * only hidden by isVisible().
 */

export type LoadedProject = Project & {
  /** Folder name under projects/, e.g. "day-00-london-rent". */
  dir: string
  /** From the optional cost.json next to project.json. */
  cost?: BuildCost
}

const ROOT = join(process.cwd(), "projects")
const TEMPLATES: TemplateId[] = ["chart-story", "scrolly", "lookup", "live", "map-story"]
const STATUSES: ProjectStatus[] = ["draft", "ready", "live"]
/** Day 0 is reserved for the kit's own examples; the series is Days 1–20. */
export const SERIES_DAYS = 20

type Obj = Record<string, unknown>

class Checker {
  errors: string[] = []
  constructor(private file: string) {}
  fail(field: string, msg: string) {
    this.errors.push(`${this.file}: "${field}" ${msg}`)
  }
  obj(v: unknown, field: string): Obj | undefined {
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Obj
    this.fail(field, "must be an object")
  }
  str(o: Obj, key: string, path: string, optional = false): string | undefined {
    const v = o[key]
    if (v === undefined && optional) return undefined
    if (typeof v !== "string" || !v.trim()) {
      this.fail(`${path}${key}`, optional ? "must be a non-empty string when set" : "is required (non-empty string)")
      return undefined
    }
    return v
  }
  num(o: Obj, key: string, path: string, optional = false): number | undefined {
    const v = o[key]
    if (v === undefined && optional) return undefined
    if (typeof v !== "number" || !Number.isFinite(v)) {
      this.fail(`${path}${key}`, optional ? "must be a number when set" : "is required (number)")
      return undefined
    }
    return v
  }
  isoDate(o: Obj, key: string, path: string, optional = false) {
    const v = this.str(o, key, path, optional)
    if (v !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(v)) this.fail(`${path}${key}`, `must be an ISO date YYYY-MM-DD, got "${v}"`)
    return v
  }
  url(o: Obj, key: string, path: string, optional = false) {
    const v = this.str(o, key, path, optional)
    if (v !== undefined && !/^https?:\/\//.test(v)) this.fail(`${path}${key}`, `must be an http(s) URL, got "${v}"`)
    return v
  }
  arr(o: Obj, key: string, path: string, optional = false): unknown[] | undefined {
    const v = o[key]
    if (v === undefined && optional) return undefined
    if (!Array.isArray(v)) {
      this.fail(`${path}${key}`, optional ? "must be an array when set" : "is required (array)")
      return undefined
    }
    return v
  }
}

function validate(raw: unknown, dir: string, file: string): LoadedProject {
  const c = new Checker(file)
  const p = c.obj(raw, "(root)") ?? {}

  const day = c.num(p, "day", "")
  if (day !== undefined && (!Number.isInteger(day) || day < 0 || day > SERIES_DAYS))
    c.fail("day", `must be an integer from 0 to ${SERIES_DAYS} (0 = the kit example), got ${day}`)
  const slug = c.str(p, "slug", "")
  if (slug !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    c.fail("slug", `must be lowercase-kebab-case, got "${slug}"`)
  if (day !== undefined && slug !== undefined) {
    const want = `day-${String(day).padStart(2, "0")}-${slug}`
    if (dir !== want) c.fail("slug", `and "day" don't match the folder: expected projects/${want}/`)
  }
  for (const k of ["title", "hook", "topic", "methods"]) c.str(p, k, "")
  const template = c.str(p, "template", "")
  if (template !== undefined && !TEMPLATES.includes(template as TemplateId))
    c.fail("template", `must be one of ${TEMPLATES.join(", ")}, got "${template}"`)
  const skin = c.str(p, "skin", "")
  if (skin !== undefined && !(skin in skins))
    c.fail("skin", `must be one of ${Object.keys(skins).join(", ")}, got "${skin}"`)
  const status = c.str(p, "status", "")
  if (status !== undefined && !STATUSES.includes(status as ProjectStatus))
    c.fail("status", `must be one of ${STATUSES.join(", ")}, got "${status}"`)
  const published = c.isoDate(p, "published", "", true)
  if (status === "live" && !published) c.fail("published", 'is required once status is "live"')
  c.isoDate(p, "updated", "", true)
  const rm = c.num(p, "readingMinutes", "", true)
  if (rm !== undefined && (rm <= 0 || !Number.isInteger(rm))) c.fail("readingMinutes", "must be a positive integer")
  c.url(p, "code", "", true)

  const sources = c.arr(p, "sources", "") ?? []
  if (!sources.length) c.fail("sources", "needs at least one source")
  sources.forEach((s, i) => {
    const at = `sources[${i}].`
    const o = c.obj(s, `sources[${i}]`)
    if (!o) return
    c.str(o, "name", at)
    c.url(o, "url", at)
    c.str(o, "period", at)
    c.isoDate(o, "retrieved", at)
    c.str(o, "licence", at)
    c.str(o, "note", at, true)
  })

  const claims = c.arr(p, "claims", "") ?? []
  const ids = new Set<string>()
  claims.forEach((cl, i) => {
    const at = `claims[${i}].`
    const o = c.obj(cl, `claims[${i}]`)
    if (!o) return
    const id = c.str(o, "id", at)
    if (id && ids.has(id)) c.fail(`${at}id`, `"${id}" is used twice`)
    if (id) ids.add(id)
    c.str(o, "text", at)
    c.num(o, "value", at)
    c.str(o, "unit", at, true)
    c.str(o, "derivation", at)
    const si = c.num(o, "sourceIndex", at)
    if (si !== undefined && (!Number.isInteger(si) || si < 0 || si >= sources.length))
      c.fail(`${at}sourceIndex`, `must point at one of the ${sources.length} sources (0-based), got ${si}`)
  })

  const card = c.obj(p.card, "card")
  if (card) {
    for (const k of ["before", "big", "after", "source", "alt"]) c.str(card, k, "card.")
    c.str(card, "suffix", "card.", true)
    const bars = c.arr(card, "bars", "card.", true)
    if (bars && (bars.length < 1 || bars.length > 3)) c.fail("card.bars", "must hold 1 to 3 bars")
    bars?.forEach((b, i) => {
      const at = `card.bars[${i}].`
      const o = c.obj(b, `card.bars[${i}]`)
      if (!o) return
      c.str(o, "label", at)
      c.num(o, "value", at)
      c.str(o, "display", at)
      if (o.hi !== undefined && typeof o.hi !== "boolean") c.fail(`${at}hi`, "must be true or false")
    })
  }

  const tools = c.arr(p, "tools", "", true)
  tools?.forEach((t, i) => {
    const o = c.obj(t, `tools[${i}]`)
    if (!o) return
    c.str(o, "name", `tools[${i}].`)
    c.url(o, "url", `tools[${i}].`, true)
  })

  // pnpm check: appendix files for the fact-check reviewer (data/public/ only, must exist).
  const appendix = c.arr(p, "appendix", "", true)
  appendix?.forEach((f, i) => {
    if (typeof f !== "string" || !/^data\/public\/[^/]+$/.test(f)) c.fail(`appendix[${i}]`, "must be a path like data/public/<file>")
    else if (!existsSync(join(ROOT, dir, f))) c.fail(`appendix[${i}]`, `names projects/${dir}/${f}, which is missing`)
  })

  // Template "lookup": the lookup block (kit/project/types.ts LookupSpec).
  if (p.lookup !== undefined || template === "lookup") {
    const lk = c.obj(p.lookup, "lookup")
    if (lk) {
      const data = c.str(lk, "data", "lookup.")
      if (data !== undefined) {
        if (!/^[\w.-]+\.tsx?$/.test(data)) c.fail("lookup.data", `must be a .ts or .tsx file in the project folder, got "${data}"`)
        else if (!existsSync(join(ROOT, dir, data))) c.fail("lookup.data", `names projects/${dir}/${data}, which is missing`)
      }
      for (const k of ["question", "placeholder", "hint", "noun"]) c.str(lk, k, "lookup.")
      c.str(lk, "sampleDerivation", "lookup.", true)
      c.num(lk, "sampleSourceIndex", "lookup.", true)
    }
    if (template !== undefined && template !== "lookup") c.fail("lookup", `is only for template "lookup", got "${template}"`)
  }

  // Optional build cost, shown in "How I built this".
  let cost: BuildCost | undefined
  const costFile = join(ROOT, dir, "cost.json")
  if (existsSync(costFile)) {
    const cc = new Checker(`projects/${dir}/cost.json`)
    const o = cc.obj(parseJson(costFile, `projects/${dir}/cost.json`), "(root)")
    if (o) {
      const minutes = cc.num(o, "minutes", "")
      const tokens = cc.num(o, "tokens", "", true)
      const usd = cc.num(o, "usd", "", true)
      // Ship-gate overrides (pnpm ship --override): shown in the footer.
      const overrides: ShipOverride[] = []
      cc.arr(o, "overrides", "", true)?.forEach((ov, i) => {
        const at = `overrides[${i}].`
        const oo = cc.obj(ov, `overrides[${i}]`)
        if (!oo) return
        const reason = cc.str(oo, "reason", at)
        const date = cc.isoDate(oo, "date", at)
        const failed = cc.arr(oo, "failed", at) ?? []
        if (failed.some((f) => typeof f !== "string")) cc.fail(`${at}failed`, "must be a list of strings")
        if (reason && date) overrides.push({ reason, date, failed: failed as string[] })
      })
      if (minutes !== undefined)
        cost = { minutes, tokens, usd, ...(overrides.length ? { overrides } : {}) }
    }
    c.errors.push(...cc.errors)
  }

  if (c.errors.length) throw new ProjectError(c.errors)
  return {
    ...(p as unknown as Project),
    sources: sources as ProjectSource[],
    claims: claims as Claim[],
    card: card as unknown as CardSpec,
    skin: skin as SkinId,
    dir,
    cost,
  }
}

class ProjectError extends Error {
  constructor(public problems: string[]) {
    super(problems.join("\n"))
  }
}

function parseJson(path: string, label: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"))
  } catch (e) {
    throw new ProjectError([`${label}: is not valid JSON (${(e as Error).message})`])
  }
}

function loadAll(): LoadedProject[] {
  if (!existsSync(ROOT)) return []
  const problems: string[] = []
  const out: LoadedProject[] = []
  for (const dir of readdirSync(ROOT, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    const file = join(ROOT, dir.name, "project.json")
    if (!existsSync(file)) continue
    const label = `projects/${dir.name}/project.json`
    try {
      const p = validate(parseJson(file, label), dir.name, label)
      if (!existsSync(join(ROOT, dir.name, "story.tsx")))
        throw new ProjectError([`projects/${dir.name}: story.tsx is missing`])
      out.push(p)
    } catch (e) {
      if (e instanceof ProjectError) problems.push(...e.problems)
      else throw e
    }
  }
  const bySlug = new Map<string, string>()
  const byDay = new Map<number, string>()
  for (const p of out) {
    const other = bySlug.get(p.slug)
    if (other) problems.push(`projects/${p.dir}/project.json: "slug" "${p.slug}" is also used by projects/${other}`)
    bySlug.set(p.slug, p.dir)
    // Day 0 holds the kit's examples (one per template), so it may repeat.
    const sameDay = p.day === 0 ? undefined : byDay.get(p.day)
    if (sameDay) problems.push(`projects/${p.dir}/project.json: "day" ${p.day} is also used by projects/${sameDay}`)
    byDay.set(p.day, p.dir)
  }
  if (problems.length)
    throw new Error(`Invalid /20 project${problems.length > 1 ? "s" : ""}:\n  - ${problems.join("\n  - ")}`)
  return out.sort((a, b) => a.day - b.day)
}

let cache: LoadedProject[] | undefined
/** Every valid project, drafts included, sorted by day. Throws on any invalid project. */
export function getAllProjects(): LoadedProject[] {
  cache ??= loadAll()
  return cache
}

/** Drafts are hidden only in production (VERCEL_ENV === "production"); previews and dev show them. */
export function isVisible(p: Project): boolean {
  return !(p.status === "draft" && process.env.VERCEL_ENV === "production")
}

/** Visible projects, sorted by day (day 0, the kit example, included). */
export function getProjects(): LoadedProject[] {
  return getAllProjects().filter(isVisible)
}

/** A visible project by slug, or undefined (hidden drafts too). */
export function getProject(slug: string): LoadedProject | undefined {
  return getProjects().find((p) => p.slug === slug)
}

export const projectHref = (p: Pick<Project, "slug">) => `/20/${p.slug}`
/**
 * The prerendered 1200×630 card (app/(twenty)/20/[slug]/card/route.tsx), set
 * as og:image and twitter:image by the page's generateMetadata with
 * card.alt. A route handler rather than an opengraph-image file: file-based
 * metadata overrides generateMetadata, and its alt is one static string.
 */
export const cardImageHref = (p: Pick<Project, "slug">) => `/20/${p.slug}/card`

const entry = (p: Project): DayEntry => ({ day: p.day, title: p.title, hook: p.hook, href: projectHref(p) })

/**
 * The nearest visible series days (1–20) before and after `day`, skipping
 * gaps. Day 0, the kit example, has no neighbours and is never one.
 */
export function getPrevNext(day: number): { prev?: DayEntry; next?: DayEntry } {
  if (day < 1) return {}
  const series = getProjects().filter((p) => p.day >= 1)
  const prev = series.filter((p) => p.day < day).at(-1)
  const next = series.find((p) => p.day > day)
  return { prev: prev && entry(prev), next: next && entry(next) }
}
