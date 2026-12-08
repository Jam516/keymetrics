#!/usr/bin/env node
/**
 * node kit/cli/tree.mjs <slug> [--worktree | --judge-base]
 *
 * Prints the judged tree hash of a project: the git tree of
 * projects/<dir>/ at HEAD, without JUDGE.md, cost.json, FACTCHECK.md and
 * FACTCHECK.cache.json (the files the gates write after looking at the
 * tree; UNJUDGED in lib.mjs), built with
 * `git ls-tree` + `git mktree`. `pnpm check` records it in FACTCHECK.md and
 * /judge in JUDGE.md front matter (`tree:`); the ship gate recomputes it, so
 * a fact-check or verdict from before a later edit does not count.
 *
 * --worktree hashes the folder as it is on disk instead (tracked and
 * untracked files, minus .gitignored ones), through a throwaway index: the
 * same hash HEAD will have once those files are committed. pnpm check uses
 * it, since it may run before the commit.
 *
 * --judge-base prints the re-run base for /judge: the commit that last wrote
 * JUDGE.md's content (`base <hash>`) and the folder's path at that commit
 * (`dir projects/<old>`), found by JUDGE.md's content, so a folder
 * moved since keeps its base instead of returning the rename commit.
 *
 * Why not `git rev-parse HEAD:projects/<dir>` (the brief's wording): JUDGE.md
 * lives in the folder it hashes, so that could never match.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { ROOT, UNJUDGED, findProject, gitIn } from "./lib.mjs"

/** mktree of a `git ls-tree` listing, minus the UNJUDGED files. */
function judgedOf(root, listing) {
  // Each line: "<mode> <type> <hash>\t<name>"; mktree takes the same format.
  const kept = listing
    .split("\n")
    .filter(Boolean)
    .filter((line) => !UNJUDGED.has(line.slice(line.indexOf("\t") + 1)))
  return gitIn(root, ["mktree"], kept.length ? kept.join("\n") + "\n" : "")
}

/**
 * The judged tree hash of projects/<name> at HEAD (or `rev`) in the repo at
 * `root`. Throws when the folder is not in that commit (never committed).
 */
export function judgedTree(name, root = ROOT, rev = "HEAD") {
  let listing
  try {
    listing = gitIn(root, ["ls-tree", `${rev}:projects/${name}`])
  } catch {
    throw new Error(`projects/${name} is not in ${rev}; commit it first.`)
  }
  return judgedOf(root, listing)
}

/**
 * The judged tree hash of projects/<name> as it is on disk (committed or
 * not), through a throwaway index so the real one is untouched. Equals
 * judgedTree(name) once the folder is committed as it stands.
 */
export function workingTree(name, root = ROOT) {
  const tmp = mkdtempSync(join(tmpdir(), "kit-tree-"))
  const git = (args) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, GIT_INDEX_FILE: join(tmp, "index") },
    }).trimEnd()
  try {
    git(["add", "-A", "--", `projects/${name}`])
    const tree = git(["write-tree", `--prefix=projects/${name}/`])
    return judgedOf(root, gitIn(root, ["ls-tree", tree]))
  } catch (e) {
    throw new Error(`can't hash projects/${name} on disk: ${String(e.message).split("\n")[0]}`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * The commit that last added or modified projects/<name>/JUDGE.md's content,
 * following renames, and the folder's path at that commit. null if never judged.
 */
export function judgeBase(name, root = ROOT) {
  // By content, not by path: the newest commit that introduced the blob
  // JUDGE.md has at HEAD, i.e. the newest commit touching that blob whose
  // parent did not already hold it as a JUDGE.md (a folder rename does, so it
  // is skipped). `git log --follow` was not used: it pairs small files by
  // similarity and can take FACTCHECK.md for JUDGE.md's ancestor.
  let blob
  try {
    blob = gitIn(root, ["rev-parse", "--verify", "-q", `HEAD:projects/${name}/JUDGE.md`])
  } catch {
    return null
  }
  const parentHasIt = (c) => {
    try {
      return gitIn(root, ["ls-tree", "-r", `${c}^`, "--", "projects"])
        .split("\n")
        .some((l) => l.includes(` ${blob}\t`) && l.endsWith("/JUDGE.md"))
    } catch {
      return false // root commit
    }
  }
  const candidates = gitIn(root, ["log", "--format=%H", `--find-object=${blob}`, "HEAD"])
    .split("\n").map((l) => l.trim()).filter(Boolean)
  const base = candidates.find((c) => !parentHasIt(c))
  if (!base) return null
  const paths = gitIn(root, [
    "diff-tree", "-r", "--root", "--no-commit-id", "--name-only", "--no-renames",
    `--find-object=${blob}`, base,
  ]).split("\n").map((l) => l.trim()).filter((l) => l.endsWith("/JUDGE.md"))
  const path = paths.find((l) => l === `projects/${name}/JUDGE.md`) ?? paths[0]
  return path ? { base, dir: path.replace(/\/JUDGE\.md$/, "") } : null
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const args = process.argv.slice(2)
    const p = findProject(args.find((a) => !a.startsWith("--")))
    if (args.includes("--judge-base")) {
      const b = judgeBase(p.name)
      if (!b) throw new Error(`projects/${p.name}/JUDGE.md has never been committed`)
      console.log(`base ${b.base}\ndir ${b.dir}`)
    } else {
      console.log(args.includes("--worktree") ? workingTree(p.name) : judgedTree(p.name))
    }
  } catch (e) {
    console.error(`tree: ${e.message}`)
    process.exitCode = 1
  }
}
