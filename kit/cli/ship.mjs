#!/usr/bin/env node
/**
 * pnpm ship <day|slug> [--override "<reason>"] [--dry-run]
 *
 * 1. Gate (kit/cli/gate.mjs): AIM/CREW/JUDGE present, JUDGE PASS on the
 *    current tree, folder committed, FACTCHECK PASS, no scaffold placeholders.
 *    Failing → exit 1 listing every failure, unless --override "<reason>":
 *    Kofi's call only. It is refused when CLAUDECODE is set (agent shells)
 *    and recorded in cost.json `overrides` as { reason, date, failed }; the
 *    story's "How I built this" footer prints it.
 * 2. Checks: pnpm typecheck, lint, test, build; data/public/ against the
 *    template budget (kit/cli/budgets.mjs); pnpm ci:budget when
 *    kit/ci/bundle-budget.mjs exists.
 * 3. Unless --dry-run: project.json status "live", published (if unset) and
 *    updated = today; cost.json minutes from `started`; commit the project
 *    folder only ("Ship Day N: <title>"); `vercel deploy --prod`; then verify
 *    the OG/Twitter tags and card image on https://keymetrics.world/20/<slug>.
 *
 * --dry-run runs the gate and the checks, prints what it would change and
 * deploy, and changes nothing. Agents only ever run it with --dry-run.
 */
import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { DATA_BUDGETS, kb } from "./budgets.mjs"
import { gate } from "./gate.mjs"
import { ROOT, dirSize, findProject, gitIn, readCost, readJson, run, today, vercelLinked, writeJson } from "./lib.mjs"
import { verifyOg } from "./og-verify.mjs"

export const SITE = "https://keymetrics.world"

export class UsageError extends Error {}

export function parseArgs(argv) {
  const opts = { dryRun: false }
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--dry-run") opts.dryRun = true
    else if (a === "--override") {
      const v = argv[i + 1]
      opts.override = v === undefined || v.startsWith("--") ? "" : v
      if (v !== undefined && !v.startsWith("--")) i++
    } else if (a.startsWith("--override=")) opts.override = a.slice("--override=".length)
    else if (a.startsWith("--")) throw new UsageError(`Unknown option ${a}.`)
    else pos.push(a)
  }
  if (pos.length !== 1) throw new UsageError("Give one day number or slug.")
  opts.target = pos[0]
  return opts
}

/** The default checks: each returns { name, ok, detail? }. */
function defaultChecks({ root, project, template }) {
  const pnpm = (script) => () => {
    console.log(`\n$ pnpm ${script}`)
    const r = run("pnpm", [script], { cwd: root })
    return { name: `pnpm ${script}`, ok: r.code === 0, detail: r.code === 0 ? undefined : `exit ${r.code}` }
  }
  const budget = () => {
    const size = dirSize(join(project.dir, "data", "public"))
    const max = DATA_BUDGETS[template]
    return {
      name: `data/public budget (${template})`,
      ok: max !== undefined && size <= max,
      detail: max === undefined ? `no budget for template "${template}"` : `${kb(size)} of ${kb(max)}`,
    }
  }
  const checks = [pnpm("typecheck"), pnpm("lint"), pnpm("test"), pnpm("build"), budget]
  if (existsSync(join(root, "kit", "ci", "bundle-budget.mjs"))) checks.push(pnpm("ci:budget"))
  return checks
}

const defaultDeps = {
  checks: defaultChecks,
  linked: (root) => vercelLinked(root),
  deploy: (root) => {
    console.log("\n$ vercel deploy --prod")
    const r = run("vercel", ["deploy", "--prod"], { cwd: root })
    return { ok: r.code === 0, detail: `exit ${r.code}` }
  },
  verify: async (url) => {
    // The new deployment can take a moment to serve on the domain: retry.
    let last
    for (let i = 0; i < 4; i++) {
      if (i) await new Promise((r) => setTimeout(r, 10_000))
      last = await verifyOg(url)
      if (last.ok) break
    }
    return last
  },
}

/** Minutes from cost.json `started` to `now`, or undefined when it has no valid start. */
export function minutesSince(started, now = new Date()) {
  const t = Date.parse(started ?? "")
  return Number.isFinite(t) ? Math.max(0, Math.round((now.getTime() - t) / 60000)) : undefined
}

/**
 * Run ship. Returns the exit code. `root`, `env` and `deps` are injectable
 * for the tests (deps: checks, linked, deploy, verify).
 */
