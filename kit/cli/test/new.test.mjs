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

let root
const realProjects = existsSync(join(REPO, "projects")) ? readdirSync(join(REPO, "projects")).sort() : []
before(() => {
  root = tempDir("new")
  // new.mjs reads the real TemplateId list from this file.
  mkdirSync(join(root, "kit", "project"), { recursive: true })
  copyFileSync(join(REPO, "kit", "project", "types.ts"), join(root, "kit", "project", "types.ts"))
})
after(() => cleanup(root))

const pnpmNew = (...args) => {
  const env = { ...process.env, KIT_ROOT: root }
  return spawnSync(process.execPath, [NEW, ...args], { env, encoding: "utf8" })
}
const read = (rel) => readFileSync(join(root, rel), "utf8")

describe("pnpm new", () => {
  TEMPLATES.forEach((template) => {
    test(`scaffolds a ${template} project`, () => {
      const slug = `t-${template}`
      const dir = `projects/${slug}`
      const r = pnpmNew(slug, "--template", template, "--no-preview")
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.match(r.stdout, /Done in \d+\.\ds/)
      assert.match(r.stdout, /PLAN\.md/)
      assert.match(r.stdout, /\/aim/)
      assert.match(r.stdout, /Pre-judge self-check/)

      const expected = [
        "PLAN.md",
        "analysis/README.md",
        "build.py",
        "card.tsx",
        "cost.json",
        "data/public/.gitkeep",
        "fetch.py",
        "project.json",
        "story.tsx",
        ...(template === "lookup" ? ["lookup.ts"] : []),
      ]
      for (const f of expected) assert.ok(existsSync(join(root, dir, f)), `${dir}/${f}`)

      const pj = JSON.parse(read(`${dir}/project.json`))
      assert.equal(pj.day, undefined, "trends are not numbered")
      assert.equal(pj.example, undefined)
      assert.match(pj.published, /^\d{4}-\d{2}-\d{2}$/, "a draft carries its planned date")
      assert.equal(pj.slug, slug)
      assert.equal(pj.template, template)
      assert.equal(pj.skin, undefined, "no skins: one look for every trend")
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
      assert.deepEqual(headings, ["## Story", "## Finding I hope is true", "## Data", "## Format"])
      const plan = read(`${dir}/PLAN.md`)
      assert.match(plan, new RegExp(`## Format\\s+${template}\\s`))
      assert.match(plan, /pre-judge self-check/)
      assert.match(plan, /build-trend\/SKILL\.md/)
      assert.doesNotMatch(plan, /\bDay\b/)
      assert.ok((plan.match(/^- \[ \] /gm) ?? []).length >= 5, "the self-check is a checklist")

      const story = read(`${dir}/story.tsx`)
      assert.doesNotMatch(story, /\{\{\w+\}\}/, "no unfilled template variables")
      assert.match(story, /export default function Story|export function chartStory/)
      if (template === "chart-story") assert.match(story, /export function chartStory/)
      // One-thing page: the method goes in the Methodology dialog; the one chart has no title.
      assert.match(story, /export function methodology\(/)
      assert.doesNotMatch(story, /\b(finding|body|caveat):/, "no removed chart-story slots")
      assert.doesNotMatch(story, /<ChartFrame[^>]*\stitle=/, "the one chart does not repeat the headline")
      if (template === "lookup") {
        // Per-row figures sit in a data region from the start, one data-k-row per row.
        assert.match(story, /data-k-data=""/)
        assert.match(story, /data-k-row=/)
      }

      assert.match(read(`${dir}/fetch.py`), /^# \/\/\/ script\n# requires-python/)
      assert.match(read(`${dir}/fetch.py`), /data" \/ "raw"/)
      assert.match(read(`${dir}/build.py`), new RegExp(`BUDGET_BYTES = ${DATA_BUDGETS[template]}\\b`))
      assert.doesNotMatch(read(`${dir}/build.py`), /\{\{\w+\}\}/)
      // a working default card visual, so no card ships blank
      assert.match(read(`${dir}/card.tsx`), /DefaultCardVisual/)
      assert.doesNotMatch(read(`${dir}/card.tsx`), /\{\{\w+\}\}/)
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
    const r = pnpmNew("titled", "--template", "chart-story", "--title", "Rent Gap", "--no-preview")
    assert.equal(r.status, 0, r.stderr)
    assert.equal(JSON.parse(read("projects/titled/project.json")).title, "DRAFT: Rent Gap")
  })

  test("--example scaffolds a kit example in projects/example-<slug>/", () => {
    const r = pnpmNew("kit-a", "--template", "live", "--example", "--no-preview")
    assert.equal(r.status, 0, r.stderr)
    const pj = JSON.parse(read("projects/example-kit-a/project.json"))
    assert.equal(pj.slug, "kit-a")
    assert.equal(pj.example, true)
    assert.match(r.stdout, /\/aim kit-a/)
  })

  test("--skin is refused: skins were removed", () => {
    const r = pnpmNew("t-skin", "--template", "chart-story", "--skin", "treasury", "--no-preview")
    assert.equal(r.status, 1, r.stdout)
    assert.match(r.stderr, /--skin was removed/)
    assert.ok(!existsSync(join(root, "projects", "t-skin")))
  })

  test("without --no-preview and no .vercel/, prints how to link instead of failing", () => {
    const r = pnpmNew("unlinked", "--template", "scrolly")
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /not linked to Vercel yet: run `vercel link`/)
  })

  const refusals = [
    [["t-live", "--template", "live", "--example"], /Slug "t-live" is already used/],
    [["t-chart-story", "--template", "chart-story"], /already exists/],
    [["x", "--template", "pie"], /Unknown template "pie"/],
    [["Bad_Slug", "--template", "live"], /Slug must be/],
    [["example-x", "--template", "live"], /use --example x/],
    [["11", "x", "--template", "live"], /Trends are not numbered/],
    [["x"], /--template is required/],
    [[], /Give one slug/],
    [["a", "b", "--template", "live"], /Give one slug/],
  ]
  for (const [args, re] of refusals)
    test(`refuses: ${args.join(" ")}`, () => {
      const r = pnpmNew(...args, "--no-preview")
      assert.equal(r.status, 1, r.stdout)
      assert.match(r.stderr, re)
    })


  test("the real projects/ is untouched", () => {
    const now = existsSync(join(REPO, "projects")) ? readdirSync(join(REPO, "projects")).sort() : []
    assert.deepEqual(now, realProjects)
  })
})
