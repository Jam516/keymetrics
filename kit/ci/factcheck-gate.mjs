#!/usr/bin/env node
/*
 * Fact-check gate (CI). Every project whose project.json status is "ready"
 * or "live" must have a FACTCHECK.md (written by `pnpm check`) whose YAML
 * front matter says `verdict: PASS`. Drafts are listed and skipped.
 *
 *   node kit/ci/factcheck-gate.mjs
 *
 * Front matter format: see "FACTCHECK.md" in the step 5 interfaces doc:
 *   ---
 *   checked: 2026-12-04
 *   claims: 6
 *   pass: 6
 *   fail: 0
 *   cannot_verify: 0
 *   unclaimed: 0
 *   verdict: PASS
 *   ---
 * The gate also refuses a PASS whose counts contradict it (fail,
 * cannot_verify or unclaimed above 0, or pass below claims), so a
 * hand-edited verdict can't slip through.
 *
 * Exit 1 when any ready/live project fails.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = process.env.KIT_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const PROJECTS = join(ROOT, "projects")

/** Parses flat `key: value` YAML front matter; undefined when there is none. */
export function frontMatter(text) {
  const m = text.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\s*(\r?\n|$)/)
  if (!m) return undefined
  const out = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/)
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, "")
  }
  return out
}

/** Returns a list of problems for one project folder (empty = pass). */
export function checkProject(dir) {
  const file = join(dir, "FACTCHECK.md")
  if (!existsSync(file)) return ["FACTCHECK.md is missing (run pnpm check <slug>)"]
  const fm = frontMatter(readFileSync(file, "utf8"))
  if (!fm) return ["FACTCHECK.md has no YAML front matter"]
  const problems = []
  if (fm.verdict !== "PASS") problems.push(`verdict is ${fm.verdict ? `"${fm.verdict}"` : "missing"}, needs PASS`)
  const n = (k) => (fm[k] === undefined || fm[k] === "" ? undefined : Number(fm[k]))
  for (const k of ["fail", "cannot_verify", "unclaimed"]) {
    const v = n(k)
    if (v === undefined || Number.isNaN(v)) problems.push(`${k} is missing or not a number`)
    else if (v > 0) problems.push(`${k}: ${v}`)
  }
  const claims = n("claims")
  const pass = n("pass")
  if (claims === undefined || pass === undefined || Number.isNaN(claims) || Number.isNaN(pass))
    problems.push("claims/pass counts are missing")
  else if (pass < claims) problems.push(`only ${pass} of ${claims} claims pass`)
  return problems
}

function main() {
  const dirs = existsSync(PROJECTS)
    ? readdirSync(PROJECTS, { withFileTypes: true })
        .filter((d) => d.isDirectory() && existsSync(join(PROJECTS, d.name, "project.json")))
        .map((d) => d.name)
        .sort()
    : []
  let failed = 0
  let gated = 0
  console.log("Fact-check gate (status ready or live needs FACTCHECK.md verdict: PASS)\n")
  for (const name of dirs) {
    const p = JSON.parse(readFileSync(join(PROJECTS, name, "project.json"), "utf8"))
    if (p.status !== "ready" && p.status !== "live") {
      console.log(`  skip  ${name} (${p.status ?? "no status"})`)
      continue
    }
    gated++
    const problems = checkProject(join(PROJECTS, name))
    if (problems.length) {
      failed++
      console.log(`  FAIL  ${name} (${p.status}): ${problems.join("; ")}`)
    } else console.log(`  PASS  ${name} (${p.status})`)
  }
  console.log(`\nfactcheck: ${gated - failed}/${gated} ready/live project(s) pass, ${dirs.length - gated} draft(s) skipped`)
  if (failed) process.exit(1)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) main()
