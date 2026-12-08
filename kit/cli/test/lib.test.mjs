/**
 * Slug resolution (kit/cli/lib.mjs): every CLI command takes a trend's slug
 * (since 2026-12-06 trends are not numbered), on a throwaway projects/ tree.
 */
import { after, before, describe, test } from "node:test"
import assert from "node:assert/strict"

import { dirName, findProject, listProjects, parseDir } from "../lib.mjs"
import { cleanup, tempDir, write } from "./fixture.mjs"

let root
before(() => {
  root = tempDir("lib")
  for (const name of ["tether", "street-ticker", "example-london-rent"]) write(root, `projects/${name}/project.json`, "{}\n")
  write(root, "projects/no-project-json/story.tsx", "\n") // not a project: no project.json
  write(root, "projects/Not_A_Slug/project.json", "{}\n") // not a project: not kebab-case
})
after(() => cleanup(root))

describe("slug resolution", () => {
  test("parseDir: a folder is its slug; example-<slug> is a kit example", () => {
    assert.deepEqual(parseDir("tether"), { slug: "tether", example: false })
    assert.deepEqual(parseDir("example-london-rent"), { slug: "london-rent", example: true })
    assert.equal(parseDir("Not_A_Slug"), null)
    assert.equal(dirName("tether"), "tether")
    assert.equal(dirName("london-rent", true), "example-london-rent")
  })

  test("listProjects: only kebab-case folders that hold a project.json, by slug", () => {
    assert.deepEqual(
      listProjects(root).map((p) => [p.name, p.slug, p.example]),
      [
        ["example-london-rent", "london-rent", true],
        ["street-ticker", "street-ticker", false],
        ["tether", "tether", false],
      ]
    )
  })

  test("findProject: by slug, by folder name, with or without projects/", () => {
    assert.equal(findProject("tether", root).name, "tether")
    assert.equal(findProject("london-rent", root).name, "example-london-rent")
    assert.equal(findProject("example-london-rent", root).name, "example-london-rent")
    assert.equal(findProject("projects/street-ticker/", root).name, "street-ticker")
    assert.equal(findProject("projects\\street-ticker", root).name, "street-ticker")
  })

  test("findProject refuses numbers, unknown slugs and nothing", () => {
    assert.throws(() => findProject("5", root), /Trends are not numbered/)
    assert.throws(() => findProject("ghost", root), /No project matches "ghost".*Slugs: london-rent, street-ticker, tether/)
    assert.throws(() => findProject("", root), /Give a trend's slug/)
  })
})
