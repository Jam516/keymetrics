#!/usr/bin/env node
/**
 * pnpm new <slug> --template <id> [--title "..."] [--example] [--no-preview]
 *
 * Trends are not numbered (since 2026-12-06): a trend is its slug, and its
 * date is project.json `published` (today for a new draft; pnpm ship sets
 * the ship date). `--example` makes a kit example in projects/example-<slug>/,
 * which renders at /trends/<slug> but stays off the hub. Every trend has the
 * one keymetrics.world look; there are no skins (removed 2026-12-05), so
 * `--skin` is refused with a note saying so.
 *
 * Scaffolds projects/<slug>/ as a draft: project.json, story.tsx (the
 * template's real kit components with placeholders that build), lookup.ts
 * (lookup only), PLAN.md, cost.json, fetch.py, build.py, analysis/README.md
 * and data/public/. Then regenerates the story registry so the hub shows the
 * draft, and (unless --no-preview) deploys a Vercel preview.
 *
 * Every placeholder starts with SCAFFOLD_MARKER ("DRAFT:"): the ship gate
 * refuses a project while any is left, and the claims list starts empty so
 * the fact-check gate cannot pass it either.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { DATA_BUDGETS } from "./budgets.mjs"
import {
  ROOT,
  SCAFFOLD_MARKER,
  dirName,
  listProjects,
  readTemplateIds,
  run,
  today,
  vercelLinked,
  writeJson,
} from "./lib.mjs"

const T0 = Date.now()
const SCAFFOLD = join(dirname(fileURLToPath(import.meta.url)), "scaffold")
const M = SCAFFOLD_MARKER

/** Data files each template's story imports, written empty (never mock values). */
const DATA_FILES = {
  "chart-story": { "rows.json": "[]\n" },
  scrolly: { "rows.json": "[]\n" },
  lookup: { "rows.json": "[]\n" },
  live: { "snapshot.json": "null\n" },
  "map-story": { "areas.json": "[]\n", "areas.topo.json": "null\n" },
}

const DATA_HINTS = {
  "chart-story": 'write("rows.json", [{"name": ..., "value": ...}, ...])',
  scrolly: 'write("rows.json", [{"name": ..., "value": ...}, ...])',
  lookup: 'write("rows.json", [{"key": ..., "name": ..., "value": ..., "aliases": [...]}, ...])',
  live: 'write("snapshot.json", snapshot)  # a LiveSnapshot (kit/live/types.ts)',
  "map-story": 'write("areas.json", [{"name": ..., "value": ...}]); write("areas.topo.json", topo)',
}

export class UsageError extends Error {}

/** Parse argv (after the script name) into options. Throws UsageError. */
export function parseArgs(argv) {
  const opts = { preview: true }
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined || v.startsWith("--")) throw new UsageError(`${a} needs a value.`)
      return v
    }
    if (a === "--template") opts.template = value()
    else if (a === "--skin")
      throw new UsageError("--skin was removed: every trend has the one keymetrics.world look (no skins).")
    else if (a === "--title") opts.title = value()
    else if (a === "--example") opts.example = true
    else if (a === "--no-preview") opts.preview = false
    else if (a.startsWith("--")) throw new UsageError(`Unknown option ${a}.`)
    else pos.push(a)
  }
  if (pos.length === 2 && /^\d+$/.test(pos[0]))
    throw new UsageError(`Trends are not numbered: give only the slug, e.g. \`pnpm new ${pos[1]} --template chart-story\`.`)
  if (pos.length !== 1) throw new UsageError("Give one slug.")
  opts.slug = pos[0]
  return opts
}

