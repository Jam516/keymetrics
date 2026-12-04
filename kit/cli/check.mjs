#!/usr/bin/env node
/**
 * pnpm check <day|slug> [--model <id>] [--base <url>] [--budget <usd>] [--keep] [--dry-run]
 * pnpm check <day|slug> --from <ws>.result.json
 *
 * The fact-check gate. A reviewer agent (Claude Code, headless) that cannot
 * see the analysis re-derives every number in project.json `claims` from the
 * raw sources and replies with a fenced JSON block (prompts/factcheck.md:
 * claims [{ id, status, value_found, how }], unclaimed [{ text, file }],
 * notes). This script renders FACTCHECK.md from it (renderFactcheck: counts,
 * verdict and tree computed here). Older replies, or a FACTCHECK.md the
 * reviewer wrote itself, fall back to a table parser that finds columns by
 * header name (tableRecords), so an extra "#" column can't void a run.
 *
 * The raw result is saved next to the workspace as <ws>.result.json with a
 * `kit_check` record (project, tree, date, model, scan). `--from` re-parses
 * it without calling claude, and refuses unless that tree equals the
 * folder's current tree (staleResult).
 *
 * Isolation:
 *   - The agent runs in a fresh folder under the OS temp dir holding ONLY
 *     project.json (minus `code`, the link to the analysis), story.tsx,
 *     THREAD.md if present, PAGE.txt (rendered page text, with --base) and
 *     SCAN.md (this script's own number scan). Never analysis/, data/,
 *     lookup.ts, PLAN/AIM/CREW/JUDGE/FACTCHECK.
 *   - `claude -p` with cwd = that folder, `--tools` limited to Read, Write,
 *     Glob, Grep, WebFetch, WebSearch and Bash; `--permission-mode dontAsk`
 *     so anything not allowed is refused, never prompted; `--allowedTools`
 *     allowing Bash only for python/uv/curl-style commands, the pinned PDF
 *     route (PDF_RUN on a script in the workspace) and `cd` to exactly the
 *     workspace (workspaceAllow); `--settings`
 *     denying Read/Glob/Grep/Edit/Write on the repo and any Bash command that
 *     names it; `--setting-sources ""` so no user or project settings (allow
 *     rules, hooks, plugins) are loaded; `--no-session-persistence`.
 *     CLAUDECODE is removed from the child env so it runs nested in an agent
 *     shell. No bypassPermissions.
 *
 * Also runs a deterministic scan (scanProject below) of reader-facing text
 * for numbers that match no claim, hands it to the agent as SCAN.md, and
 * after the run adds any scan finding the agent did not rule on to
 * "Numbers not in claims". Then it validates the front matter, writes
 * FACTCHECK.md into the project with `tree:` (the judged tree of the folder
 * it checked, `node kit/cli/tree.mjs <day> --worktree`; pnpm ship requires it
 * to equal the tree at HEAD), and logs the run in cost.json (runs[]: model,
 * tokens, usd and the per-model split the result reports).
 *
 * The model is pinned: --model, default DEFAULT_MODEL (claude-opus-5-5).
 *
 * Exit: 0 verdict PASS, 1 verdict FAIL, 2 error (bad arguments, agent failed,
 * invalid result, --from refused).
 */
import { execFileSync, spawn } from "node:child_process"
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { findProject, readCost, readJson, ROOT, today, writeJson } from "./lib.mjs"
import { workingTree } from "./tree.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))

/** The only project files the agent ever sees. */
export const WORKSPACE_FILES = ["project.json", "story.tsx", "THREAD.md"]

/* ------------------------------------------------------------------ */
/* Workspace                                                            */
/* ------------------------------------------------------------------ */

/**
 * Copy the allowed files of `projectDir` into a new folder under `root`
 * (default: the OS temp dir). project.json loses `code` (the link to the
 * analysis). Returns the folder path.
 */
export function buildWorkspace(projectDir, { root = tmpdir(), pageText, scan } = {}) {
  const ws = mkdtempSync(join(root, `kit-check-${basename(projectDir)}-`))
  for (const f of WORKSPACE_FILES) {
    const src = join(projectDir, f)
    if (!existsSync(src)) continue
    if (f === "project.json") {
      const p = readJson(src)
      delete p.code
      writeJson(join(ws, f), p)
    } else copyFileSync(src, join(ws, f))
  }
  if (pageText) writeFileSync(join(ws, "PAGE.txt"), pageText)
  if (scan) writeFileSync(join(ws, "SCAN.md"), scanMarkdown(scan))
  return ws
}

/* ------------------------------------------------------------------ */
/* Deterministic number scan                                            */
/* ------------------------------------------------------------------ */

const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
// Currency ($, £, €, US$) is dropped; a magnitude suffix (bn, billion, m, mn,
// million, k, thousand, tn, trillion) scales the value, so "$122.8bn" and
// "$122.8 billion" are both 122.8e9. %, ×, x, pts and points keep the value.
const NUM_RE =
  /(?<![\w.,/-])((?:US)?[£$€]|)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%|×|trillion\b|billion\b|million\b|thousand\b|points?\b|pts?\b|tn\b|bn\b|mn\b|m\b|k\b|x(?![a-z])))?/gi
const SCALE = { tn: 1e12, trillion: 1e12, bn: 1e9, billion: 1e9, m: 1e6, mn: 1e6, million: 1e6, k: 1e3, thousand: 1e3 }

/** The magnitude a claim's `unit` states ("US$ billion", "$bn", "£m"): 1 when none. */
export function unitScale(unit = "") {
  const u = String(unit).toLowerCase()
  const has = (w) => new RegExp(`(^|[^a-z])(${w})([^a-z]|$)`).test(u)
  if (has("tn|trillions?")) return 1e12
  if (has("bn|billions?")) return 1e9
  if (has("m|mn|millions?")) return 1e6
  if (has("k|thousands?")) return 1e3
  return 1
}

