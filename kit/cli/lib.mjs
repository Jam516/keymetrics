/**
 * Shared helpers for the /20 CLI (pnpm new, check, assets, ship).
 * Plain Node ESM, no dependencies: the CLI must run before anything is built.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs"
import { join, dirname, resolve, isAbsolute } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync, spawnSync } from "node:child_process"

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

/** All project folders, sorted by day. `root` defaults to ROOT (tests pass a fixture). */
export function listProjects(root = ROOT) {
  const projects = join(root, "projects")
  if (!existsSync(projects)) return []
  return readdirSync(projects, { withFileTypes: true })
    .filter((d) => d.isDirectory() && parseDir(d.name))
    .map((d) => ({ ...parseDir(d.name), name: d.name, dir: join(projects, d.name) }))
    .sort((a, b) => a.day - b.day)
}

/**
 * Resolve a CLI argument ("7", "07", "ghost-trials" or "day-07-ghost-trials")
 * to one project folder. Throws a readable error when none or several match.
 */
export function findProject(arg, root = ROOT) {
  if (!arg) throw new Error("Give a day number or slug, e.g. `pnpm ship 7`.")
  const all = listProjects(root)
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

/* ------------------------------------------------------------------ */
/* Added for pnpm new / ship (kit/day0-cli)                            */
/* ------------------------------------------------------------------ */

/**
 * git in any repo root (tests pass a fixture root). Returns stdout with
 * trailing whitespace removed (leading kept: `status --porcelain` needs it).
 */
export const gitIn = (root, args, input) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
  }).trimEnd()

/**
 * The marker every scaffold placeholder starts with. `pnpm new` writes it;
 * the ship gate refuses a project while any is left (see findMarkers).
 */
export const SCAFFOLD_MARKER = "DRAFT:"

/** Files the marker scan reads: the published surface of a project. */
const MARKER_FILES = /^(project\.json|story\.tsx|lookup\.tsx?)$/

/**
 * Scaffold placeholders left in a project folder, e.g.
 * `["project.json: title", "story.tsx:12"]`. In project.json every string
 * field is checked (named by its path); in story.tsx and lookup.ts, every
 * line containing the marker.
 */
export function findMarkers(dir) {
  const found = []
  if (!existsSync(dir)) return found
  for (const name of readdirSync(dir).sort()) {
    if (!MARKER_FILES.test(name)) continue
    const text = readFileSync(join(dir, name), "utf8")
    if (!text.includes(SCAFFOLD_MARKER)) continue
    if (name === "project.json") {
      let pj
      try {
        pj = JSON.parse(text)
      } catch {
        found.push("project.json (not valid JSON)")
        continue
      }
      const walk = (v, path) => {
        if (typeof v === "string") {
          if (v.includes(SCAFFOLD_MARKER)) found.push(`project.json: ${path}`)
        } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`))
        else if (v && typeof v === "object")
          for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k)
      }
      walk(pj, "")
    } else {
      text.split(/\r?\n/).forEach((line, i) => {
        if (line.includes(SCAFFOLD_MARKER)) found.push(`${name}:${i + 1}`)
      })
    }
  }
  return found
}

/** TemplateId values, read from kit/project/types.ts (the CLI can't import TypeScript). */
export function readTemplateIds(root = ROOT) {
  const src = readFileSync(join(root, "kit", "project", "types.ts"), "utf8")
  const m = /export type TemplateId\s*=([^]*?)\r?\n\r?\n/.exec(src)
  if (!m) throw new Error("kit/project/types.ts: TemplateId not found")
  return [...m[1].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1])
}

/** SkinId values (the keys of `skins`), read from kit/skins.ts. */
export function readSkinIds(root = ROOT) {
  const src = readFileSync(join(root, "kit", "skins.ts"), "utf8")
  const start = src.indexOf("export const skins")
  if (start < 0) throw new Error("kit/skins.ts: `export const skins` not found")
  return [...src.slice(start).matchAll(/^ {2}(?:"([a-z0-9-]+)"|([a-z][a-z0-9]*)):\s*\{/gm)].map(
    (x) => x[1] ?? x[2]
  )
}

/**
 * The judged tree is the project folder minus these files (see tree.mjs):
 * the ones the gates write after looking at the tree (FACTCHECK.md and its
 * claim cache FACTCHECK.cache.json by pnpm check, JUDGE.md by /judge,
 * cost.json by both).
 */
export const UNJUDGED = new Set(["JUDGE.md", "cost.json", "FACTCHECK.md", "FACTCHECK.cache.json"])

/**
 * Simple YAML front matter (`key: value` lines between `---` fences) as an
 * object of strings, or null when the file has none.
 */
export function frontMatter(text) {
  const m = /^﻿?---\r?\n([^]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!m) return null
  const out = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/.exec(line)
    if (kv) out[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, "$2")
  }
  return out
}

/**
 * Run a command. pnpm and vercel are .cmd shims on Windows, so they need a
 * shell there (arguments must then be shell-safe: the CLI only passes fixed
 * words). `capture` returns stdout/stderr instead of streaming them.
 */
export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd ?? ROOT,
    stdio: opts.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    // Only bare command names (pnpm, vercel) go through the shell: an
    // absolute path such as process.execPath may contain spaces.
    shell: process.platform === "win32" && !isAbsolute(cmd),
    env: opts.env ?? process.env,
  })
  if (r.error) return { code: 127, stdout: "", stderr: String(r.error.message) }
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" }
}

/** Total bytes of every file under `dir` (0 when it is missing). */
export function dirSize(dir) {
  if (!existsSync(dir)) return 0
  let total = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    total += e.isDirectory() ? dirSize(p) : statSync(p).size
  }
  return total
}

/** True when the repo is linked to a Vercel project (`vercel link` writes .vercel/project.json). */
export const vercelLinked = (root = ROOT) => existsSync(join(root, ".vercel", "project.json"))
