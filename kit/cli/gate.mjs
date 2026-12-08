/**
 * The ship gate (Ambition system + fact-check), as one function.
 *
 * gate(name, root?) → { ok, failures[] } for projects/<name>/ in the repo at
 * `root`. It reads files and git but changes nothing. Every check runs, so
 * the caller sees the full picture rather than the first failure. The
 * failure strings are what `pnpm ship` prints and what an override records
 * in cost.json `overrides[].failed`.
 *
 * Checks:
 * 1. AIM.md, CREW.md and JUDGE.md exist (/aim, /crew, /judge ran).
 * 2. JUDGE.md front matter says `verdict: PASS`.
 * 3. JUDGE.md `tree` equals the judged tree at HEAD (tree.mjs), so a verdict
 *    from before a later commit does not count.
 * 4. The project folder has no uncommitted changes (`git status --porcelain`),
 *    so HEAD is what gets judged and shipped.
 * 5. FACTCHECK.md exists, says `verdict: PASS` (pnpm check), records
 *    `verified` and `reused` (written by the pnpm check that scans the
 *    rendered page and caches claims; an older FACTCHECK.md, whose unclaimed
 *    numbers came from a model reading story.tsx, does not count), and its
 *    `tree` equals the same judged tree, so story or thread edits after a
 *    passing fact-check need a new one. (The judged tree leaves out
 *    FACTCHECK.md, FACTCHECK.cache.json, JUDGE.md and cost.json: see
 *    UNJUDGED in lib.mjs.)
 * 6. No scaffold placeholders ("DRAFT:") are left in project.json,
 *    story.tsx or lookup.ts.
 */
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { ROOT, findMarkers, frontMatter, gitIn } from "./lib.mjs"
import { judgedTree } from "./tree.mjs"

/** Read a pipeline file's front matter, or a failure string. */
function verdictOf(dir, file) {
  const path = join(dir, file)
  if (!existsSync(path)) return { missing: true }
  const fm = frontMatter(readFileSync(path, "utf8"))
  if (!fm) return { error: `${file} has no front matter (--- … ---)` }
  return { fm }
}

export function gate(name, root = ROOT) {
  const dir = join(root, "projects", name)
  const failures = []
  if (!existsSync(dir)) return { ok: false, failures: [`projects/${name} does not exist`] }

  for (const f of ["AIM.md", "CREW.md", "JUDGE.md"])
    if (!existsSync(join(dir, f))) failures.push(`${f} missing (run /${f.slice(0, -3).toLowerCase()})`)

  let tree
  try {
    tree = judgedTree(name, root)
  } catch (e) {
    failures.push(e.message)
  }

  const judge = verdictOf(dir, "JUDGE.md")
  if (judge.error) failures.push(judge.error)
  if (judge.fm) {
    const v = (judge.fm.verdict ?? "").toUpperCase()
    if (v !== "PASS") failures.push(`JUDGE.md verdict is ${judge.fm.verdict ? `"${judge.fm.verdict}"` : "missing"}, not PASS`)
    if (tree !== undefined) {
      if (!judge.fm.tree) failures.push("JUDGE.md has no tree hash")
      else if (judge.fm.tree !== tree)
        failures.push(
          `JUDGE.md tree ${judge.fm.tree.slice(0, 12)} is stale: the project at HEAD is ${tree.slice(0, 12)} (re-run /judge)`
        )
    }
  }

  let dirty = ""
  try {
    dirty = gitIn(root, ["status", "--porcelain", "--", `projects/${name}`])
  } catch (e) {
    failures.push(`git status failed: ${e.message.split("\n")[0]}`)
  }
  if (dirty) {
    const files = dirty.split("\n").map((l) => l.slice(3))
    failures.push(
      `uncommitted changes in projects/${name}: ${files.slice(0, 5).join(", ")}${files.length > 5 ? ` and ${files.length - 5} more` : ""}`
    )
  }

  const fc = verdictOf(dir, "FACTCHECK.md")
  if (fc.missing) failures.push("FACTCHECK.md missing (run pnpm check)")
  else if (fc.error) failures.push(fc.error)
  else {
    if ((fc.fm.verdict ?? "").toUpperCase() !== "PASS")
      failures.push(`FACTCHECK.md verdict is ${fc.fm.verdict ? `"${fc.fm.verdict}"` : "missing"}, not PASS`)
    if (fc.fm.verified === undefined || fc.fm.reused === undefined)
      failures.push("FACTCHECK.md has no verified/reused counts: it predates the rendered-page scan (re-run pnpm check)")
    if (tree !== undefined) {
      if (!fc.fm.tree) failures.push("FACTCHECK.md has no tree hash (re-run pnpm check)")
      else if (fc.fm.tree !== tree)
        failures.push(
          `FACTCHECK.md tree ${fc.fm.tree.slice(0, 12)} is stale: the project at HEAD is ${tree.slice(0, 12)} (re-run pnpm check)`
        )
    }
  }

  const markers = findMarkers(dir)
  if (markers.length)
    failures.push(
      `scaffold placeholders ("DRAFT:") left in ${markers.slice(0, 6).join(", ")}${markers.length > 6 ? ` and ${markers.length - 6} more` : ""}`
    )

  return { ok: failures.length === 0, failures }
}
