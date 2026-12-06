/**
 * The ship gate and pnpm ship's override rules, on throwaway git repos.
 * Never touches the real projects/; never deploys (deploy and verify are
 * stubbed, and child processes only run refusals or --dry-run).
 */
import { spawnSync } from "node:child_process"
import { readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { after, beforeEach, describe, test } from "node:test"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

import { gate } from "../gate.mjs"
import { main } from "../ship.mjs"
import { judgedTree, workingTree } from "../tree.mjs"
import { NAME, cleanup, factcheck, git, judge, passingRepo, write } from "./fixture.mjs"

const SHIP = fileURLToPath(new URL("../ship.mjs", import.meta.url))
const repos = []
let root
beforeEach(() => {
  root = passingRepo()
  repos.push(root)
})
after(() => repos.forEach(cleanup))

const dir = () => join(root, "projects", NAME)
const has = (failures, re) => failures.some((f) => re.test(f))

/** Spawn ship.mjs on the fixture. CLAUDECODE is removed unless `env` sets it. */
function ship(args, env = {}) {
  const childEnv = { ...process.env, KIT_ROOT: root, ...env }
  if (!("CLAUDECODE" in env)) delete childEnv.CLAUDECODE
  return spawnSync(process.execPath, [SHIP, ...args], { env: childEnv, encoding: "utf8" })
}

/** Stubs for ship's checks, Vercel link, deploy and OG verify: nothing leaves the machine. */
const stubs = () => {
  const calls = { checks: 0, deploy: 0, verify: [] }
  return {
    calls,
    deps: {
      checks: () => [() => (calls.checks++, { name: "stub check", ok: true })],
      linked: () => true,
      deploy: () => (calls.deploy++, { ok: true }),
      verify: async (url) => (calls.verify.push(url), { ok: true, failures: [], images: [] }),
    },
  }
}

describe("gate", () => {
  test("PASS passes", () => {
    const g = gate(NAME, root)
    assert.deepEqual(g, { ok: true, failures: [] })
  })

  for (const f of ["AIM.md", "CREW.md", "JUDGE.md"])
    test(`${f} missing fails`, () => {
      rmSync(join(dir(), f))
      git(root, "add", "-A")
      git(root, "commit", "-q", "-m", `drop ${f}`)
      const g = gate(NAME, root)
      assert.equal(g.ok, false)
      assert.ok(has(g.failures, new RegExp(`^${f.replace(".", "\\.")} missing`)), g.failures.join("\n"))
    })

  test("JUDGE.md verdict FAIL fails", () => {
    judge(root, "FAIL")
    const g = gate(NAME, root)
    assert.equal(g.ok, false)
    assert.ok(has(g.failures, /JUDGE\.md verdict is "FAIL"/), g.failures.join("\n"))
  })

  test("stale tree hash (edit and commit after judging) fails", () => {
    const judged = judgedTree(NAME, root)
    write(root, `projects/${NAME}/story.tsx`, "export default function Story() { return <p>v2</p> }\n")
    git(root, "commit", "-q", "-am", "v2 after judging")
    assert.notEqual(judgedTree(NAME, root), judged)
    const g = gate(NAME, root)
    assert.equal(g.ok, false)
    assert.ok(has(g.failures, /JUDGE\.md tree .* is stale/), g.failures.join("\n"))
  })

  test("the judged tree ignores FACTCHECK.md too", () => {
    const judged = judgedTree(NAME, root)
    factcheck(root, "PASS")
    assert.equal(judgedTree(NAME, root), judged)
    assert.equal(gate(NAME, root).ok, true)
  })

  test("the on-disk tree equals the HEAD tree once committed, and differs while an edit is uncommitted", () => {
    assert.equal(workingTree(NAME, root), judgedTree(NAME, root))
    write(root, `projects/${NAME}/story.tsx`, "export default function Story() { return <p>wip</p> }\n")
    const onDisk = workingTree(NAME, root)
    assert.notEqual(onDisk, judgedTree(NAME, root))
    write(root, `projects/${NAME}/new.txt`, "untracked\n")
    assert.notEqual(workingTree(NAME, root), onDisk, "untracked files count")
    assert.match(git(root, "status", "--porcelain"), /\?\? projects\/fixture\/new\.txt/, "the real index is untouched")
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "wip")
    assert.equal(judgedTree(NAME, root), workingTree(NAME, root))
  })

  test("the judged tree ignores JUDGE.md and cost.json", () => {
    const judged = judgedTree(NAME, root)
    write(root, `projects/${NAME}/cost.json`, '{"minutes": 5}\n')
    git(root, "commit", "-q", "-am", "cost only")
    assert.equal(judgedTree(NAME, root), judged)
    assert.equal(gate(NAME, root).ok, true)
  })

  test("uncommitted change fails", () => {
    write(root, `projects/${NAME}/story.tsx`, "export default function Story() { return <p>wip</p> }\n")
    const g = gate(NAME, root)
    assert.equal(g.ok, false)
    assert.ok(has(g.failures, /uncommitted changes in projects\/fixture: .*story\.tsx/), g.failures.join("\n"))
  })

  test("untracked file fails", () => {
    write(root, `projects/${NAME}/notes.txt`, "x\n")
    assert.ok(has(gate(NAME, root).failures, /uncommitted changes/))
  })

  test("FACTCHECK.md FAIL fails", () => {
    factcheck(root, "FAIL")
    const g = gate(NAME, root)
    assert.deepEqual(g.failures, ['FACTCHECK.md verdict is "FAIL", not PASS'])
  })

  test("FACTCHECK.md without a tree fails", () => {
    factcheck(root, "PASS", null)
    assert.deepEqual(gate(NAME, root).failures, ["FACTCHECK.md has no tree hash (re-run pnpm check)"])
  })

  test("FACTCHECK.md from before the rendered-page scan (no verified/reused) fails", () => {
    factcheck(root, "PASS", undefined, { counts: false })
    assert.deepEqual(gate(NAME, root).failures, ["FACTCHECK.md has no verified/reused counts: it predates the rendered-page scan (re-run pnpm check)"])
  })

  test("an edit after a passing fact-check fails, even when re-judged", () => {
    write(root, `projects/${NAME}/story.tsx`, "export default function Story() { return <p>edited after the check</p> }\n")
    git(root, "commit", "-q", "-am", "story edit after check")
    judge(root, "PASS")
    const g = gate(NAME, root)
    assert.equal(g.failures.length, 1, g.failures.join("\n"))
    assert.match(g.failures[0], /^FACTCHECK\.md tree [0-9a-f]{12} is stale: .*re-run pnpm check/)
    factcheck(root, "PASS")
    judge(root, "PASS")
    assert.equal(gate(NAME, root).ok, true)
  })

  test("FACTCHECK.md missing fails", () => {
    rmSync(join(dir(), "FACTCHECK.md"))
    git(root, "commit", "-q", "-am", "no factcheck")
    judge(root, "PASS")
    assert.ok(has(gate(NAME, root).failures, /FACTCHECK\.md missing/))
  })

  test("scaffold placeholders fail", () => {
    const pj = JSON.parse(readFileSync(join(dir(), "project.json"), "utf8"))
    pj.title = "DRAFT: the headline"
    write(root, `projects/${NAME}/project.json`, JSON.stringify(pj))
    write(root, `projects/${NAME}/story.tsx`, "// ok\nexport default () => <p>DRAFT: body</p>\n")
    git(root, "commit", "-q", "-am", "draft")
    factcheck(root, "PASS")
    judge(root, "PASS")
    const g = gate(NAME, root)
    assert.equal(g.failures.length, 1)
    assert.match(g.failures[0], /placeholders .*project\.json: title, story\.tsx:2/)
  })
})