/** Numbers stated in a string, with the exclusions (years, dates, Day N/20, list indices). */
export function findNumbers(text) {
  const out = []
  for (const m of text.matchAll(NUM_RE)) {
    const [raw, cur, int, dec = "", suf = ""] = m
    const at = m.index
    const before = text.slice(Math.max(0, at - 12), at)
    const after = text.slice(at + raw.length, at + raw.length + 14)
    const plainInt = !cur && !dec && !suf && !int.includes(",")
    const n = Number(int.replace(/,/g, "") + dec)
    // Years (and year ranges): 1900–2100 written plain.
    if (plainInt && n >= 1900 && n <= 2100) continue
    // Day N/20, "N/20", tweet indices "3/".
    if (/^\s*\/\s*\d*/.test(after) || /day\s*$/i.test(before)) continue
    if (/\/\s*$/.test(before)) continue
    // The series name.
    if (n === 20 && (/^\s*(days|data stories|stories)/i.test(after) || /\bof the\s*$/i.test(before))) continue
    // Dates: "27 April", "April 27", ISO dates, times.
    if (plainInt && (new RegExp(`^\\s*(${MONTHS})\\b`, "i").test(after) || new RegExp(`\\b(${MONTHS})\\.?\\s*$`, "i").test(before))) continue
    if (/^[-:]\d/.test(after) || /\d[-:]$/.test(before)) continue
    // List or step indices: a number opening the text, then "." or ")".
    if (plainInt && /^\s*$/.test(text.slice(0, at)) && /^[.)]\s/.test(after)) continue
    // Ordinals ("1st", "33rd") and numbers glued to words ("3D", "H2").
    if (/^(st|nd|rd|th)\b/i.test(after) || /^[a-z]/i.test(after) && !suf) continue
    const scale = SCALE[suf.toLowerCase()] ?? 1
    out.push({ raw: raw.trim(), value: n * scale, decimals: dec ? dec.length - 1 : 0, scale })
  }
  return out
}

/**
 * Every number a claim covers: its value (as written, and scaled by its
 * unit's magnitude, so 122.84 "US$ billion" also covers "$122.8bn") and the
 * numbers in its published text (scaled by their suffix, and as written, so
 * "$122.8 billion" covers both "$122.8bn" and a bare "122.8" on a $bn axis).
 */
export function coveredValues(claims) {
  const vals = []
  for (const c of claims) {
    vals.push(c.value)
    const scale = unitScale(c.unit)
    if (scale !== 1 && typeof c.value === "number") vals.push(c.value * scale)
    for (const n of findNumbers(c.text ?? "")) {
      vals.push(n.value)
      if (n.scale !== 1) vals.push(n.value / n.scale)
    }
  }
  return vals
}

/** True when `num` (as stated, with its precision) matches one of `covered`. */
export function isCovered(num, covered) {
  const unit = num.scale * 10 ** -num.decimals
  return covered.some((c) => Math.abs(c - num.value) < 1e-9 || Math.abs(c - num.value) <= unit / 2 + 1e-9)
}

const JSX_SKIP_ATTRS = new Set(["className", "id", "key", "href", "src", "param", "path", "chartId", "style", "format", "numberFormat"])

/**
 * Reader-facing text in story.tsx: JSX text, and string or template literals
 * inside JSX (attributes like title/subtitle/alt, expressions), with each
 * ${…} or {…} replaced by "{…}". Uses the TypeScript parser (already a dev
 * dependency). Returns [{ line, text }].
 */
export function storyText(src) {
  const require = createRequire(join(ROOT, "package.json"))
  const ts = require("typescript")
  const sf = ts.createSourceFile("story.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const out = []
  const push = (node, text) => {
    const t = text.replace(/\s+/g, " ").trim()
    if (/\d/.test(t)) out.push({ line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: t })
  }
  const isJsx = (n) => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)
  const visit = (node, inJsx) => {
    if (ts.isJsxAttribute(node) && JSX_SKIP_ATTRS.has(node.name.getText(sf))) return
    if (inJsx) {
      if (ts.isJsxText(node)) return push(node, node.getText(sf).replace(/&\w+;/g, "'"))
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return push(node, node.text)
      if (ts.isTemplateExpression(node)) {
        const text = node.head.text + node.templateSpans.map((s) => "{…}" + s.literal.text).join("")
        return push(node, text)
      }
      // Skip code inside JSX expressions that isn't text (calls, maths):
      // only literals and nested JSX are read.
    }
    ts.forEachChild(node, (c) => visit(c, inJsx || isJsx(node)))
  }
  visit(sf, false)
  // Join adjacent JSX text pieces on the same line is unnecessary: numbers are scanned per piece.
  return out
}

/** Reader-facing text in project.json: title, hook and the card. */
export function projectText(p) {
  const out = []
  const add = (field, text) => text && out.push({ line: field, text })
  add("title", p.title)
  add("hook", p.hook)
  const c = p.card ?? {}
  add("card", [c.before, `${c.big ?? ""}${c.suffix ?? ""}`, c.after].filter(Boolean).join(" "))
  add("card.alt", c.alt)
  for (const [i, b] of (c.bars ?? []).entries()) add(`card.bars[${i}]`, b.display)
  return out
}

