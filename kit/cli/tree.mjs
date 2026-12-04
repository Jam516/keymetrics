#!/usr/bin/env node
/**
 * node kit/cli/tree.mjs <day|slug>
 *
 * Prints the judged tree hash of a project: the git tree of
 * projects/<dir>/ at HEAD, without JUDGE.md and cost.json (the files /judge
 * writes after judging), built with `git ls-tree` + `git mktree`. /judge
 * records it in JUDGE.md front matter (`tree:`); the ship gate recomputes it,
 * so a verdict from before a later commit does not count.
 *
 * Why not `git rev-parse HEAD:projects/<dir>` (the brief's wording): JUDGE.md
 * lives in the folder it hashes, so that could never match.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { ROOT, UNJUDGED, findProject, gitIn } from "./lib.mjs"

/**
 * The judged tree hash of projects/<name> at HEAD in the repo at `root`.
 * Throws when the folder is not in HEAD (never committed).
 */
export function judgedTree(name, root = ROOT) {
  let listing
  try {
    listing = gitIn(root, ["ls-tree", `HEAD:projects/${name}`])
  } catch {
    throw new Error(`projects/${name} is not in HEAD; commit it first.`)
  }
  // Each line: "<mode> <type> <hash>\t<name>"; mktree takes the same format.
  const kept = listing
    .split("\n")
    .filter(Boolean)
    .filter((line) => !UNJUDGED.has(line.slice(line.indexOf("\t") + 1)))
  return gitIn(root, ["mktree"], kept.length ? kept.join("\n") + "\n" : "")
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const p = findProject(process.argv[2])
    console.log(judgedTree(p.name))
  } catch (e) {
    console.error(`tree: ${e.message}`)
    process.exitCode = 1
  }
}