/** Check the options against the repo; returns { slug, example, template, title }. Throws UsageError. */
export function validate(opts, root = ROOT) {
  const templates = readTemplateIds(root)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(opts.slug ?? ""))
    throw new UsageError(`Slug must be lowercase letters, digits and single hyphens ([a-z0-9-]+), got "${opts.slug}".`)
  if (/^example-/.test(opts.slug))
    throw new UsageError(`Slugs can't start with "example-" (that prefix marks a kit example's folder): use --example ${opts.slug.replace(/^example-/, "")}.`)
  if (!opts.template) throw new UsageError(`--template is required: ${templates.join(", ")}.`)
  if (!templates.includes(opts.template))
    throw new UsageError(`Unknown template "${opts.template}". Use one of: ${templates.join(", ")}.`)
  if (opts.title !== undefined && !opts.title.trim()) throw new UsageError("--title cannot be empty.")

  const example = Boolean(opts.example)
  const name = dirName(opts.slug, example)
  if (existsSync(join(root, "projects", name))) throw new UsageError(`projects/${name} already exists.`)
  const sameSlug = listProjects(root).find((p) => p.slug === opts.slug)
  if (sameSlug) throw new UsageError(`Slug "${opts.slug}" is already used by projects/${sameSlug.name}.`)
  return { slug: opts.slug, example, template: opts.template, title: opts.title?.trim() }
}

const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m))

/** The draft project.json: valid for kit/project/load.ts, every text field marked. */
export function draftProject({ slug, example = false, template, title }) {
  const pj = {
    slug,
    ...(example ? { example: true } : {}),
    title: `${M} ${title ?? "the trend's short name, 2–4 words, no number"}`,
    hook: `${M} the finding under the title, with its key number (also the hub, the card and the thread): 1–3 plain sentences, first person, no jargon or how-to`,
    topic: `${M} topic`,
    template,
    status: "draft",
    published: today(),
    sources: [
      {
        name: `${M} publisher, dataset title`,
        url: "https://example.org/draft-source",
        period: `${M} period the data covers`,
        retrieved: today(),
        licence: `${M} licence`,
      },
    ],
    methods: `${M} how the numbers were made, in plain words (the Methodology dialog's fallback when story.tsx has no methodology()).`,
    claims: [],
    card: {
      before: `${M} card line before the number`,
      big: "?",
      after: `${M} card line after the number`,
      source: `${M} short source line`,
      alt: `${M} card alt text stating the finding`,
    },
    tools: [
      { name: "Next.js 16", url: "https://nextjs.org" },
      { name: "Claude Code", url: "https://claude.com/claude-code" },
    ],
    // Files under data/public/ a modelled claim needs (model settings, fitted quantities); build.py says when.
    appendix: [],
  }
  if (template === "lookup")
    pj.lookup = {
      data: "lookup.ts",
      question: `${M} the question above the input`,
      placeholder: "Type a name",
      hint: `${M} the line under the input, with examples`,
      noun: "row",
      // pnpm check samples rows from data-k-data regions and gives the reviewer this recipe.
      sampleDerivation: `${M} how to rebuild a sampled row ({row}, on {page}) from the raw source: which source, filters and method, and the tolerance for its figures ({figures})`,
    }
  return pj
}

/** Write the project folder. Returns its absolute path and the files written (relative). */
export function scaffold(spec, root = ROOT) {
  const name = dirName(spec.slug, spec.example)
  const dir = join(root, "projects", name)
  const budget = DATA_BUDGETS[spec.template]
  const vars = {
    SLUG: spec.slug,
    DIR: name,
    TEMPLATE: spec.template,
    BUDGET: budget,
    BUDGET_KB: Math.round(budget / 1024),
    DATA_HINT: DATA_HINTS[spec.template],
  }
  const files = {}
  files["project.json"] = JSON.stringify(draftProject(spec), null, 2) + "\n"
  const tmpl = (p) => fill(readFileSync(join(SCAFFOLD, p), "utf8"), vars)
  files["story.tsx"] = tmpl(`${spec.template}/story.tsx.tmpl`)
  if (spec.template === "lookup") files["lookup.ts"] = tmpl("lookup/lookup.ts.tmpl")
  files["PLAN.md"] = tmpl("common/PLAN.md.tmpl")
  files["fetch.py"] = tmpl("common/fetch.py.tmpl")
  files["build.py"] = tmpl("common/build.py.tmpl")
  files["card.tsx"] = tmpl("common/card.tsx.tmpl")
  files["analysis/README.md"] = fill(ANALYSIS_README, vars)
  files["data/public/.gitkeep"] = ""
  for (const [f, body] of Object.entries(DATA_FILES[spec.template])) files[`data/public/${f}`] = body

  mkdirSync(dir, { recursive: true })
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), body)
  }
  writeJson(join(dir, "cost.json"), {
    started: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    minutes: 0,
    tokens: 0,
    usd: 0,
    ambition: [],
    overrides: [],
    runs: [],
  })
  return { dir, name, files: [...Object.keys(files), "cost.json"].sort() }
}