/** THREAD.md text, minus HTML comments, its header and URLs. */
export function threadText(md) {
  const body = md.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ""))
  return body
    .split(/\r?\n/) // THREAD.md is CRLF in a Windows checkout (core.autocrlf)
    .map((l, i) => ({ line: i + 1, text: l.replace(/https?:\/\/\S+/g, "").replace(/^#+\s.*$/, "").trim() }))
    .filter((l) => /\d/.test(l.text))
}

/**
 * Scan a project's reader-facing text for numbers no claim covers.
 * `files`: { "project.json": obj, "story.tsx": src, "THREAD.md": md, "PAGE.txt": text }.
 * Returns [{ file, line, number, text }].
 */
export function scanNumbers(files, claims) {
  const covered = coveredValues(claims)
  const segments = []
  if (files["project.json"]) segments.push(...projectText(files["project.json"]).map((s) => ({ ...s, file: "project.json" })))
  if (files["story.tsx"]) segments.push(...storyText(files["story.tsx"]).map((s) => ({ ...s, file: "story.tsx" })))
  if (files["THREAD.md"]) segments.push(...threadText(files["THREAD.md"]).map((s) => ({ ...s, file: "THREAD.md" })))
  if (files["PAGE.txt"])
    segments.push(...files["PAGE.txt"].split(/\r?\n/).map((t, i) => ({ line: i + 1, text: t.trim(), file: "PAGE.txt" })).filter((s) => /\d/.test(s.text)))
  const findings = []
  const seen = new Set()
  for (const s of segments) {
    for (const n of findNumbers(s.text)) {
      if (isCovered(n, covered)) continue
      const key = `${s.file}|${n.raw}|${s.text}`
      if (seen.has(key)) continue
      seen.add(key)
      findings.push({ file: s.file, line: s.line, number: n.raw, text: s.text.length > 160 ? s.text.slice(0, 157) + "…" : s.text })
    }
  }
  return findings
}

export function scanProject(dir, pageText) {
  const files = { "project.json": readJson(join(dir, "project.json")) }
  for (const f of ["story.tsx", "THREAD.md"]) if (existsSync(join(dir, f))) files[f] = readFileSync(join(dir, f), "utf8")
  if (pageText) files["PAGE.txt"] = pageText
  return scanNumbers(files, files["project.json"].claims ?? [])
}

export const scanId = (_f, i) => `S${i + 1}`

function scanMarkdown(findings) {
  const lines = ["# Numbers the script found that match no claim value", ""]
  if (!findings.length) lines.push("- None")
  findings.forEach((f, i) => lines.push(`- ${scanId(f, i)}: ${f.number} in ${f.file} (${f.line}): "${f.text}"`))
  return lines.join("\n") + "\n"
}

/* ------------------------------------------------------------------ */
/* FACTCHECK.md                                                         */
/* ------------------------------------------------------------------ */

/** Split YAML-ish front matter (key: value lines) from the body. */
export function parseFrontMatter(md) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(md)
  if (!m) return { data: null, body: md }
  const data = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([a-z_]+):\s*(.*?)\s*$/i.exec(line)
    if (!kv) continue
    const v = kv[2].replace(/^["']|["']$/g, "")
    data[kv[1]] = /^-?\d+$/.test(v) ? Number(v) : v
  }
  return { data, body: m[2] }
}

const COUNT_KEYS = ["claims", "pass", "fail", "cannot_verify", "unclaimed"]

/**
 * Check FACTCHECK.md against the interfaces doc and the project's claims.
 * Returns { ok, errors, data }.
 */
export function validateFactcheck(md, claims) {
  const errors = []
  const { data, body } = parseFrontMatter(md)
  if (!data) return { ok: false, errors: ["no front matter (--- … ---) at the top"], data: null }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.checked ?? ""))) errors.push(`checked: must be YYYY-MM-DD, got "${data.checked ?? ""}"`)
  for (const k of COUNT_KEYS)
    if (!Number.isInteger(data[k]) || data[k] < 0) errors.push(`${k}: must be a whole number, got "${data[k] ?? ""}"`)
  if (!["PASS", "FAIL"].includes(data.verdict)) errors.push(`verdict: must be PASS or FAIL, got "${data.verdict ?? ""}"`)
  if (data.tree !== undefined && !/^[0-9a-f]{40}$/.test(String(data.tree))) errors.push(`tree: must be a 40-character git tree hash, got "${data.tree}"`)
  if (!errors.length) {
    if (data.claims !== claims.length) errors.push(`claims: ${data.claims}, but project.json has ${claims.length}`)
    if (data.pass + data.fail + data.cannot_verify !== data.claims)
      errors.push(`pass + fail + cannot_verify = ${data.pass + data.fail + data.cannot_verify}, not claims (${data.claims})`)
    const shouldPass = data.pass === data.claims && data.unclaimed === 0
    if ((data.verdict === "PASS") !== shouldPass)
      errors.push(`verdict: ${data.verdict}, but it is PASS only when every claim passes and unclaimed is 0`)
  }
  // One table row per claim, with a known status.
  const rows = tableRecords(body)
  for (const c of claims) {
    const row = rows.find((r) => r.id === c.id)
    if (!row) errors.push(`table: no row for claim "${c.id}"`)
    else if (!/^(PASS|FAIL|CANNOT VERIFY)$/.test(row.status ?? "")) errors.push(`table: claim "${c.id}" has status "${row.status ?? ""}"`)
  }
  if (!errors.length) {
    const count = (s) => rows.filter((r) => claims.some((c) => c.id === r.id) && r.status === s).length
    if (count("PASS") !== data.pass || count("FAIL") !== data.fail || count("CANNOT VERIFY") !== data.cannot_verify)
      errors.push("front-matter counts don't match the table's statuses")
  }
  if (!/^## Numbers not in claims/m.test(body)) errors.push('missing the "## Numbers not in claims" section')
  return { ok: !errors.length, errors, data }
}

const splitRow = (l) =>
  l
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|").replace(/^\*\*|\*\*$/g, "").replace(/^`|`$/g, ""))

/** A header cell's canonical name: id, claim, status, value_found or how (anything else is ignored). */
function headerKey(cell) {
  const h = cell.toLowerCase().replace(/[^a-z ]/g, "").trim()
  if (/^(claim )?id$/.test(h)) return "id"
  if (/^status|^result$|^verdict$/.test(h)) return "status"
  if (/^value/.test(h)) return "value_found"
  if (/^how|derivation|method|rederived/.test(h)) return "how"
  if (/^claim/.test(h)) return "claim"
  return null
}

/**
 * The claims table(s) in a FACTCHECK.md body, as records keyed by header
 * name ({ id, claim, status, value_found, how }): columns are found by their
 * header, so a leading "#" column, reordered or extra columns don't matter.
 * Tables without an id and a status column are skipped.
 */
export function tableRecords(body) {
  const lines = body.split(/\r?\n/)
  const out = []
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*\|/.test(lines[i]) || !/^\s*\|?\s*:?-{3}/.test(lines[i + 1] ?? "")) continue
    const keys = splitRow(lines[i]).map(headerKey)
    if (!keys.includes("id") || !keys.includes("status")) continue
    for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
      const cells = splitRow(lines[i])
      const rec = {}
      keys.forEach((k, j) => k && !(k in rec) && (rec[k] = cells[j] ?? ""))
      rec.status = normalizeStatus(rec.status)
      out.push(rec)
    }
  }
  return out
}

