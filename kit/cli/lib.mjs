/**
 * Shared helpers for the /20 CLI (pnpm new, check, assets, ship).
 * Plain Node ESM, no dependencies: the CLI must run before anything is built.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs"
import { join, dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"

/** Repo root (two levels above kit/cli/). Overridable for tests via KIT_ROOT. */
export const ROOT = process.env.KIT_ROOT
  ? resolve(process.env.KIT_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), "../..")

export const PROJECTS = () => join(ROOT, "projects")

/** "day-07-ghost-trials" → { day: 7, slug: "ghost-trials" } */
export function parseDir(name) {
  const m = /^day-(\d{2})-([a-z0-9-]+)$/.exec(name)
  return m ? { day: Number(m[1]), slug: m[2] } : null
}

export const dirName = (day, slug) => `day-${String(day).padStart(2, "0")}-${slug}`

/** All project folders, sorted by day. */
export function listProjects() {
  if (!existsSync(PROJECTS())) return []
  return readdirSync(PROJECTS(), { withFileTypes: true })
    .filter((d) => d.isDirectory() && parseDir(d.name))
    .map((d) => ({ ...parseDir(d.name), name: d.name, dir: join(PROJECTS(), d.name) }))
    .sort((a, b) => a.day - b.day)
}

/**
 * Resolve a CLI argument ("7", "07", "ghost-trials" or "day-07-ghost-trials")
 * to one project folder. Throws a readable error when none or several match.
 */
export function findProject(arg) {
  if (!arg) throw new Error("Give a day number or slug, e.g. `pnpm ship 7`.")
  const all = listProjects()
  const n = /^\d+$/.test(arg) ? Number(arg) : null
  const hits = all.filter((p) => (n !== null ? p.day === n : p.slug === arg || p.name === arg))
  if (hits.length === 1) return hits[0]
  if (!hits.length) throw new Error(`No project matches "${arg}" in projects/.`)
  throw new Error(`"${arg}" matches ${hits.length} projects: ${hits.map((h) => h.name).join(", ")}.`)
}

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"))
export const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\n")

/** Read a project's cost.json, creating the standard shape if missing. */
export function readCost(dir) {
  const file = join(dir, "cost.json")
  const cost = existsSync(file) ? readJson(file) : {}
  cost.ambition ??= []
  return cost
}

/** Append entries to cost.json → ambition (used by /aim, /crew, /judge). */
export function appendAmbition(dir, ...entries) {
  const cost = readCost(dir)
  cost.ambition.push(...entries)
  writeJson(join(dir, "cost.json"), cost)
}

/** Today as YYYY-MM-DD (local time). */
export const today = () => new Date().toLocaleDateString("en-CA")

/** Run git in the repo root and return trimmed stdout. */
export const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim()
