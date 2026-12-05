/**
 * pnpm new on a throwaway root (KIT_ROOT): every template scaffolds the
 * expected files, the draft is unmistakable, and bad input is refused.
 * Never touches the real projects/ (and --no-preview: never deploys).
 */
import { spawnSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

import { DATA_BUDGETS } from "../budgets.mjs"
import { findMarkers } from "../lib.mjs"
import { cleanup, tempDir } from "./fixture.mjs"

const NEW = fileURLToPath(new URL("../new.mjs", import.meta.url))
const REPO = fileURLToPath(new URL("../../../", import.meta.url))
const TEMPLATES = ["chart-story", "scrolly", "lookup", "live", "map-story"]
const SKINS = ["instrument", "terminal", "after-dark", "storefront", "textile", "treasury"]

let root
const realProjects = existsSync(join(REPO, "projects")) ? readdirSync(join(REPO, "projects")).sort() : []
before(() => {
  root = tempDir("new")
  // new.mjs reads the real TemplateId and SkinId lists from these two files.
  mkdirSync(join(root, "kit", "project"), { recursive: true })
  copyFileSync(join(REPO, "kit", "project", "types.ts"), join(root, "kit", "project", "types.ts"))
  copyFileSync(join(REPO, "kit", "skins.ts"), join(root, "kit", "skins.ts"))
})
after(() => cleanup(root))

const pnpmNew = (...args) => {
  const env = { ...process.env, KIT_ROOT: root }
  return spawnSync(process.execPath, [NEW, ...args], { env, encoding: "utf8" })
}
const read = (rel) => readFileSync(join(root, rel), "utf8")

describe("pnpm new", () => {
  TEMPLATES.forEach((template, i) => {
    test(`scaffolds a ${template} project`, () => {
      const day = 11 + i
      const slug = `t-${template}`
      const dir = `projects/day-${day}-${slug}`
      const r = pnpmNew(String(day), slug, "--template", template, "--skin", SKINS[i], "--no-preview")
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.match(r.stdout, /Done in \d+\.\ds/)
      assert.match(r.stdout, /PLAN\.md/)
      assert.match(r.stdout, /\/aim/)
      assert.match(r.stdout, /Pre-judge self-check/)

      const expected = [
        "PLAN.md",
        "analysis/README.md",
        "build.py",
        "cost.json",
        "data/public/.gitkeep",
        "fetch.py",
        "project.json",
        "story.tsx",
        ...(template === "lookup" ? ["lookup.ts"] : []),
      ]
      for (const f of expected) assert.ok(existsSync(join(root, dir, f)), `${dir}/${f}`)

      const pj = JSON.parse(read(`${dir}/project.json`))
      assert.equal(pj.day, day)
      assert.equal(pj.slug, slug)
      assert.equal(pj.template, template)
      assert.equal(pj.skin, SKINS[i])
      assert.equal(pj.status, "draft")
      assert.match(pj.title, /^DRAFT: /)
      assert.match(pj.hook, /^DRAFT: /)
      assert.deepEqual(pj.claims, [])
      assert.equal(pj.sources.length, 1)
      assert.match(pj.sources[0].retrieved, /^\d{4}-\d{2}-\d{2}$/)
      assert.deepEqual(pj.appendix, [], "every template starts with an empty appendix")
      if (template === "lookup") {
        assert.equal(pj.lookup.data, "lookup.ts")
        // The sample recipe is a placeholder the ship gate refuses, so it can't be forgotten.
        assert.match(pj.lookup.sampleDerivation, /^DRAFT: /)
        for (const ph of ["{page}", "{row}", "{figures}"]) assert.ok(pj.lookup.sampleDerivation.includes(ph), ph)
      } else assert.equal(pj.lookup, undefined)

      const cost = JSON.parse(read(`${dir}/cost.json`))
      assert.ok(!Number.isNaN(Date.parse(cost.started)))
      assert.deepEqual(
        { ...cost, started: 0 },
        { started: 0, minutes: 0, tokens: 0, usd: 0, ambition: [], overrides: [], runs: [] }
      )

      const headings = read(`${dir}/PLAN.md`).match(/^## .+$/gm)
      assert.deepEqual(headings, ["## Story", "## Finding I hope is true", "## Data", "## Format", "## Skin"])
      const plan = read(`${dir}/PLAN.md`)
      assert.match(plan, new RegExp(`## Format\\s+${template}\\s`))
      assert.match(plan, new RegExp(`## Skin\\s+${SKINS[i]}\\s`))
      assert.match(plan, /pre-judge self-check/)
      assert.match(plan, /build-day\/SKILL\.md/)
      assert.ok((plan.match(/^- \[ \] /gm) ?? []).length >= 5, "the self-check is a checklist")

      const story = read(`${dir}/story.tsx`)
      assert.doesNotMatch(story, /\{\{\w+\}\}/, "no unfilled template variables")
      assert.match(story, /export default function Story|export function chartStory/)
      if (template === "chart-story") assert.match(story, /export function chartStory/)
      if (template === "lookup") {
        // Per-row figures sit in a data region from the start, one data-k-row per row.
        assert.match(story, /data-k-data=""/)
        assert.match(story, /data-k-row=/)
      }

      assert.match(read(`${dir}/fetch.py`), /^# \/\/\/ script\n# requires-python/)
      assert.match(read(`${dir}/fetch.py`), /data" \/ "raw"/)
      assert.match(read(`${dir}/build.py`), new RegExp(`BUDGET_BYTES = ${DATA_BUDGETS[template]}\\b`))
      assert.doesNotMatch(read(`${dir}/build.py`), /\{\{\w+\}\}/)
      // build.py says when to use project.json appendix, and prints each data/public file's size.
      assert.match(read(`${dir}/build.py`), /"appendix"/)
      assert.match(read(`${dir}/build.py`), /for f in files:\s+print\(f"build\.py: +\{f\.relative_to\(PUBLIC\)/)

      // The draft can never pass the ship gate's placeholder check.
      const markers = findMarkers(join(root, dir))
      assert.ok(markers.includes("project.json: title"))
      assert.ok(markers.some((m) => m.startsWith("story.tsx:")))
      if (template === "lookup") assert.ok(markers.includes("project.json: lookup.sampleDerivation"))
    })
  })

  test("--title is kept behind the draft marker", () => {
    const r = pnpmNew("16", "titled", "--template", "chart-story", "--skin", "instrument", "--title", "Rents rose 9%", "--no-preview")
    assert.equal(r.status, 0, r.stderr)
    assert.equal(JSON.parse(read("projects/day-16-titled/project.json")).title, "DRAFT: Rents rose 9%")
  })

  test("accepts every skin in kit/skins.ts, treasury included", () => {
    const r = pnpmNew("18", "t-treasury", "--template", "chart-story", "--skin", "treasury", "--no-preview")
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.equal(JSON.parse(read("projects/day-18-t-treasury/project.json")).skin, "treasury")
    const bad = pnpmNew("9", "x", "--template", "live", "--skin", "dark", "--no-preview")
    assert.match(bad.stderr, new RegExp(SKINS.join(", ")))
  })

  test("without --no-preview and no .vercel/, prints how to link instead of failing", () => {
    const r = pnpmNew("17", "unlinked", "--template", "scrolly", "--skin", "terminal")
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /not linked to Vercel yet: run `vercel link`/)
  })

  const refusals = [
    [["11", "other", "--template", "live", "--skin", "instrument"], /Day 11 is already taken/],
    [["0", "t-live", "--template", "live", "--skin", "instrument"], /Slug "t-live" is already used/],
    [["11", "t-chart-story", "--template", "chart-story", "--skin", "instrument"], /already exists/],
    [["9", "x", "--template", "pie", "--skin", "instrument"], /Unknown template "pie"/],
    [["9", "x", "--template", "live", "--skin", "dark"], /Unknown skin "dark"/],
    [["9", "Bad_Slug", "--template", "live", "--skin", "instrument"], /Slug must be/],
    [["21", "x", "--template", "live", "--skin", "instrument"], /Day must be a whole number from 0 to 20/],
    [["9", "x", "--skin", "instrument"], /--template is required/],
    [["9"], /Give a day and a slug/],
  ]
  for (const [args, re] of refusals)
    test(`refuses: ${args.join(" ")}`, () => {
      const r = pnpmNew(...args, "--no-preview")
      assert.equal(r.status, 1, r.stdout)
      assert.match(r.stderr, re)
    })

  test("day 0 may repeat (kit examples)", () => {
    assert.equal(pnpmNew("0", "kit-a", "--template", "live", "--skin", "instrument", "--no-preview").status, 0)
    assert.equal(pnpmNew("0", "kit-b", "--template", "live", "--skin", "instrument", "--no-preview").status, 0)
  })

  test("the real projects/ is untouched", () => {
    const now = existsSync(join(REPO, "projects")) ? readdirSync(join(REPO, "projects")).sort() : []
    assert.deepEqual(now, realProjects)
  })
})