/** "pass", "Cannot_verify", "**FAIL**" → "PASS" | "FAIL" | "CANNOT VERIFY"; anything else as given. */
export function normalizeStatus(s = "") {
  const t = String(s).replace(/[*_`]/g, " ").replace(/\s+/g, " ").trim().toUpperCase()
  return ["PASS", "FAIL", "CANNOT VERIFY"].includes(t) ? t : String(s).trim()
}

/* ------------------------------------------------------------------ */
/* The reviewer's result                                                */
/* ------------------------------------------------------------------ */

/**
 * The review in the reviewer's reply: the fenced JSON block of
 * prompts/factcheck.md, { claims: [{ id, status, value_found, how }],
 * unclaimed: [{ text, file }], notes }. The last block that parses with a
 * claims array wins. Returns the normalised review, or null.
 */
export function reviewFromJson(text = "") {
  const blocks = [...String(text).matchAll(/```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n?```/gi)].map((m) => m[1])
  blocks.push(String(text).trim())
  for (const b of blocks.reverse()) {
    let o
    try {
      o = JSON.parse(b)
    } catch {
      continue
    }
    if (!o || !Array.isArray(o.claims)) continue
    const str = (v) => (v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v))
    const notes = Array.isArray(o.notes) ? o.notes.map(str) : str(o.notes).split(/\r?\n/)
    return {
      claims: o.claims.map((c) => ({ id: str(c?.id).trim(), status: normalizeStatus(str(c?.status)), value_found: str(c?.value_found ?? c?.value), how: str(c?.how) })),
      unclaimed: (Array.isArray(o.unclaimed) ? o.unclaimed : []).map((u) =>
        typeof u === "string" ? { text: u, file: "" } : { text: str(u?.text), file: str(u?.file), number: str(u?.number), needs: str(u?.needs) }
      ),
      notes: notes.map((n) => n.replace(/^\s*-\s+/, "").trim()).filter((n) => n && !/^none\.?$/i.test(n)),
    }
  }
  return null
}

/**
 * The review in an older reviewer's Markdown (a FACTCHECK.md it wrote, or a
 * table in its reply): the claims table by header name, "Numbers not in
 * claims" and "Scan notes" bullets. Returns the review, or null without a
 * claims table.
 */
export function reviewFromTable(md = "") {
  const { body } = parseFrontMatter(String(md))
  const rows = tableRecords(body)
  if (!rows.length) return null
  return {
    claims: rows.map((r) => ({ id: r.id ?? "", status: r.status ?? "", value_found: r.value_found ?? "", how: r.how ?? "" })),
    unclaimed: sectionBullets(body, "Numbers not in claims").map((text) => ({ text, file: "" })),
    notes: sectionBullets(body, "Scan notes"),
  }
}

/** The review from the reply (JSON, else a table), else from a FACTCHECK.md the reviewer wrote. */
export function parseReview(replyText, factcheckMd) {
  const fromJson = reviewFromJson(replyText)
  if (fromJson) return { review: fromJson, format: "json" }
  const fromReply = reviewFromTable(replyText)
  if (fromReply) return { review: fromReply, format: "table (reply)" }
  const fromFile = factcheckMd ? reviewFromTable(factcheckMd) : null
  if (fromFile) return { review: fromFile, format: "table (FACTCHECK.md)" }
  return null
}

const cell = (s) => String(s ?? "").replace(/\r?\n+/g, " ").replace(/\|/g, "\\|").trim()

/**
 * FACTCHECK.md rendered by the CLI from a review: front matter (counts and
 * verdict computed here, tree), one table row per claim in project.json
 * order (a claim the review has no entry for gets no row, so validation
 * fails), "Numbers not in claims" and "Scan notes".
 */
export function renderFactcheck(review, project, { date = today(), tree } = {}) {
  const claims = project.claims ?? []
  const byId = new Map()
  for (const r of review.claims) if (r.id && !byId.has(r.id)) byId.set(r.id, r)
  const rows = claims.filter((c) => byId.has(c.id)).map((c) => ({ c, r: byId.get(c.id) }))
  const n = (s) => rows.filter(({ r }) => r.status === s).length
  const data = {
    checked: date,
    claims: claims.length,
    pass: n("PASS"),
    fail: n("FAIL"),
    cannot_verify: n("CANNOT VERIFY"),
    unclaimed: review.unclaimed.length,
  }
  data.verdict = data.pass === claims.length && data.unclaimed === 0 ? "PASS" : "FAIL"
  if (tree) data.tree = tree
  const lines = [
    `# Fact-check: ${project.title}`,
    "",
    "| id | claim | status | value found | how it was re-derived |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(({ c, r }) => `| ${cell(c.id)} | ${cell(c.text)} | ${cell(r.status)} | ${cell(r.value_found)} | ${cell(r.how)} |`),
    "",
    "## Numbers not in claims",
    ...(review.unclaimed.length
      ? review.unclaimed.map((u) => {
          const text = /^"/.test(u.text) || !u.file ? u.text : `"${u.text}"`
          const tail = [u.number, u.needs].filter(Boolean).join(": ")
          return `- ${cell(text)}${u.file ? ` (${cell(u.file)})` : ""}${tail ? `: ${cell(tail)}` : ""}`
        })
      : ["- None"]),
    "",
    "## Scan notes",
    ...(review.notes.length ? review.notes.map((x) => `- ${cell(x)}`) : ["- None"]),
    "",
  ]
  return frontMatter(data) + lines.join("\n")
}

/**
 * Raw result → validated FACTCHECK.md: parse the review, render, merge the
 * scan findings it did not rule on, set the tree, validate. Returns
 * { ok, md, errors, data, format, added }.
 */
export function factcheckFromResult({ replyText, factcheckMd, project, scan = [], tree, date }) {
  const parsed = parseReview(replyText, factcheckMd)
  if (!parsed) return { ok: false, errors: ["no JSON result block and no claims table (with id and status columns) in the reviewer's output"], md: null, data: null, format: null, added: [] }
  const merged = mergeScan(renderFactcheck(parsed.review, project, { date, tree }), scan)
  const md = tree ? withTree(merged.md, tree) : merged.md
  const v = validateFactcheck(md, project.claims ?? [])
  return { ...v, md, format: parsed.format, added: merged.added }
}

/**
 * Whether a saved result (`<ws>.result.json`, with the kit_check record
 * main() adds) can be re-parsed for `project` at `tree`. Returns an error
 * message, or null when it can.
 */
export function staleResult(saved, name, tree) {
  const k = saved?.kit_check
  if (!k?.tree) return "it records no tree (saved before pnpm check recorded one), so it can't be matched to the current folder; run pnpm check again"
  if (k.project && k.project !== name) return `it is a check of ${k.project}, not ${name}`
  if (k.tree !== tree) return `it checked tree ${k.tree.slice(0, 12)}, but projects/${name} is now ${tree.slice(0, 12)}; run pnpm check again`
  return null
}

/** Bullets under a "## <heading>" section (until the next "## "). "None" bullets are dropped. */
export function sectionBullets(body, heading) {
  const m = new RegExp(`^## ${heading}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m").exec(body)
  if (!m) return []
  return m[1]
    .split(/\r?\n/)
    .filter((l) => /^\s*-\s+/.test(l))
    .map((l) => l.replace(/^\s*-\s+/, "").trim())
    .filter((l) => !/^none\.?$/i.test(l))
}

/**
 * Add scan findings the agent did not rule on (neither listed under "Numbers
 * not in claims" nor explained in "Scan notes") to "Numbers not in claims",
 * and recount `unclaimed` and the verdict. Returns { md, added }.
 */
export function mergeScan(md, findings) {
  const { data, body } = parseFrontMatter(md)
  if (!data) return { md, added: [] }
  const listed = sectionBullets(body, "Numbers not in claims")
  const notes = sectionBullets(body, "Scan notes")
  const mentioned = (f, i) => {
    const id = new RegExp(`\\b${scanId(f, i)}\\b`)
    return [...listed, ...notes].some((l) => id.test(l) || l.includes(f.number))
  }
  const added = findings.filter((f, i) => !mentioned(f, i))
  if (!added.length) return { md, added }
  const lines = added.map((f) => `- "${f.text}" (${f.file}): ${f.number} matches no claim (found by the CLI scan; the agent did not rule on it)`)
  let newBody
  if (/^## Numbers not in claims\s*$/m.test(body)) {
    newBody = body.replace(/^(## Numbers not in claims\s*\r?\n)([\s\S]*?)(?=^## |(?![\s\S]))/m, (_, h, sec) => {
      const kept = sec.replace(/^\s*-\s+none\.?\s*$/gim, "").replace(/\n{2,}$/, "\n").trimEnd()
      return h + (kept ? kept + "\n" : "") + lines.join("\n") + "\n\n"
    })
  } else newBody = body.trimEnd() + "\n\n## Numbers not in claims\n" + lines.join("\n") + "\n"
  const unclaimed = (data.unclaimed ?? 0) + added.length
  const next = { ...data, unclaimed, verdict: "FAIL" }
  return { md: frontMatter(next) + newBody, added }
}

const FM_ORDER = ["checked", "claims", "pass", "fail", "cannot_verify", "unclaimed", "verdict", "tree"]
function frontMatter(data) {
  const keys = [...FM_ORDER.filter((k) => k in data), ...Object.keys(data).filter((k) => !FM_ORDER.includes(k))]
  return `---\n${keys.map((k) => `${k}: ${data[k]}`).join("\n")}\n---\n`
}

/**
 * Set `tree:` in FACTCHECK.md's front matter: the judged tree (tree.mjs) of
 * the folder the agent checked. The ship gate requires it to equal the
 * current tree, so an edit after a PASS needs a new check.
 */
export function withTree(md, tree) {
  const { data, body } = parseFrontMatter(md)
  if (!data) return md
  return frontMatter({ ...data, tree }) + body
}

/* ------------------------------------------------------------------ */
/* cost.json                                                            */
/* ------------------------------------------------------------------ */

const round4 = (x) => Math.round((x ?? 0) * 10000) / 10000

/**
 * Model, tokens and dollars from `claude -p --output-format json` output, as
 * the result reports them: `modelUsage` (per model: tokens and costUSD) and
 * `total_cost_usd`.
 *
 * `model` is the model asked for (`requested`, from --model) when the result
 * reports usage for it; otherwise the model that cost the most. Never "the
 * one with the most output": WebFetch and WebSearch summarise pages with a
 * small model, whose output can exceed the main model's. Day 5's second check
 * was logged as claude-haiku-5-5 that way, though Opus did the work and cost
 * $24.29 of its $24.58 (Haiku: 84.7k output tokens and $0.29; Opus: 45.4k
 * and 2.37M cache-write tokens). `models` keeps the per-model split.
 */
export function usageFromResult(r, requested) {
  const sum = (u) => (u?.inputTokens ?? u?.input_tokens ?? 0) + (u?.outputTokens ?? u?.output_tokens ?? 0) +
    (u?.cacheReadInputTokens ?? u?.cache_read_input_tokens ?? 0) + (u?.cacheCreationInputTokens ?? u?.cache_creation_input_tokens ?? 0)
  const entries = Object.entries(r.modelUsage ?? {})
  const models = Object.fromEntries(entries.map(([id, u]) => [id, { tokens: sum(u), usd: round4(u.costUSD) }]))
  const tokens = entries.length ? entries.reduce((n, [, u]) => n + sum(u), 0) : sum(r.usage)
  const byCost = entries.sort((a, b) => (b[1].costUSD ?? 0) - (a[1].costUSD ?? 0)).map(([id]) => id)
  const model = requested && requested in models ? requested : byCost[0] ?? requested ?? "unknown"
  return { model, tokens, usd: round4(r.total_cost_usd), models }
}

/** One line per tool call refused by the permission rules (`permission_denials` in `claude -p` JSON). */
export function denialLines(r) {
  return (r.permission_denials ?? []).map((d) => {
    const input = d.tool_input ?? {}
    const what = input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.url ?? JSON.stringify(input)
    return `${d.tool_name}: ${String(what).slice(0, 200)}`
  })
}

/** Append a run to cost.json and add its tokens and usd to the totals. */
export function recordRun(dir, run) {
  const cost = readCost(dir)
  cost.minutes ??= 0 // kit/project/load.ts requires it once cost.json exists
  cost.runs ??= []
  cost.runs.push(run)
  cost.tokens = (cost.tokens ?? 0) + run.tokens
  cost.usd = Math.round(((cost.usd ?? 0) + run.usd) * 10000) / 10000
  writeJson(join(dir, "cost.json"), cost)
  return cost
}

/* ------------------------------------------------------------------ */
/* The agent                                                            */
/* ------------------------------------------------------------------ */

const toPosix = (p) => p.replace(/\\/g, "/")
/** Path forms Claude Code permission rules might see for a folder: C:/x and /c/x on Windows. */
function pathForms(dir) {
  const p = toPosix(dir)
  const forms = new Set([p])
  const drive = /^([A-Za-z]):\/(.*)$/.exec(p)
  if (drive) forms.add(`/${drive[1].toLowerCase()}/${drive[2]}`)
  return [...forms]
}

/**
 * Folders the agent must not read: the repo (ROOT) and, when ROOT is a git
 * worktree, the main checkout and the folder holding it (Kofi's hub, which
 * has the brief and notes). The workspace is in the OS temp dir, outside all
 * of them.
 */
export function blockedDirs(root = ROOT) {
  const dirs = new Set([resolve(root)])
  try {
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
    const main = dirname(resolve(common))
    dirs.add(main)
    dirs.add(dirname(main))
  } catch {
    // not a git checkout (tests): the root alone
  }
  return [...dirs]
}

/** The --settings JSON: deny reading the blocked folders or naming the repo in a shell command. */
export function agentSettings(dirs = blockedDirs()) {
  const deny = []
  for (const dir of dirs)
    for (const f of pathForms(dir)) {
      const abs = f.startsWith("/") ? `/${f}` : `//${f}` // "//" starts an absolute path in permission rules
      for (const tool of ["Read", "Edit", "Write", "Glob", "Grep"]) deny.push(`${tool}(${abs}/**)`)
    }
  // Any shell command that names the repo, its folders or its GitHub owner.
  const names = new Set(dirs.map((d) => basename(d)).concat("keymetrics", "Jam516"))
  for (const n of names) deny.push(`Bash(*${n}*)`)
  deny.push("Bash(git:*)", "Bash(gh:*)")
  // The PDF route (PDF_RUN) may only run a script in the workspace: no "..".
  deny.push(`Bash(${PDF_RUN} *..*)`)
  return { permissions: { deny, defaultMode: "dontAsk" } }
}

export const AGENT_TOOLS = ["Read", "Write", "Glob", "Grep", "WebFetch", "WebSearch", "Bash"]
export const AGENT_ALLOW = [
  "Read", "Write", "Glob", "Grep", "WebFetch", "WebSearch",
  ...["python", "python3", "py", "uv", "uvx", "curl", "wget", "unzip", "ls", "head", "wc", "file", "mkdir"].map((c) => `Bash(${c}:*)`),
]

/**
 * The one sanctioned way to read a PDF the reviewer downloaded itself: pypdf,
 * pinned, with cryptography so AES-encrypted reports that open with an empty
 * password (Tether's BDO opinions) decrypt. Without cryptography pypdf stops
 * with "cryptography>=3.1 is required for AES algorithm"; that and
 * hand-rolled zlib parsing of Circle's and the Treasury's PDFs are how Day 5's
 * fourth check ended with 7 CANNOT VERIFY. prompts/factcheck.md names the form.
 */
export const PDF_DEPS = { pypdf: "7.2.0", cryptography: "51.0.1" }
export const PDF_RUN = `uv run --no-project --with pypdf==${PDF_DEPS.pypdf} --with cryptography==${PDF_DEPS.cryptography} python -I`

/**
 * Allow rules tied to the workspace `ws`: PDF_RUN on a script inside it, and
 * `cd` to exactly the workspace (never elsewhere: these are exact-match rules,
 * so `cd ..` or `cd <ws>/..` matches none of them and is refused).
 */
export function workspaceAllow(ws) {
  const allow = []
  for (const f of pathForms(ws)) {
    allow.push(`Bash(${PDF_RUN} ${f}/*)`)
    allow.push(`Bash(cd ${f})`, `Bash(cd "${f}")`)
  }
  return allow
}

/**
 * The reviewer's model, pinned so a run never inherits whatever the user's
 * default is. Override with --model <id>.
 */
export const DEFAULT_MODEL = "claude-opus-5-5"

export function agentArgs({ model = DEFAULT_MODEL, budget, ws } = {}) {
  const args = [
    "-p",
    "--output-format", "json",
    "--permission-mode", "dontAsk",
    "--tools", AGENT_TOOLS.join(","),
    "--allowedTools", ...AGENT_ALLOW, ...(ws ? workspaceAllow(ws) : []),
    "--settings", JSON.stringify(agentSettings()),
    "--setting-sources", "",
    "--no-session-persistence",
  ]
  args.push("--model", model || DEFAULT_MODEL)
  if (budget) args.push("--max-budget-usd", String(budget))
  return args
}

export function renderPrompt(project, date = today(), ws = ".") {
  return readFileSync(join(HERE, "prompts", "factcheck.md"), "utf8")
    .replaceAll("{{TITLE}}", project.title)
    .replaceAll("{{PDF_RUN}}", PDF_RUN)
    .replaceAll("{{WORKSPACE}}", toPosix(ws))
    .replaceAll("{{DATE}}", date)
    .replaceAll("{{CLAIMS}}", String(project.claims.length))
}

function runAgent(ws, prompt, opts) {
  const env = { ...process.env }
  delete env.CLAUDECODE
  delete env.CLAUDE_CODE_ENTRYPOINT
  return new Promise((resolvePromise, reject) => {
    const child = spawn("claude", agentArgs({ ...opts, ws }), { cwd: ws, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true })
    let out = ""
    let err = ""
    child.stdout.on("data", (d) => (out += d))
    child.stderr.on("data", (d) => {
      err += d
      process.stderr.write(d)
    })
    child.on("error", reject)
    child.on("close", (code) => {
      let json
      try {
        json = JSON.parse(out.trim().split("\n").filter(Boolean).at(-1))
      } catch {
        return reject(new Error(`claude exited ${code} without JSON output.\n${err || out}`.trim()))
      }
      resolvePromise({ code, json })
    })
    child.stdin.end(prompt)
  })
}

/** Rendered page text from a running server (for PAGE.txt), or undefined. */
async function fetchPageText(base, slug) {
  const res = await fetch(new URL(`/20/${slug}`, base))
  if (!res.ok) throw new Error(`GET ${base}/20/${slug}: ${res.status}`)
  const html = await res.text()
  const main = /<main[\s\S]*<\/main>/i.exec(html)?.[0] ?? html
  return main
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|figcaption|div|tr|section|header|footer)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&").replace(/&pound;/g, "£").replace(/&times;/g, "×").replace(/&#x27;|&rsquo;|&#39;/g, "'")
    .replace(/&[a-z]+;/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
}

/* ------------------------------------------------------------------ */
/* CLI                                                                  */
/* ------------------------------------------------------------------ */

export function parseArgs(argv) {
  const o = { dryRun: false, keep: false, model: DEFAULT_MODEL }
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--dry-run") o.dryRun = true
    else if (a === "--keep") o.keep = true
    else if (a === "--model") {
      o.model = argv[++i]
      if (!o.model || o.model.startsWith("--")) throw new Error("--model needs a model id, e.g. --model claude-opus-5-5")
    }
    else if (a === "--base") o.base = argv[++i]
    else if (a === "--budget") o.budget = Number(argv[++i])
    else if (a === "--from") {
      o.from = argv[++i]
      if (!o.from || o.from.startsWith("--")) throw new Error("--from needs a saved result, e.g. --from <tmp>/kit-check-day-05-tether-XXXX.result.json")
    }
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`)
    else rest.push(a)
  }
  if (rest.length !== 1) throw new Error("Usage: pnpm check <day|slug> [--model <id>] [--base <url>] [--budget <usd>] [--keep] [--dry-run] [--from <result.json>]")
  o.target = rest[0]
  return o
}

/** The workspace a saved `<ws>.result.json` belongs to (it may hold a FACTCHECK.md an older reviewer wrote). */
export const workspaceOf = (resultFile) => resultFile.replace(/\.result\.json$/i, "")

/**
 * Re-parse a saved result (`<ws>.result.json`) for projects/<name> at `tree`,
 * without calling claude. Refused unless the result records the same tree
 * (staleResult). Returns factcheckFromResult's output, or { ok: false, refused }.
 */
export function reparse(saved, { project, name, tree, factcheckMd }) {
  const refused = staleResult(saved, name, tree)
  if (refused) return { ok: false, refused, errors: [refused] }
  const k = saved.kit_check
  return factcheckFromResult({ replyText: saved.result, factcheckMd, project, scan: k.scan ?? [], tree, date: k.date })
}

function report(proj, v, run, cost) {
  const d = v.data
  console.log(
    `${d.verdict}: ${d.pass}/${d.claims} pass, ${d.fail} fail, ${d.cannot_verify} cannot verify, ${d.unclaimed} unclaimed` +
      (v.added.length ? ` (${v.added.length} added from the scan)` : "") +
      ` [parsed from ${v.format}]`
  )
  if (run.usd || run.tokens)
    console.log(`${run.model} · ${run.tokens.toLocaleString("en-GB")} tokens · $${run.usd.toFixed(2)} · ${run.seconds}s (project total $${cost.usd.toFixed(2)})`)
  console.log(`wrote projects/${proj.name}/FACTCHECK.md`)
}

async function mainFrom(opts, proj, project) {
  const file = resolve(opts.from)
  if (!existsSync(file)) throw new Error(`--from: no such file ${file}`)
  const saved = readJson(file)
  const tree = workingTree(proj.name)
  const wsFile = join(workspaceOf(file), "FACTCHECK.md")
  const factcheckMd = existsSync(wsFile) ? readFileSync(wsFile, "utf8") : undefined
  const v = reparse(saved, { project, name: proj.name, tree, factcheckMd })
  if (v.refused) {
    console.error(`check --from: refused: ${basename(file)}: ${v.refused}`)
    return 2
  }
  if (!v.ok) {
    console.error(`check --from: ${basename(file)} is still invalid:\n  - ${v.errors.join("\n  - ")}`)
    return 2
  }
  writeFileSync(join(proj.dir, "FACTCHECK.md"), v.md)
  // Re-parsing is free: logged with 0 tokens and $0 so the verdict's origin is on record.
  const run = { command: "check --from", date: today(), model: saved.kit_check.model ?? "none", tokens: 0, usd: 0, seconds: 0, from: basename(file), verdict: v.data.verdict }
  const cost = recordRun(proj.dir, run)
  report(proj, v, run, cost)
  return v.data.verdict === "PASS" ? 0 : 1
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const proj = findProject(opts.target)
  const project = readJson(join(proj.dir, "project.json"))
  if (!project.claims?.length) throw new Error(`${proj.name}: project.json has no claims to check.`)
  if (opts.from) return mainFrom(opts, proj, project)
  const pageText = opts.base ? await fetchPageText(opts.base, project.slug) : undefined
  // The tree being checked, hashed before the agent starts (tree.mjs; works before a commit too).
  const tree = workingTree(proj.name)
  const scan = scanProject(proj.dir, pageText)
  const ws = buildWorkspace(proj.dir, { pageText, scan })
  console.log(`check ${proj.name}: ${project.claims.length} claims, ${scan.length} scan finding${scan.length === 1 ? "" : "s"}`)
  for (const [i, f] of scan.entries()) console.log(`  ${scanId(f, i)} ${f.file}:${f.line} ${f.number}  "${f.text}"`)
  console.log(`workspace ${ws}`)
  console.log(`tree ${tree}`)
  const date = today()
  const prompt = renderPrompt(project, date, ws)
  if (opts.dryRun) {
    writeFileSync(join(ws, "..", `${basename(ws)}.prompt.md`), prompt)
    console.log(`dry run: would run in that folder:\n  claude ${agentArgs({ ...opts, ws }).map((a) => (/[\s"{}*()]/.test(a) || a === "" ? JSON.stringify(a) : a)).join(" ")}`)
    console.log(`prompt: ${join(ws, "..", `${basename(ws)}.prompt.md`)}`)
    return 0
  }
  const t0 = Date.now()
  let result
  try {
    result = await runAgent(ws, prompt, opts)
  } catch (e) {
    console.error(`check: the agent failed: ${e.message}`)
    return 2
  }
  const seconds = Math.round((Date.now() - t0) / 1000)
  const { json } = result
  // The raw result, kept next to the workspace: the isolation record (every
  // tool call the permission rules refused) and, with kit_check (the tree it
  // checked and the scan), what `pnpm check <day> --from <file>` re-parses.
  const resultFile = join(ws, "..", `${basename(ws)}.result.json`)
  writeFileSync(resultFile, JSON.stringify({ ...json, kit_check: { project: proj.name, tree, date, model: opts.model, scan } }, null, 2))
  console.log(`result ${resultFile}`)
  const denials = denialLines(json)
  console.log(`permission denials: ${denials.length}${denials.length ? "\n  " + denials.join("\n  ") : ""}`)
  const usage = usageFromResult(json, opts.model)
  if (usage.model !== opts.model)
    console.warn(`check: asked for ${opts.model}, but the result reports ${Object.keys(usage.models).join(", ") || "no model usage"}`)
  const run = { command: "check", date, model: usage.model, tokens: usage.tokens, usd: usage.usd, models: usage.models, seconds }
  const wsFile = join(ws, "FACTCHECK.md")
  const factcheckMd = existsSync(wsFile) ? readFileSync(wsFile, "utf8") : undefined
  if (json.is_error) {
    if (run.tokens || run.usd) recordRun(proj.dir, { ...run, verdict: "ERROR" }) // spend is logged even when the run fails
    console.error(`check: the agent failed (${json.subtype ?? "error"}): ${String(json.result ?? "").slice(0, 500)}`)
    if (/authenticate|log ?in|oauth|api key/i.test(String(json.result ?? "")))
      console.error("check: the Claude CLI isn't signed in. Run `claude`, then /login (or set ANTHROPIC_API_KEY), and retry.")
    console.error(`workspace kept: ${ws}`)
    return 2
  }
  const v = factcheckFromResult({ replyText: json.result, factcheckMd, project, scan, tree, date })
  if (!v.ok) {
    recordRun(proj.dir, { ...run, verdict: "INVALID" })
    console.error(
      `check: the reviewer's result is invalid${v.format ? ` (parsed from ${v.format})` : ""}:\n  - ${v.errors.join("\n  - ")}\n` +
        `workspace kept: ${ws}\nfix the parser, then re-parse without a new run: pnpm check ${opts.target} --from "${resultFile}"`
    )
    return 2
  }
  writeFileSync(join(proj.dir, "FACTCHECK.md"), v.md)
  if (workingTree(proj.name) !== tree)
    console.warn(`check: projects/${proj.name} changed during the check; FACTCHECK.md records the tree it checked (${tree.slice(0, 12)}), so pnpm ship will want a new check.`)
  const cost = recordRun(proj.dir, { ...run, verdict: v.data.verdict })
  report(proj, v, run, cost)
  if (opts.keep) console.log(`workspace kept: ${ws}`)
  else rmSync(ws, { recursive: true, force: true })
  return v.data.verdict === "PASS" ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(`check: ${e.message}`)
      process.exit(2)
    }
  )
}