export async function main(argv, { root = ROOT, env = process.env, deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps }
  let opts, project
  try {
    opts = parseArgs(argv)
  } catch (e) {
    console.error(`pnpm ship: ${e.message}\nUsage: pnpm ship <day|slug> [--override "<reason>"] [--dry-run]`)
    return 2
  }
  if (opts.override !== undefined) {
    if (env.CLAUDECODE) {
      console.error(
        "pnpm ship: --override refused. CLAUDECODE is set, so this is an agent shell, and overriding the ship gate is Kofi's call only. Fix the failures, or report them to Kofi."
      )
      return 1
    }
    if (!opts.override.trim()) {
      console.error('pnpm ship: --override needs a reason, e.g. --override "judge agent down; numbers checked by hand"')
      return 1
    }
  }
  try {
    project = findProject(opts.target, root)
  } catch (e) {
    console.error(`pnpm ship: ${e.message}`)
    return 1
  }
  const pjFile = join(project.dir, "project.json")
  if (!existsSync(pjFile)) {
    console.error(`pnpm ship: projects/${project.name}/project.json is missing`)
    return 1
  }
  const pj = readJson(pjFile)
  const mode = opts.dryRun ? " (dry run: nothing will change)" : ""
  console.log(`Ship Day ${project.day}: ${pj.title}${mode}`)

  // 1. Gate
  const g = gate(project.name, root)
  let override
  if (g.ok) console.log("Gate: PASS")
  else {
    console.log(`Gate: FAIL (${g.failures.length})`)
    for (const f of g.failures) console.log(`  - ${f}`)
    if (opts.override === undefined) {
      console.error("\npnpm ship: refused. Fix the failures above (see CLAUDE.md, the stage gates) and run it again.")
      return 1
    }
    override = { reason: opts.override.trim(), date: today(), failed: g.failures }
    console.log(`Gate overridden by Kofi: "${override.reason}". This is recorded in cost.json and shown in the story footer.`)
  }

  // 2. Checks
  const results = []
  for (const check of d.checks({ root, project, template: pj.template })) {
    const r = await check()
    results.push(r)
    if (!r.ok) break
  }
  console.log("\nChecks:")
  for (const r of results) console.log(`  ${r.ok ? "PASS" : "FAIL"} ${r.name}${r.detail ? ` (${r.detail})` : ""}`)
  if (results.some((r) => !r.ok)) {
    console.error("\npnpm ship: refused. A check failed.")
    return 1
  }

  // 3. Plan
  const date = today()
  const url = `${SITE}/20/${pj.slug}`
  const cost = readCost(project.dir)
  const mins = minutesSince(cost.started)
  const nextPj = { ...pj, status: "live", published: pj.published ?? date, updated: date }
  const nextCost = { ...cost }
  nextCost.overrides = [...(cost.overrides ?? [])]
  nextCost.runs ??= []
  if (mins !== undefined && mins > (cost.minutes ?? 0)) nextCost.minutes = mins
  if (override) nextCost.overrides.push(override)
  const message = `Ship Day ${project.day}: ${pj.title}`

  const plan = [
    `project.json: status "${pj.status}" → "live", published ${pj.published ?? "(unset)"} → ${nextPj.published}, updated → ${date}`,
    `cost.json: minutes ${cost.minutes ?? "(unset)"} → ${nextCost.minutes ?? "(unchanged)"}${override ? `, add override ${JSON.stringify(override)}` : ""}`,
    `git commit projects/${project.name}/ -m "${message}"`,
    "vercel deploy --prod",
    `verify OG and Twitter card tags and the 1200×630 PNG on ${url}`,
  ]
  if (opts.dryRun) {
    console.log("\nWould:")
    for (const p of plan) console.log(`  - ${p}`)
    if (!d.linked(root)) console.log("  (not linked to Vercel yet: `vercel link` before a real ship)")
    console.log("\nDry run: nothing changed.")
    return 0
  }

  // 4. Ship
  if (!d.linked(root)) {
    console.error("pnpm ship: this repo is not linked to Vercel. Run `vercel link` once at the repo root, then ship again.")
    return 1
  }
  writeJson(pjFile, nextPj)
  writeJson(join(project.dir, "cost.json"), nextCost)
  gitIn(root, ["add", "-A", "--", `projects/${project.name}`])
  gitIn(root, ["commit", "-m", message, "--", `projects/${project.name}`])
  console.log(`\nCommitted: ${gitIn(root, ["rev-parse", "--short", "HEAD"])} ${message}`)

  const dep = await d.deploy(root)
  if (!dep.ok) {
    console.error(
      `pnpm ship: vercel deploy --prod failed (${dep.detail}). The ship commit stays; retry with \`vercel deploy --prod\`, then \`node kit/cli/og-verify.mjs ${url}\`.`
    )
    return 1
  }
  const og = await d.verify(url)
  console.log(`\nOG check on ${url}:`)
  for (const img of og.images ?? []) console.log(`  image ${img.url}: ${img.status} ${img.type} ${img.width}×${img.height}`)
  if (!og.ok) {
    for (const f of og.failures) console.error(`  FAIL ${f}`)
    console.error("pnpm ship: deployed, but the card did not verify. Check the page, then `node kit/cli/og-verify.mjs " + url + "`.")
    return 1
  }
  console.log(`  PASS\n\nLive: ${url}`)
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
  process.exitCode = await main(process.argv.slice(2))
