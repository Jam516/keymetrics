/**
 * Test fixtures: throwaway git repos under the OS temp dir, never the real
 * projects/. Each one holds a single project that passes the ship gate.
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { judgedTree } from "../tree.mjs"

export const NAME = "day-03-fixture"
export const SLUG = "fixture"

export const git = (root, ...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim()

export function write(root, rel, body) {
  const p = join(root, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, body)
}

export const tempDir = (tag) => mkdtempSync(join(tmpdir(), `kit-${tag}-`))
export const cleanup = (root) => rmSync(root, { recursive: true, force: true })

const project = {
  day: 3,
  slug: SLUG,
  title: "A fixture title that states its finding, 42",
  hook: "A fixture hook.",
  topic: "Testing",
  template: "chart-story",
  skin: "instrument",
  status: "draft",
  sources: [],
  methods: "Fixture.",
  claims: [],
  card: { before: "b", big: "42", after: "a", source: "s", alt: "alt" },
}

/** A repo whose one project passes the gate. Returns its root. */
export function passingRepo() {
  const root = tempDir("ship")
  git(root, "init", "-q", "-b", "main")
  git(root, "config", "user.email", "test@example.invalid")
  git(root, "config", "user.name", "Test")
  git(root, "config", "commit.gpgsign", "false")
  const p = `projects/${NAME}`
  write(root, `${p}/project.json`, JSON.stringify(project, null, 2) + "\n")
  write(root, `${p}/story.tsx`, "export default function Story() { return null }\n")
  write(root, `${p}/data/public/rows.json`, "[]\n")
  write(
    root,
    `${p}/cost.json`,
    JSON.stringify({ started: "2026-01-01T09:00:00Z", minutes: 0, tokens: 0, usd: 0, ambition: [], overrides: [], runs: [] }, null, 2) + "\n"
  )
  write(root, `${p}/AIM.md`, "# AIM\n")
  write(root, `${p}/CREW.md`, "# CREW\n")
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", "v1")
  factcheck(root, "PASS")
  judge(root, "PASS")
  return root
}

/**
 * Write FACTCHECK.md for the current HEAD tree (as pnpm check does; `tree`
 * null leaves it out; `counts` false leaves out verified/reused, as an older
 * check did) and commit it.
 */
export function factcheck(root, verdict, tree = judgedTree(NAME, root), { counts = true } = {}) {
  const fm = ["checked: 2026-12-04", "claims: 0", counts ? "verified: 0" : null, counts ? "reused: 0" : null, `verdict: ${verdict}`, tree === null ? null : `tree: ${tree}`].filter(Boolean)
  write(root, `projects/${NAME}/FACTCHECK.md`, `---\n${fm.join("\n")}\n---\n# Fact-check\n`)
  git(root, "add", "-A")
  git(root, "commit", "-q", "--allow-empty", "-m", "factcheck")
}

/** Write JUDGE.md for the current HEAD tree (as /judge does) and commit it. */
export function judge(root, verdict, tree = judgedTree(NAME, root)) {
  write(root, `projects/${NAME}/JUDGE.md`, `---\nverdict: ${verdict}\ntree: ${tree}\ndate: 2026-12-04\n---\n# JUDGE\n`)
  git(root, "add", "-A")
  git(root, "commit", "-q", "--allow-empty", "-m", "judge")
}