const ANALYSIS_README = `# Analysis: {{SLUG}}

Notebooks, SQL and scripts that explore the data. The fact-checker never
reads this folder: every number the page states must also be a claim in
\`project.json\`, re-derivable from the raw source alone.

- \`../fetch.py\` recreates \`../data/raw/\` (gitignored, never committed).
- \`../build.py\` writes \`../data/public/\` (committed; budget {{BUDGET_KB}} KB).
`

/** Regenerate kit/project/registry.ts, when the repo has the generator. */
function genRegistry(root) {
  const gen = join(root, "kit", "project", "gen-registry.mjs")
  if (!existsSync(gen)) return "skipped (no kit/project/gen-registry.mjs)"
  const r = run(process.execPath, [gen], { cwd: root, capture: true })
  if (r.code !== 0) throw new Error(`gen-registry failed:\n${r.stderr || r.stdout}`)
  return r.stdout.trim()
}

/** Deploy a preview (never --prod). Returns a line to print. */
function preview(root) {
  if (!vercelLinked(root))
    return "Preview: skipped. This repo is not linked to Vercel yet: run `vercel link` once at the repo root, then `vercel deploy` for a preview URL."
  console.log("Preview: vercel deploy (preview) …")
  const r = run("vercel", ["deploy"], { cwd: root, capture: true })
  if (r.code !== 0) return `Preview: vercel deploy failed (exit ${r.code}).\n${(r.stderr || r.stdout).trim()}`
  const url = r.stdout.trim().split(/\s+/).filter((s) => /^https?:\/\//.test(s)).at(-1)
  return `Preview: ${url ?? r.stdout.trim()}/trends/`
}

export function main(argv, root = ROOT) {
  let spec
  try {
    const opts = parseArgs(argv)
    spec = { ...validate(opts, root), preview: opts.preview }
  } catch (e) {
    if (!(e instanceof UsageError)) throw e
    console.error(`pnpm new: ${e.message}`)
    console.error(
      'Usage: pnpm new <slug> --template <chart-story|scrolly|lookup|live|map-story> [--title "..."] [--example] [--no-preview]'
    )
    return 1
  }
  const { dir, name, files } = scaffold(spec, root)
  console.log(`Created projects/${name}/ (${spec.template}, draft):`)
  for (const f of files) console.log(`  ${f}`)
  console.log(genRegistry(root))
  if (spec.preview) console.log(preview(root))
  else console.log("Preview: skipped (--no-preview).")
  const secs = ((Date.now() - T0) / 1000).toFixed(1)
  console.log(`\nDone in ${secs}s. Next:
  1. Fill in projects/${name}/PLAN.md (story, the finding you hope is true, data).
  2. /aim ${spec.slug}   raise altitude and depth; writes AIM.md and rewrites PLAN.md.
  3. fetch.py → build.py → story.tsx: build v1 (every "${M}" placeholder must go).
  4. /crew ${spec.slug}  specialists review v1; writes CREW.md. Revise.
  5. Pre-judge self-check (build-trend skill section 5), then
     pnpm check ${spec.slug}  fact-check every claim (FACTCHECK.md).
  6. pnpm assets ${spec.slug} → /judge ${spec.slug} → pnpm ship ${spec.slug}.
Dev: pnpm dev, then http://localhost:3000/trends/${spec.slug}`)
  void dir
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
  process.exitCode = main(process.argv.slice(2))