describe("pnpm ship", () => {
  test("refuses a failing gate and prints each failure (child, --dry-run)", () => {
    rmSync(join(dir(), "AIM.md"))
    judge(root, "FAIL")
    const r = ship(["fixture", "--dry-run"])
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /- AIM\.md missing/)
    assert.match(r.stdout, /- JUDGE\.md verdict is "FAIL"/)
    assert.match(r.stdout, /- JUDGE\.md tree .* is stale/)
    assert.match(r.stderr, /refused/)
  })

  test("--dry-run on a passing project runs the checks and changes nothing", async () => {
    const before = readFileSync(join(dir(), "project.json"), "utf8")
    const head = git(root, "rev-parse", "HEAD")
    const { calls, deps } = stubs()
    const code = await main(["fixture", "--dry-run"], { root, env: {}, deps })
    assert.equal(code, 0)
    assert.equal(calls.checks, 1)
    assert.equal(calls.deploy, 0)
    assert.equal(readFileSync(join(dir(), "project.json"), "utf8"), before)
    assert.equal(git(root, "rev-parse", "HEAD"), head)
  })

  test("a passing project ships: live, committed, deployed, OG verified (stubbed deploy)", async () => {
    const { calls, deps } = stubs()
    const code = await main(["fixture"], { root, env: {}, deps })
    assert.equal(code, 0)
    const pj = JSON.parse(readFileSync(join(dir(), "project.json"), "utf8"))
    assert.equal(pj.status, "live")
    assert.match(pj.published, /^\d{4}-\d{2}-\d{2}$/)
    const cost = JSON.parse(readFileSync(join(dir(), "cost.json"), "utf8"))
    assert.ok(cost.minutes > 0, "minutes set from started")
    assert.deepEqual(cost.overrides, [])
    assert.match(git(root, "log", "-1", "--format=%s"), /^Ship fixture: A fixture title/)
    assert.equal(git(root, "status", "--porcelain"), "")
    assert.equal(calls.deploy, 1)
    assert.deepEqual(calls.verify, ["https://keymetrics.world/trends/fixture"])
  })

  test("--override with a reason passes and records the reason, date and failures in cost.json", async () => {
    rmSync(join(dir(), "CREW.md"))
    git(root, "commit", "-q", "-am", "no crew")
    const failed = gate(NAME, root).failures
    assert.ok(failed.length >= 2)
    const { calls, deps } = stubs()
    const code = await main(["fixture", "--override", "judge agent down; numbers checked by hand"], { root, env: {}, deps })
    assert.equal(code, 0)
    const cost = JSON.parse(readFileSync(join(dir(), "cost.json"), "utf8"))
    assert.equal(cost.overrides.length, 1)
    const o = cost.overrides[0]
    assert.equal(o.reason, "judge agent down; numbers checked by hand")
    assert.match(o.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.deepEqual(o.failed, failed)
    assert.equal(calls.deploy, 1)
  })

  test("--override with an empty reason is refused (child)", () => {
    rmSync(join(dir(), "CREW.md"))
    git(root, "commit", "-q", "-am", "no crew")
    for (const args of [["fixture", "--override", ""], ["fixture", "--override", "   "], ["fixture", "--override"]]) {
      const r = ship([...args, "--dry-run"])
      assert.equal(r.status, 1, r.stdout + r.stderr)
      assert.match(r.stderr, /--override needs a reason/)
    }
    const cost = JSON.parse(readFileSync(join(dir(), "cost.json"), "utf8"))
    assert.deepEqual(cost.overrides, [])
  })

  test("--override is refused when CLAUDECODE is set (child)", () => {
    rmSync(join(dir(), "CREW.md"))
    git(root, "commit", "-q", "-am", "no crew")
    const r = ship(["fixture", "--override", "a real reason", "--dry-run"], { CLAUDECODE: "1" })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /CLAUDECODE is set/)
    assert.match(r.stderr, /Kofi's call only/)
    const cost = JSON.parse(readFileSync(join(dir(), "cost.json"), "utf8"))
    assert.deepEqual(cost.overrides, [])
  })

  test("--override is refused in-process too when env has CLAUDECODE", async () => {
    const { calls, deps } = stubs()
    const code = await main(["fixture", "--override", "reason"], { root, env: { CLAUDECODE: "1" }, deps })
    assert.equal(code, 1)
    assert.equal(calls.checks, 0)
  })
})

describe("tree.mjs --judge-base", () => {
  test("follows a folder rename to the commit that last wrote JUDGE.md", async () => {
    const { judgeBase } = await import("../tree.mjs")
    const judged = git(root, "log", "-1", "--format=%H", "--", `projects/${NAME}/JUDGE.md`)
    assert.deepEqual(judgeBase(NAME, root), { base: judged, dir: `projects/${NAME}` })
    git(root, "mv", `projects/${NAME}`, "projects/renamed")
    git(root, "commit", "-q", "-m", "rename the folder")
    assert.deepEqual(judgeBase("renamed", root), { base: judged, dir: `projects/${NAME}` })
  })
})
