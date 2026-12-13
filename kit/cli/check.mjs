#!/usr/bin/env node
/**
 * pnpm check <slug> [--full] [--samples <n>] [--model <id>] [--base <url>] [--budget <usd>] [--keep] [--dry-run]
 * pnpm check <slug> --from <ws>.result.json
 * pnpm check <slug> --seed <commit>
 *
 * The fact-check gate, in two parts.
 *
 * A. Unclaimed numbers: a deterministic scan, no model (scanNumbers). The
 *    project's pages are rendered by a server (--base; else this checkout's
 *    running `next dev`; else one started here and stopped after:
 *    withServer) and read as readers get them (pageSegments): /trends/<slug>,
 *    and for a lookup every prerendered result page. Visible text and alt /
 *    aria-label / title, plus the card text (project.json title, hook,
 *    card) and THREAD.md. Every number is matched against the claims
 *    (coveredValues / isCovered: currency and magnitude units normalised,
 *    rounded to the precision shown). The allow-list of non-claim numbers is
 *    findNumbers (years, dates, tweet indices, list indices, numbers glued to
 *    letters), PAGE_SKIP (sources list, series links, How I built this),
 *    chart data rows (CHART_ROOT minus CHART_WORDS) and data regions: any
 *    element marked [data-k-data] (DATA_ATTR; the kit's lookup result
 *    wrappers carry it, DATA_ROOT) whose numbers are generated per row from
 *    the data, minus what inside it is marked [data-k-text]. Any number left
 *    is unclaimed, and the verdict is FAIL. It is free and gives the same
 *    answer on every run.
 *
 *    Data regions are still checked, by sampling: sampleRows picks --samples
 *    rows (default SAMPLE_K = 5; every <tr> and [data-k-row] in a region),
 *    seeded by the folder's tree, and sampleClaims turns each into an
 *    auto-claim ("sample": true) that part B verifies like any claim, with
 *    the project's lookup.sampleDerivation template.
 *
 * B. Claims: a reviewer agent (Claude Code, headless) that cannot see the
 *    analysis re-derives claims from the raw sources and replies with a
 *    fenced JSON block (prompts/factcheck.md: claims [{ id, status,
 *    value_found, how }], unclaimed, notes). Only claims without an earlier
 *    PASS for the same fingerprint (claimFingerprint: id, text, value, unit,
 *    derivation, source url and period, and any appendix file the derivation
 *    names) in FACTCHECK.cache.json are sent;
 *    the rest reuse that PASS, and FACTCHECK.md says from which run. --full
 *    re-verifies every claim. When nothing needs verifying, no model runs.
 *    The reviewer's own unclaimed list is advisory ("Reviewer notes"): part
 *    A decides. --seed <commit> fills the cache from a committed
 *    FACTCHECK.md in which every claim PASSed (seedCache).
 *
 * The CLI renders FACTCHECK.md (renderFactcheck: counts, `verified`,
 * `reused`, verdict and tree computed here; verdict PASS only when every
 * claim passes and the scan found nothing) and updates the cache. Older
 * replies, or a FACTCHECK.md the reviewer wrote itself, fall back to a table
 * parser that finds columns by header name (tableRecords).
 *
 * The raw result is saved next to the workspace as <ws>.result.json with a
 * `kit_check` record (project, tree, date, model, scan, verify, reused).
 * `--from` re-parses it without calling claude, and refuses unless that tree
 * equals the folder's current tree (staleResult).
 *
 * Isolation (unchanged by the cache):
 *   - The agent runs in a fresh folder under the OS temp dir holding ONLY
 *     project.json (minus `code`, the link to the analysis), story.tsx,
 *     THREAD.md if present, PAGE.txt (the rendered pages' text, chart
 *     data included) and the project's appendix files (appendixFiles). Never analysis/, data/, lookup.ts,
 *     PLAN/AIM/CREW/JUDGE/FACTCHECK or the cache.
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
 * FACTCHECK.md and FACTCHECK.cache.json are written into the project, both
 * outside the judged tree (UNJUDGED); `tree:` is the judged tree of the
 * folder it checked (`node kit/cli/tree.mjs <slug> --worktree`; pnpm ship
 * requires it to equal the tree at HEAD). Each run, paid or not, is logged
 * in cost.json (runs[]: model, tokens, usd, verified, reused).
 *
 * The model is pinned: --model, default DEFAULT_MODEL (claude-opus-5-5).
 *
 * Exit: 0 verdict PASS, 1 verdict FAIL, 2 error (bad arguments, render or
 * agent failed, invalid result, --from refused).
 */
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { findProject, gitIn, readCost, readJson, ROOT, today, writeJson } from "./lib.mjs"
import { judgedTree, workingTree } from "./tree.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))

/** The only project files the agent ever sees (plus the project's `appendix`, below). */
export const WORKSPACE_FILES = ["project.json", "story.tsx", "THREAD.md"]

/**
 * project.json `appendix`: committed files under data/public/ that a derivation needs besides the raw
 * source (a model's settings and the national quantities its fit estimated, written by build.py from the
 * code). The reviewer gets them in appendix/<name>; they are published intermediate values, not the
 * analysis. Returns [{ path, name }] for the files that exist.
 */
export function appendixFiles(projectDir, project) {
  return (Array.isArray(project?.appendix) ? project.appendix : [])
    .filter((f) => typeof f === "string" && /^data\/public\/[^/]+$/.test(f) && existsSync(join(projectDir, f)))
    .map((f) => ({ path: join(projectDir, f), name: basename(f) }))
}

/** { name: sha256/16 } of the appendix files, for claimFingerprint. */
export function appendixHashes(projectDir, project) {
  return Object.fromEntries(
    appendixFiles(projectDir, project).map((f) => [f.name, createHash("sha256").update(readFileSync(f.path)).digest("hex").slice(0, 16)])
  )
}

/* ------------------------------------------------------------------ */
/* Workspace                                                            */
/* ------------------------------------------------------------------ */

/**
 * Copy the allowed files of `projectDir` into a new folder under `root`
 * (default: the OS temp dir). project.json loses `code` (the link to the
 * analysis). `pageText` (the rendered pages, data rows included) becomes
 * PAGE.txt. Returns the folder path.
 */
export function buildWorkspace(projectDir, { root = tmpdir(), pageText, project } = {}) {
  const ws = mkdtempSync(join(root, `kit-check-${basename(projectDir)}-`))
  for (const f of WORKSPACE_FILES) {
    const src = join(projectDir, f)
    if (!existsSync(src)) continue
    if (f === "project.json") {
      const p = project ? structuredClone(project) : readJson(src)
      delete p.code
      writeJson(join(ws, f), p)
    } else copyFileSync(src, join(ws, f))
  }
  const app = appendixFiles(projectDir, project ?? readJson(join(projectDir, "project.json")))
  if (app.length) mkdirSync(join(ws, "appendix"))
  for (const f of app) copyFileSync(f.path, join(ws, "appendix", f.name))
  if (pageText) writeFileSync(join(ws, "PAGE.txt"), pageText)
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

/**
 * Numbers stated in a string, minus the allow-list of non-claim numbers. The
 * allow-list is deliberately narrow; everything else is a number a claim must
 * cover:
 *   - years written plain (1900–2100) and short years ("Dec ’21");
 *   - dates: a day next to a month name ("27 April", "April 27"), ISO dates
 *     and times;
 *   - tweet indices ("2/4") and the series name "0xTrends" (glued, below);
 *   - a list or step index opening the text ("1. ", "2) ");
 *   - numbers glued to letters ("Q3", "H2", "3D", "S000077205").
 * Ranks are claims: ordinals ("14th", "2nd") are numbers, valued 14 and 2.
 */
export function findNumbers(text) {
  const out = []
  for (const m of text.matchAll(NUM_RE)) {
    const [raw, cur, int, dec = "", suf = ""] = m
    const at = m.index
    const before = text.slice(Math.max(0, at - 12), at)
    const after = text.slice(at + raw.length, at + raw.length + 14)
    const plainInt = !cur && !dec && !suf && !int.includes(",")
    const n = Number(int.replace(/,/g, "") + dec)
    // Years (and year ranges): 1900–2100 written plain; "’21" short years.
    if (plainInt && n >= 1900 && n <= 2100) continue
    if (plainInt && int.length === 2 && /[’'‘]$/.test(before)) continue
    // Tweet indices: "2/4".
    if (/^\s*\/\s*\d*/.test(after)) continue
    if (/\/\s*$/.test(before)) continue
    // Dates: "27 April", "April 27", "1st May", ISO dates, times.
    if (plainInt && (new RegExp(`^(?:st|nd|rd|th)?\\s*(${MONTHS})\\b`, "i").test(after) || new RegExp(`\\b(${MONTHS})\\.?\\s*$`, "i").test(before))) continue
    if (/^[-:]\d/.test(after) || /\d[-:]$/.test(before)) continue
    // List or step indices: a number opening the text, then "." or ")".
    if (plainInt && /^\s*$/.test(text.slice(0, at)) && /^[.)]\s/.test(after)) continue
    // Numbers glued to words ("3D", "H2"); ordinals ("14th") are kept: ranks are claims.
    const ordinal = plainInt && /^(st|nd|rd|th)\b/i.test(after)
    if (!ordinal && /^[a-z]/i.test(after) && !suf) continue
    const scale = SCALE[suf.toLowerCase()] ?? 1
    out.push({ raw: raw.trim() + (ordinal ? after.slice(0, 2) : ""), value: n * scale, decimals: dec ? dec.length - 1 : 0, scale })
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

/* ------------------------------------------------------------------ */
/* The rendered page                                                    */
/* ------------------------------------------------------------------ */

/*
 * The unclaimed-number scan reads the page as the reader gets it: the HTML
 * the server renders for /trends/<slug> (and, for a lookup, every prerendered
 * /trends/<slug>/<key>), not story.tsx source. A template expression such as
 * `${bnLong(firstQ.tetherBills)}` is just "$15.3 billion" there, so the scan
 * matches what readers see and gives the same answer on every run.
 *
 * pageSegments(html) cuts <body> into sentences (one per block element:
 * p, li, h1–h6, figcaption, td, …) plus one per alt, aria-label and title
 * attribute. Each sentence keeps all its text for the report, but only text
 * in "text" mode is scanned. Two kinds of container are not:
 *
 * PAGE_SKIP (skip mode, not shown): page furniture that is not the story's
 * own statement of fact.
 *
 * Chart and lookup data (data mode, shown to the reviewer in PAGE.txt for
 * spot-checks, never scanned): inside a chart (CHART_ROOT: figure.k-chart,
 * the data table frame) everything except the chart's words (CHART_WORDS:
 * figcaption, title, subtitle, note, source foot, annotations, reference
 * labels, and the chart's own alt/aria-label) is a data row drawn straight
 * from data/public (marks, value labels, ticks, the screen-reader list).
 * And a data region ([data-k-data], or DATA_ROOT: .k-lt-result,
 * .k-lookup-result; and the screen-reader announcement of a result, a .k-sr
 * aria-live region): numbers a page generates per row from its data (a
 * lookup's result pages, a leaderboard table). Everything inside is data,
 * charts included, except elements marked [data-k-text] (prose the region
 * asserts, such as a national board's caption), which are scanned. Its rows
 * are sampled and verified as claims (sampleRows, sampleClaims).
 * Annotations, titles, subtitles and alt text are scanned, so a number the
 * story asserts about a chart must be a claim.
 */

/** Containers the scan leaves out entirely, with the reason (the allow-list, part 2). */
export const PAGE_SKIP = {
  "k-story-sources": "the sources list: each source's name, period, retrieval date, licence and note, rendered from project.json sources",
  "k-story-drawer-count": "the number of sources on the methods-and-sources toggle",
  "k-story-built": "How I built this: tools and versions",
  "k-story-pn": "links to other trends (their titles state their own numbers)",
}
export const CHART_ROOT = /^(k-chart|k-table-frame)$/
export const CHART_WORDS = /^k-(chart-(title|sub|note|foot)|ch-ann|ch-bkt-note|ch-ref-label|bar-note|bracket-label|numbers-race-note|table-(title|sub|caption))/
export const DATA_ROOT = /^(k-lt-result|k-lookup-result)$/
/** The explicit data-region marker: put it on a wrapper whose numbers are generated per row from data. */
export const DATA_ATTR = "data-k-data"
/** Inside a data region, an element with this attribute is scanned as text (prose the region's author asserts). */
export const TEXT_ATTR = "data-k-text"
/** A sample row inside a data region (its value is the row's label); every <tr> in a data region is one too. */
export const ROW_ATTR = "data-k-row"
const isAnnouncement = (classes, attrs) => classes.includes("k-sr") && "aria-live" in attrs

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"])
const RAW_TAGS = new Set(["script", "style", "template", "noscript", "head"])
const BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "body", "br", "button", "caption", "dd", "details", "div", "dl", "dt",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "label",
  "legend", "li", "main", "nav", "ol", "option", "p", "section", "select", "summary", "table", "tbody", "td", "tfoot",
  "th", "thead", "tr", "ul", "svg", "text", "title", "desc",
])
const TEXT_ATTRS = ["alt", "aria-label", "title"]

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", pound: "£", euro: "€", times: "×", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", hellip: "…", dagger: "†", minus: "−" }
export const decodeEntities = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m)
  )

function attrsOf(s = "") {
  const out = {}
  for (const m of s.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "")
  return out
}

/**
 * The sentences of a rendered page: [{ kind, text, scan }], where kind is
 * "text", "alt", "aria-label" or "title", text is the whole sentence (data
 * included) and scan is the same sentence with data blanked out (what the
 * number scan reads). Sentences in skipped containers are left out.
 *
 * The array also carries `rows`: the data rows of the page's data regions
 * ([data-k-data], DATA_ROOT), for sampling (sampleRows): every <tr> outside
 * a <thead>, and every [data-k-row] element, as { label, text, head } where
 * head is the column headers of the row's table (or null). Rows inside a
 * chart are not sampled (the chart's own data table is drawn from the same
 * file).
 */
export function pageSegments(html) {
  const body = /<body[\s>][\s\S]*<\/body>/i.exec(html)?.[0] ?? html
  const segs = []
  const rows = []
  const stack = []
  let pieces = []
  const ctxNow = () => stack.at(-1)?.ctx ?? { mode: "text", chart: false }
  const tidy = (s) => s.replace(/\s+/g, " ").trim()
  const flush = () => {
    const text = tidy(pieces.map((p) => p.text).join(""))
    if (text) {
      const scan = tidy(pieces.map((p) => (p.mode === "text" ? p.text : " ".repeat(p.text.length))).join(""))
      segs.push({ kind: "text", text, scan })
    }
    pieces = []
  }
  const TOKEN = /<!--[\s\S]*?-->|<!\w[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g
  let m
  while ((m = TOKEN.exec(body))) {
    const [, close, rawTag, attrText, selfClose, text] = m
    if (text !== undefined) {
      const ctx = ctxNow()
      if (ctx.mode !== "skip") {
        const t = decodeEntities(text)
        pieces.push({ text: t, mode: ctx.mode })
        if (ctx.row && !ctx.chart) ctx.row.parts.push(t)
        if (ctx.cell) ctx.cell.parts.push(t)
      }
      continue
    }
    if (!rawTag) continue // comment, doctype or a stray "<"
    const tag = rawTag.toLowerCase()
    if (close) {
      if (BLOCK_TAGS.has(tag)) flush()
      const i = stack.map((s) => s.tag).lastIndexOf(tag)
      if (i >= 0) stack.length = i
      continue
    }
    if (RAW_TAGS.has(tag)) {
      const end = body.toLowerCase().indexOf(`</${tag}`, TOKEN.lastIndex)
      TOKEN.lastIndex = end < 0 ? body.length : end
      continue
    }
    if (BLOCK_TAGS.has(tag)) flush()
    // Inside a row every element starts a new word ("9.2%<span>9.0–9.4%</span>" reads "9.2% 9.0–9.4%").
    if (ctxNow().row && !ctxNow().chart) ctxNow().row.parts.push(" ")
    if (ctxNow().cell) ctxNow().cell.parts.push(" ")
    const attrs = attrsOf(attrText)
    const classes = (attrs.class ?? "").split(/\s+/).filter(Boolean)
    const parent = ctxNow()
    let ctx = parent
    let ownAttrs = parent.mode
    const skip = classes.find((c) => c in PAGE_SKIP)
    if (parent.mode === "skip") ctx = parent
    else if (skip) ctx = { mode: "skip", why: PAGE_SKIP[skip] }
    else if (parent.region) {
      // Inside a data region everything is data, charts included, unless marked [data-k-text].
      ctx = parent
      if (TEXT_ATTR in attrs) ownAttrs = (ctx = { ...parent, mode: "text" }).mode
      // A chart, or a screen-reader copy of one (.k-sr), is drawn from the same data: no sample rows in it.
      if (classes.some((c) => CHART_ROOT.test(c) || c === "k-sr")) ctx = { ...ctx, chart: true }
      if (!ctx.chart && !ctx.row && (tag === "tr" || ROW_ATTR in attrs)) {
        const row = { label: attrs[ROW_ATTR] || null, parts: [], cells: [], table: ctx.table ?? null, isHead: !!ctx.thead }
        rows.push(row)
        ctx = { ...ctx, row }
      } else if (ctx.row && !ctx.chart && (tag === "td" || tag === "th")) {
        const cell = { parts: [] }
        ctx.row.cells.push(cell)
        ctx = { ...ctx, cell }
      } else if (tag === "table") ctx = { ...ctx, table: {}, thead: false }
      else if (tag === "thead") ctx = { ...ctx, thead: true }
      else if (tag === "tbody" || tag === "tfoot") ctx = { ...ctx, thead: false }
    } else if (DATA_ATTR in attrs) ownAttrs = (ctx = { mode: "data", chart: false, region: true, ...(tag === "table" ? { table: {} } : {}) }).mode
    else if (classes.some((c) => CHART_ROOT.test(c))) {
      ctx = { mode: "data", chart: true }
      ownAttrs = "text" // the chart's own alt / aria-label states its finding
    } else if (parent.chart && parent.mode === "data" && (tag === "figcaption" || tag === "caption" || classes.some((c) => CHART_WORDS.test(c))))
      ownAttrs = (ctx = { mode: "text", chart: true }).mode
    else if (classes.some((c) => DATA_ROOT.test(c))) ownAttrs = (ctx = { mode: "data", chart: false, region: true }).mode
    else if (isAnnouncement(classes, attrs)) ownAttrs = (ctx = { mode: "data", chart: false }).mode
    if (ownAttrs !== "skip")
      for (const a of TEXT_ATTRS) {
        const v = tidy(attrs[a] ?? "")
        if (v) segs.push({ kind: a, text: v, scan: ownAttrs === "text" ? v : "" })
      }
    if (VOID_TAGS.has(tag) || selfClose) continue
    stack.push({ tag, ctx })
  }
  flush()
  const tidyAll = (parts) => tidy(parts.join(""))
  for (const r of rows) if (r.isHead && r.table) r.table.head = r.cells.map((c) => tidyAll(c.parts))
  segs.rows = rows
    .filter((r) => !r.isHead)
    .map((r) => {
      const cells = r.cells.map((c) => tidyAll(c.parts))
      return { label: r.label || cells[0] || null, text: cells.length ? cells.join(" | ") : tidyAll(r.parts), head: r.table?.head ?? null }
    })
    .filter((r) => /\d/.test(r.text))
  return segs
}

/** A page's text for the reviewer (PAGE.txt): every sentence, data included, attributes marked. */
export function pageText(pages) {
  return pages
    .map((p) => [`# ${p.path}`, ...p.segments.map((s) => (s.kind === "text" ? s.text : `[${s.kind}] ${s.text}`))].join("\n"))
    .join("\n\n") + "\n"
}

/* ------------------------------------------------------------------ */
/* Scan inputs and the scan                                             */
/* ------------------------------------------------------------------ */

/** Reader-facing text in project.json: title, hook and the social card. */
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
 * The authoritative unclaimed-number scan (no model involved). `files`:
 * { "project.json": obj (title, hook, card), "THREAD.md": md, pages:
 * [{ path, segments }] } (rendered pages, from pageSegments). Returns
 * [{ file, line, number, text, pages? }]: every number no claim covers, with
 * the sentence it appears in. `file` is project.json, THREAD.md or the page
 * path; `pages` counts the pages a repeated sentence appears on.
 */
export function scanNumbers(files, claims) {
  const covered = coveredValues(claims)
  const segments = []
  if (files["project.json"]) segments.push(...projectText(files["project.json"]).map((s) => ({ ...s, scan: s.text, file: "project.json" })))
  if (files["THREAD.md"]) segments.push(...threadText(files["THREAD.md"]).map((s) => ({ ...s, scan: s.text, file: "THREAD.md" })))
  for (const p of files.pages ?? [])
    segments.push(...p.segments.filter((s) => /\d/.test(s.scan)).map((s) => ({ file: p.path, line: s.kind, text: s.text, scan: s.scan })))
  const findings = []
  const seen = new Map()
  for (const s of segments) {
    for (const n of findNumbers(s.scan)) {
      if (isCovered(n, covered)) continue
      // A sentence repeated on several pages (a lookup's shared text) is one finding.
      const page = s.file.startsWith("/")
      const key = `${page ? "page" : s.file}|${n.raw}|${s.text}`
      const prev = seen.get(key)
      if (prev) {
        if (prev.file !== s.file) prev.pages = (prev.pages ?? 1) + 1
        continue
      }
      const f = { file: s.file, line: s.line, number: n.raw, text: s.text.length > 200 ? s.text.slice(0, 197) + "…" : s.text }
      seen.set(key, f)
      findings.push(f)
    }
  }
  return findings
}

/** The scan over a project folder (project.json, THREAD.md) and its rendered pages. */
export function scanProject(dir, pages = []) {
  const files = { "project.json": readJson(join(dir, "project.json")), pages }
  if (existsSync(join(dir, "THREAD.md"))) files["THREAD.md"] = readFileSync(join(dir, "THREAD.md"), "utf8")
  return scanNumbers(files, files["project.json"].claims ?? [])
}

/* ------------------------------------------------------------------ */
/* Data rows: excluded from the scan, checked by sampling               */
/* ------------------------------------------------------------------ */

/*
 * Numbers a page generates per row from its data (a lookup's result pages,
 * leaderboard tables) are data, like a chart's data rows: the scan skips
 * them (data regions, pageSegments). They are still checked, by sampling:
 * sampleRows picks K rows (default SAMPLE_K) from every rendered page's
 * data regions, ranked by sha256(seed + row) with the folder's tree as the
 * seed, so a run is reproducible and any edit draws a fresh sample.
 * sampleClaims turns each into an auto-claim ("sample": true) that the
 * reviewer re-derives from the raw source like any claim, cached by its
 * fingerprint. The derivation is the project's template
 * (project.json lookup.sampleDerivation, or sampleDerivation for a
 * non-lookup page; placeholders {page}, {row}, {figures}) or a default that
 * points the reviewer at the methods.
 */
export const SAMPLE_K = 5
const sha = (x) => createHash("sha256").update(x).digest("hex")

/** K data rows from `pages` ([{ path, segments }], segments.rows from pageSegments), deduplicated across pages. */
export function sampleRows(pages, { k = SAMPLE_K, seed = "" } = {}) {
  const byKey = new Map()
  for (const p of pages)
    for (const r of p.segments.rows ?? []) {
      const key = `${r.label ?? ""}|${r.text}`
      if (!byKey.has(key)) byKey.set(key, { ...r, page: p.path, key })
    }
  // Round-robin over kinds of row (a table's headers, or a labelled row on a landing or result page),
  // so one long kind (every street of every district) does not fill the whole sample.
  const kinds = new Map()
  for (const r of byKey.values()) {
    // Headers that name the row's own place ("Against E5") are one kind: words with a digit are masked.
    const kind = r.head ? `table:${r.head.join("|").replace(/\S*\d\S*/g, "#")}` : `row:${r.page.split("/").length > 3 ? "result" : "page"}`
    kinds.set(kind, [...(kinds.get(kind) ?? []), { r, rank: sha(`${seed}|${r.key}`) }])
  }
  const byRank = (a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)
  const queues = [...kinds.values()].map((q) => q.sort(byRank)).sort((a, b) => byRank(a[0], b[0]))
  const out = []
  while (out.length < k && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < k) out.push(q.shift().r)
  return out
}

export const DEFAULT_SAMPLE_DERIVATION =
  "A data row the page at {page} renders from the project's derived data: {row}. Re-derive each figure in it ({figures}) from the raw source, following project.json methods for this kind of row; PASS only if every figure matches at the precision shown."

/** A row as words: "Header: cell; Header: cell" when its table has headers, else its text. */
export function rowWords(r) {
  const cells = r.text.split(" | ")
  if (r.head && r.head.length === cells.length) return cells.map((c, i) => (r.head[i] ? `${r.head[i]}: ${c}` : c)).join("; ")
  return r.text
}

/** Sampled rows → auto-claims for the reviewer (and the cache). */
export function sampleClaims(project, rows) {
  const template = project.lookup?.sampleDerivation ?? project.sampleDerivation ?? DEFAULT_SAMPLE_DERIVATION
  const sourceIndex = project.lookup?.sampleSourceIndex ?? project.sampleSourceIndex ?? 0
  return rows.map((r) => {
    const words = rowWords(r)
    const figures = findNumbers(r.text).map((n) => n.raw).join(", ")
    return {
      id: `sample-${sha(`${r.page}|${r.key}`).slice(0, 10)}`,
      text: `${r.page}: ${words}`,
      value: null,
      unit: "data row",
      derivation: template.replaceAll("{page}", r.page).replaceAll("{row}", words).replaceAll("{figures}", figures),
      sourceIndex,
      sample: true,
    }
  })
}

/** The project as checked: its claims plus the sampled rows' auto-claims. */
export const withSamples = (project, samples = []) => (samples.length ? { ...project, claims: [...(project.claims ?? []), ...samples] } : project)

/* ------------------------------------------------------------------ */
/* Rendering: a server for the project's pages                          */
/* ------------------------------------------------------------------ */

const reachable = async (url, ms = 5000) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(ms), redirect: "manual" })
    return r.status > 0
  } catch {
    return false
  }
}

function freePort() {
  return new Promise((res, rej) => {
    const srv = createServer()
    srv.unref()
    srv.on("error", rej)
    srv.listen(0, () => {
      const { port } = srv.address()
      srv.close(() => res(port))
    })
  })
}

function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true })
  else {
    try {
      process.kill(-child.pid, "SIGTERM")
    } catch {
      child.kill("SIGTERM")
    }
  }
}

/**
 * Run `fn(base)` against a server for this checkout: --base if given; else
 * the checkout's own running `next dev` (it allows one per folder, and
 * records it in .next/dev/lock); else a `next dev` started here on a free
 * port and stopped afterwards.
 */
export async function withServer(base, fn, { root = ROOT, log = console.log } = {}) {
  if (base) return fn(base)
  const lock = join(root, ".next", "dev", "lock")
  if (existsSync(lock)) {
    try {
      const { appUrl } = readJson(lock)
      if (appUrl && (await reachable(appUrl))) {
        log(`render: using this checkout's running dev server ${appUrl}`)
        return await fn(appUrl)
      }
    } catch {
      // a stale or unreadable lock: start our own
    }
  }
  const port = await freePort()
  const url = `http://localhost:${port}`
  execFileSync(process.execPath, [join(root, "kit", "project", "gen-registry.mjs")], { cwd: root, stdio: "ignore" })
  const next = createRequire(join(root, "package.json")).resolve("next/dist/bin/next")
  log(`render: starting next dev on ${url}`)
  const child = spawn(process.execPath, [next, "dev", "--port", String(port)], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    detached: process.platform !== "win32",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  })
  let out = ""
  child.stdout.on("data", (d) => (out += d))
  child.stderr.on("data", (d) => (out += d))
  try {
    const t0 = Date.now()
    while (!(await reachable(url, 2000))) {
      if (child.exitCode !== null || /another next dev server is already running/i.test(out))
        throw new Error(`next dev did not start:\n${out.split("\n").slice(-12).join("\n")}`)
      if (Date.now() - t0 > 180_000) throw new Error(`next dev did not answer on ${url} within 3 minutes`)
      await new Promise((r) => setTimeout(r, 1000))
    }
    return await fn(url)
  } finally {
    killTree(child)
  }
}

async function getHtml(base, path) {
  const res = await fetch(new URL(path, base), { signal: AbortSignal.timeout(300_000) })
  if (!res.ok) throw new Error(`render: GET ${new URL(path, base)} answered ${res.status}`)
  return res.text()
}

/**
 * The project's reader-facing pages, rendered: /trends/<slug>, and for a lookup
 * every prerendered result page (its keys from /kit/lookup-keys/<slug>).
 * Returns [{ path, segments }].
 */
export async function renderPages(base, project, { log = console.log } = {}) {
  const paths = [`/trends/${project.slug}`]
  if (project.template === "lookup") {
    const r = await fetch(new URL(`/kit/lookup-keys/${project.slug}`, base), { signal: AbortSignal.timeout(300_000) })
    if (!r.ok) throw new Error(`render: GET /kit/lookup-keys/${project.slug} answered ${r.status}`)
    const { keys } = await r.json()
    paths.push(...keys.map((k) => `/trends/${project.slug}/${encodeURIComponent(k)}`))
  }
  log(`render: ${paths.length} page${paths.length === 1 ? "" : "s"} from ${base}`)
  const pages = []
  for (let i = 0; i < paths.length; i += 4) {
    const batch = paths.slice(i, i + 4)
    const htmls = await Promise.all(batch.map((p) => getHtml(base, p)))
    batch.forEach((path, j) => pages.push({ path, segments: pageSegments(htmls[j]) }))
  }
  return pages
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
    for (const k of ["verified", "reused"])
      if (data[k] !== undefined && (!Number.isInteger(data[k]) || data[k] < 0)) errors.push(`${k}: must be a whole number, got "${data[k]}"`)
    if (data.verified !== undefined && data.verified + (data.reused ?? 0) !== data.claims)
      errors.push(`verified + reused = ${data.verified + (data.reused ?? 0)}, not claims (${data.claims})`)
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

/**
 * The review from the reply (JSON, else a table), else from the REVIEW.json the
 * reviewer wrote (its reply can be a later, shorter one when a background job
 * woke it after it answered), else from a FACTCHECK.md it wrote.
 */
export function parseReview(replyText, factcheckMd, reviewJson) {
  const fromJson = reviewFromJson(replyText)
  if (fromJson) return { review: fromJson, format: "json" }
  const fromReviewFile = reviewJson ? reviewFromJson(reviewJson) : null
  if (fromReviewFile) return { review: fromReviewFile, format: "json (REVIEW.json)" }
  const fromReply = reviewFromTable(replyText)
  if (fromReply) return { review: fromReply, format: "table (reply)" }
  const fromFile = factcheckMd ? reviewFromTable(factcheckMd) : null
  if (fromFile) return { review: fromFile, format: "table (FACTCHECK.md)" }
  return null
}

const cell = (s) => String(s ?? "").replace(/\r?\n+/g, " ").replace(/\|/g, "\\|").trim()

/* ------------------------------------------------------------------ */
/* The claim cache (FACTCHECK.cache.json)                               */
/* ------------------------------------------------------------------ */

/*
 * A claim the reviewer once PASSed is not re-verified while nothing about it
 * changes. Its fingerprint covers everything the reviewer worked from: id,
 * text, value, unit, derivation, and its source's url and period. The cache
 * sits in the project folder, committed, and outside the judged tree
 * (UNJUDGED in lib.mjs), like FACTCHECK.md. It holds PASSes only; a FAIL or
 * CANNOT VERIFY drops the entry, so the claim is verified again next run.
 * --full ignores it and re-verifies every claim.
 */
export const CACHE_FILE = "FACTCHECK.cache.json"

/**
 * A claim's fingerprint: a short sha256 of what the reviewer verified. `appendix` ({ name: hash },
 * appendixHashes): an appendix file the derivation names is part of it, so a rebuilt model file
 * re-verifies the claims that rest on it.
 */
export function claimFingerprint(claim, sources = [], appendix = {}) {
  const s = sources[claim.sourceIndex] ?? {}
  const basis = {
    id: claim.id ?? null,
    text: claim.text ?? null,
    value: claim.value ?? null,
    unit: claim.unit ?? null,
    derivation: claim.derivation ?? null,
    source: { url: s.url ?? null, period: s.period ?? null },
  }
  const named = Object.keys(appendix ?? {}).filter((f) => String(claim.derivation ?? "").includes(f)).sort()
  if (named.length) basis.appendix = Object.fromEntries(named.map((f) => [f, appendix[f]]))
  return createHash("sha256").update(JSON.stringify(basis)).digest("hex").slice(0, 16)
}

const emptyCache = () => ({ version: 1, claims: {} })

export function readCache(dir) {
  const file = join(dir, CACHE_FILE)
  if (!existsSync(file)) return emptyCache()
  const c = readJson(file)
  return c?.version === 1 && c.claims && typeof c.claims === "object" ? c : emptyCache()
}

export function writeCache(dir, cache) {
  writeJson(join(dir, CACHE_FILE), cache)
}

/**
 * Which claims this run verifies and which reuse an earlier PASS:
 * { verify: [claim], reused: [{ id, ...entry }] }. With `full`, every claim
 * is verified.
 */
export function planClaims(project, cache, { full = false, appendix = {} } = {}) {
  const verify = []
  const reused = []
  for (const c of project.claims ?? []) {
    const e = cache.claims?.[c.id]
    if (!full && e?.status === "PASS" && e.fingerprint === claimFingerprint(c, project.sources, appendix)) reused.push({ id: c.id, ...e })
    else verify.push(c)
  }
  return { verify, reused }
}

/**
 * The cache after a run: reused entries kept, claims PASSed in this run
 * added with their fingerprint and run, everything else (FAILs, CANNOT
 * VERIFYs, claims no longer in project.json) dropped.
 */
export function updateCache(project, { reused = [], review, verifyIds, run, appendix = {} }) {
  const out = emptyCache()
  const done = new Map()
  for (const r of review?.claims ?? []) if (verifyIds.has(r.id) && !done.has(r.id)) done.set(r.id, r)
  for (const c of project.claims ?? []) {
    const old = reused.find((r) => r.id === c.id)
    if (old) {
      const { id: _id, ...entry } = old
      void _id
      out.claims[c.id] = entry
      continue
    }
    const r = done.get(c.id)
    if (r?.status === "PASS")
      out.claims[c.id] = { fingerprint: claimFingerprint(c, project.sources, appendix), status: "PASS", value_found: r.value_found, how: r.how, ...run }
  }
  return out
}

/** "2026-12-04, commit 6d8964d, claude-opus-5-5": where a cached PASS came from. */
export const runLabel = (e) => [e.checked, e.commit && `commit ${e.commit}`, e.model].filter(Boolean).join(", ")

/**
 * Seed the cache from a committed FACTCHECK.md (`rev`, e.g. a commit), for
 * a project checked before the cache existed. Only from a run in which every
 * claim PASSed, whose `tree` is the folder it was committed with, and only
 * for claims whose fingerprint then (project.json at `rev`) equals their
 * fingerprint now. Returns { cache, seeded: [id], skipped: [{ id, why }] }.
 */
export function seedCache(name, rev, project, root = ROOT) {
  const show = (f) => gitIn(root, ["show", `${rev}:projects/${name}/${f}`])
  let md, then
  try {
    md = show("FACTCHECK.md")
    then = JSON.parse(show("project.json"))
  } catch (e) {
    throw new Error(`--seed ${rev}: no FACTCHECK.md and project.json for projects/${name} there (${String(e.message).split("\n")[0]})`)
  }
  const { data, body } = parseFrontMatter(md)
  if (!data) throw new Error(`--seed ${rev}: FACTCHECK.md has no front matter`)
  if (data.pass !== data.claims) throw new Error(`--seed ${rev}: that run passed ${data.pass} of ${data.claims} claims; seed only from a run where every claim PASSed`)
  const tree = judgedTree(name, root, rev)
  if (data.tree !== tree) throw new Error(`--seed ${rev}: its FACTCHECK.md checked tree ${String(data.tree).slice(0, 12)}, not the folder committed with it (${tree.slice(0, 12)})`)
  const rows = new Map(tableRecords(body).map((r) => [r.id, r]))
  const commit = gitIn(root, ["rev-parse", "--short", rev])
  const cache = emptyCache()
  const seeded = []
  const skipped = []
  for (const c of project.claims ?? []) {
    const old = (then.claims ?? []).find((x) => x.id === c.id)
    const row = rows.get(c.id)
    const fp = claimFingerprint(c, project.sources)
    if (!old || !row) skipped.push({ id: c.id, why: "not in that run" })
    else if (row.status !== "PASS") skipped.push({ id: c.id, why: `status ${row.status}` })
    else if (claimFingerprint(old, then.sources) !== fp) skipped.push({ id: c.id, why: "changed since (fingerprint differs)" })
    else {
      cache.claims[c.id] = { fingerprint: fp, status: "PASS", value_found: row.value_found ?? "", how: row.how ?? "", checked: String(data.checked), commit, tree, seeded: true }
      seeded.push(c.id)
    }
  }
  return { cache, seeded, skipped }
}

/* ------------------------------------------------------------------ */
/* FACTCHECK.md rendering                                               */
/* ------------------------------------------------------------------ */

const where = (f) => {
  const more = f.pages > 1 ? `, and ${f.pages - 1} more page${f.pages > 2 ? "s" : ""}` : ""
  return f.file.startsWith("/") ? `${f.file}${more}, ${f.line}` : `${f.file}${f.line ? ` ${f.line}` : ""}`
}

/**
 * FACTCHECK.md rendered by the CLI: front matter (counts, `verified`,
 * `reused`, verdict and tree computed here), one table row per claim in
 * project.json order (from this run's review, or reused from the cache; a
 * claim with neither gets no row, so validation fails), "Numbers not in
 * claims" (the deterministic scan: it alone decides `unclaimed`), "Reused
 * claims" and "Reviewer notes" (the reviewer's own remarks, advisory).
 */
export function renderFactcheck(review, project, { date = today(), tree, scan = [], reused = [] } = {}) {
  const claims = project.claims ?? []
  const reusedById = new Map(reused.map((r) => [r.id, r]))
  const byId = new Map()
  for (const r of review.claims) if (r.id && !reusedById.has(r.id) && !byId.has(r.id)) byId.set(r.id, r)
  const rows = []
  for (const c of claims) {
    if (reusedById.has(c.id)) rows.push({ c, r: reusedById.get(c.id), from: `reused (${runLabel(reusedById.get(c.id))})` })
    else if (byId.has(c.id)) rows.push({ c, r: byId.get(c.id), from: "this run" })
  }
  const n = (s) => rows.filter(({ r }) => r.status === s).length
  const data = {
    checked: date,
    claims: claims.length,
    pass: n("PASS"),
    fail: n("FAIL"),
    cannot_verify: n("CANNOT VERIFY"),
    unclaimed: scan.length,
    verified: rows.filter((x) => x.from === "this run").length,
    reused: rows.filter((x) => x.from !== "this run").length,
  }
  data.verdict = data.pass === claims.length && data.unclaimed === 0 ? "PASS" : "FAIL"
  if (tree) data.tree = tree
  const groups = new Map()
  for (const r of reused) groups.set(runLabel(r), [...(groups.get(runLabel(r)) ?? []), r.id])
  const advisory = [
    ...review.unclaimed.map((u) => `${u.file ? `${u.file}: ` : ""}"${u.text}"${u.number ? ` (${u.number})` : ""}${u.needs ? `: ${u.needs}` : ""}`),
    ...review.notes,
  ]
  const lines = [
    `# Fact-check: ${project.title}`,
    "",
    "| id | claim | status | value found | how it was re-derived | checked |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map(({ c, r, from }) => `| ${cell(c.id)} | ${cell(c.text)} | ${cell(r.status)} | ${cell(r.value_found)} | ${cell(r.how)} | ${cell(from)} |`),
    "",
    "## Numbers not in claims",
    "",
    "Found by the deterministic scan of the rendered page, the card text and THREAD.md (kit/cli/check.mjs scanNumbers); it alone decides `unclaimed`.",
    "",
    ...(scan.length ? scan.map((f) => `- "${cell(f.text)}" (${cell(where(f))}): ${cell(f.number)} matches no claim`) : ["- None"]),
    "",
    "## Reused claims",
    "",
    ...(groups.size
      ? [...groups].map(([label, ids]) => `- ${ids.length} from ${label}, fingerprint unchanged: ${ids.join(", ")}`)
      : ["- None: every claim was verified in this run"]),
    "",
    "## Reviewer notes",
    "",
    "Advisory: numbers the reviewer flagged and its other remarks. The scan above decides what is unclaimed.",
    "",
    ...(advisory.length ? advisory.map((x) => `- ${cell(x)}`) : ["- None"]),
    "",
  ]
  return frontMatter(data) + lines.join("\n")
}

const NO_REVIEW = { claims: [], unclaimed: [], notes: [] }

/**
 * Raw result (or none, when every claim was reused) → validated
 * FACTCHECK.md. Returns { ok, md, errors, data, format, review }.
 */
export function factcheckFromResult({ replyText, factcheckMd, reviewJson, project, scan = [], tree, date, reused = [] }) {
  let review = NO_REVIEW
  let format = "cache (no reviewer run)"
  if (replyText !== undefined || factcheckMd !== undefined || reviewJson !== undefined) {
    const parsed = parseReview(replyText, factcheckMd, reviewJson)
    if (!parsed) return { ok: false, errors: ["no JSON result block and no claims table (with id and status columns) in the reviewer's output"], md: null, data: null, format: null, review: null }
    review = parsed.review
    format = parsed.format
  }
  const md = renderFactcheck(review, project, { date, tree, scan, reused })
  const v = validateFactcheck(md, project.claims ?? [])
  return { ...v, md, format, review }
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

const FM_ORDER = ["checked", "claims", "pass", "fail", "cannot_verify", "unclaimed", "verified", "reused", "verdict", "tree"]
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
 * small model, whose output can exceed the main model's. the tether trend's second check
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
 * hand-rolled zlib parsing of Circle's and the Treasury's PDFs are how the tether trend's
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

/** The reviewer's prompt, asking it to verify only `verify` (claims; default all). */
export function renderPrompt(project, date = today(), ws = ".", verify = project.claims) {
  const reusedCount = project.claims.length - verify.length
  return readFileSync(join(HERE, "prompts", "factcheck.md"), "utf8")
    .replaceAll("{{TITLE}}", project.title)
    .replaceAll("{{PDF_RUN}}", PDF_RUN)
    .replaceAll("{{WORKSPACE}}", toPosix(ws))
    .replaceAll("{{DATE}}", date)
    .replaceAll("{{CLAIMS}}", String(verify.length))
    .replaceAll("{{VERIFY}}", verify.map((c) => `\`${c.id}\``).join(", "))
    .replaceAll(
      "{{REUSED}}",
      reusedCount
        ? `The other ${reusedCount} claim${reusedCount === 1 ? "" : "s"} in project.json passed an earlier check and have not changed since: do not re-verify them.`
        : "That is every claim in project.json."
    )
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

/* ------------------------------------------------------------------ */
/* CLI                                                                  */
/* ------------------------------------------------------------------ */

const USAGE =
  "Usage: pnpm check <slug> [--full] [--samples <n>] [--model <id>] [--base <url>] [--budget <usd>] [--keep] [--dry-run] [--from <result.json>] [--seed <commit>]"

export function parseArgs(argv) {
  const o = { dryRun: false, keep: false, full: false, model: DEFAULT_MODEL, samples: SAMPLE_K }
  const rest = []
  const value = (i, flag, example) => {
    const v = argv[i]
    if (!v || v.startsWith("--")) throw new Error(`${flag} needs ${example}`)
    return v
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--dry-run") o.dryRun = true
    else if (a === "--keep") o.keep = true
    else if (a === "--full") o.full = true
    else if (a === "--model") o.model = value(++i, "--model", "a model id, e.g. --model claude-opus-5-5")
    else if (a === "--base") o.base = value(++i, "--base", "a server URL, e.g. --base http://localhost:3000")
    else if (a === "--budget") o.budget = Number(argv[++i])
    else if (a === "--samples") {
      o.samples = Number(value(++i, "--samples", "a count of data rows to sample, e.g. --samples 5"))
      if (!Number.isInteger(o.samples) || o.samples < 0) throw new Error("--samples needs a whole number, 0 or more")
    }
    else if (a === "--from") o.from = value(++i, "--from", "a saved result, e.g. --from <tmp>/kit-check-tether-XXXX.result.json")
    else if (a === "--seed") o.seed = value(++i, "--seed", "a commit whose FACTCHECK.md passed every claim, e.g. --seed 6d8964d")
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`)
    else rest.push(a)
  }
  if (rest.length !== 1) throw new Error(USAGE)
  o.target = rest[0]
  return o
}

/** The workspace a saved `<ws>.result.json` belongs to (it may hold a FACTCHECK.md an older reviewer wrote). */
export const workspaceOf = (resultFile) => resultFile.replace(/\.result\.json$/i, "")

/** The REVIEW.json the reviewer wrote in its workspace, if any. */
export const readReviewJson = (ws) => (existsSync(join(ws, "REVIEW.json")) ? readFileSync(join(ws, "REVIEW.json"), "utf8") : undefined)

/**
 * Re-parse a saved result (`<ws>.result.json`) for projects/<name> at `tree`,
 * without calling claude. Refused unless the result records the same tree
 * (staleResult). Uses the scan and reused claims the run recorded. Returns
 * factcheckFromResult's output (plus verifyIds), or { ok: false, refused }.
 */
export function reparse(saved, { project, name, tree, factcheckMd, reviewJson }) {
  const refused = staleResult(saved, name, tree)
  if (refused) return { ok: false, refused, errors: [refused] }
  const k = saved.kit_check
  const reused = k.reused ?? []
  const verifyIds = new Set(k.verify ?? (project.claims ?? []).filter((c) => !reused.some((r) => r.id === c.id)).map((c) => c.id))
  return { ...factcheckFromResult({ replyText: saved.result, factcheckMd, reviewJson, project, scan: k.scan ?? [], tree, date: k.date, reused }), verifyIds, reused }
}

function report(proj, v, run, cost) {
  const d = v.data
  console.log(
    `${d.verdict}: ${d.pass}/${d.claims} pass (${d.verified} verified, ${d.reused} reused), ${d.fail} fail, ${d.cannot_verify} cannot verify, ${d.unclaimed} unclaimed [${v.format}]`
  )
  console.log(`${run.model} · ${run.tokens.toLocaleString("en-GB")} tokens · $${run.usd.toFixed(2)} · ${run.seconds}s (project total $${(cost.usd ?? 0).toFixed(2)})`)
  console.log(`wrote projects/${proj.name}/FACTCHECK.md and ${CACHE_FILE}`)
}

/** Write FACTCHECK.md and the updated cache, log the run, report. */
function finish(proj, project, v, { run, reused, verifyIds, tree }) {
  writeFileSync(join(proj.dir, "FACTCHECK.md"), v.md)
  const appendix = appendixHashes(proj.dir, project)
  writeCache(proj.dir, updateCache(project, { reused, review: v.review, verifyIds, appendix, run: { checked: run.date, model: run.model, tree } }))
  const cost = recordRun(proj.dir, { ...run, verified: v.data.verified, reused: v.data.reused, unclaimed: v.data.unclaimed, verdict: v.data.verdict })
  report(proj, v, run, cost)
  return v.data.verdict === "PASS" ? 0 : 1
}

async function mainFrom(opts, proj, project) {
  const file = resolve(opts.from)
  if (!existsSync(file)) throw new Error(`--from: no such file ${file}`)
  const saved = readJson(file)
  const tree = workingTree(proj.name)
  const wsFile = join(workspaceOf(file), "FACTCHECK.md")
  const factcheckMd = existsSync(wsFile) ? readFileSync(wsFile, "utf8") : undefined
  const reviewJson = readReviewJson(workspaceOf(file))
  project = withSamples(project, saved?.kit_check?.samples ?? [])
  const v = reparse(saved, { project, name: proj.name, tree, factcheckMd, reviewJson })
  if (v.refused) {
    console.error(`check --from: refused: ${basename(file)}: ${v.refused}`)
    return 2
  }
  if (!v.ok) {
    console.error(`check --from: ${basename(file)} is still invalid:\n  - ${v.errors.join("\n  - ")}`)
    return 2
  }
  // Re-parsing is free: logged with 0 tokens and $0 so the verdict's origin is on record.
  const run = { command: "check --from", date: saved.kit_check.date ?? today(), model: saved.kit_check.model ?? "none", tokens: 0, usd: 0, seconds: 0, from: basename(file) }
  return finish(proj, project, v, { run, reused: v.reused, verifyIds: v.verifyIds, tree })
}

function mainSeed(opts, proj, project) {
  const { cache, seeded, skipped } = seedCache(proj.name, opts.seed, project)
  writeCache(proj.dir, cache)
  console.log(`seeded ${seeded.length} of ${project.claims.length} claims in projects/${proj.name}/${CACHE_FILE} from ${opts.seed}`)
  for (const s of skipped) console.log(`  not seeded: ${s.id} (${s.why})`)
  return 0
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const proj = findProject(opts.target)
  let project = readJson(join(proj.dir, "project.json"))
  if (!project.claims?.length) throw new Error(`${proj.name}: project.json has no claims to check.`)
  if (opts.seed) return mainSeed(opts, proj, project)
  if (opts.from) return mainFrom(opts, proj, project)
  // The tree being checked, hashed before anything runs (tree.mjs; works before a commit too).
  const tree = workingTree(proj.name)
  console.log(`check ${proj.name}: ${project.claims.length} claims, tree ${tree}`)

  // A. The deterministic scan of the rendered pages, card text and thread.
  const pages = await withServer(opts.base, (base) => renderPages(base, project))
  if (workingTree(proj.name) !== tree) throw new Error(`projects/${proj.name} changed while its pages rendered; run pnpm check again`)
  const scan = scanProject(proj.dir, pages)
  console.log(`scan: ${scan.length} unclaimed number${scan.length === 1 ? "" : "s"}`)
  for (const f of scan) console.log(`  ${f.number}  ${where(f)}  "${f.text}"`)

  // Data rows: K sampled (seeded by the tree) and checked as auto-claims.
  const samples = sampleClaims(project, sampleRows(pages, { k: opts.samples, seed: tree }))
  console.log(`samples: ${samples.length} data row${samples.length === 1 ? "" : "s"}${samples.length ? "\n  " + samples.map((c) => `${c.id}  ${c.text}`).join("\n  ") : ""}`)
  project = withSamples(project, samples)

  // B. Claims: reuse unchanged PASSes, verify the rest.
  const { verify, reused } = planClaims(project, readCache(proj.dir), { ...opts, appendix: appendixHashes(proj.dir, project) })
  const verifyIds = new Set(verify.map((c) => c.id))
  console.log(`claims: ${verify.length} to verify, ${reused.length} reused${opts.full ? " (--full)" : ""}`)
  const date = today()
  if (!verify.length) {
    const v = factcheckFromResult({ project, scan, tree, date, reused })
    if (!v.ok) throw new Error(`FACTCHECK.md from the cache is invalid:\n  - ${v.errors.join("\n  - ")}`)
    if (opts.dryRun) return 0
    const run = { command: "check", date, model: "none", tokens: 0, usd: 0, seconds: 0 }
    return finish(proj, project, v, { run, reused, verifyIds, tree })
  }

  const ws = buildWorkspace(proj.dir, { pageText: pageText(pages), project })
  console.log(`workspace ${ws}`)
  const prompt = renderPrompt(project, date, ws, verify)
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
  // checked, the scan and the reused claims), what --from re-parses.
  const resultFile = join(ws, "..", `${basename(ws)}.result.json`)
  writeFileSync(resultFile, JSON.stringify({ ...json, kit_check: { project: proj.name, tree, date, model: opts.model, scan, verify: [...verifyIds], reused, samples } }, null, 2))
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
  const v = factcheckFromResult({ replyText: json.result, factcheckMd, reviewJson: readReviewJson(ws), project, scan, tree, date, reused })
  if (!v.ok) {
    recordRun(proj.dir, { ...run, verdict: "INVALID" })
    console.error(
      `check: the reviewer's result is invalid${v.format ? ` (parsed from ${v.format})` : ""}:\n  - ${v.errors.join("\n  - ")}\n` +
        `workspace kept: ${ws}\nfix the parser, then re-parse without a new run: pnpm check ${opts.target} --from "${resultFile}"`
    )
    return 2
  }
  if (workingTree(proj.name) !== tree)
    console.warn(`check: projects/${proj.name} changed during the check; FACTCHECK.md records the tree it checked (${tree.slice(0, 12)}), so pnpm ship will want a new check.`)
  const code = finish(proj, project, v, { run, reused, verifyIds, tree })
  if (opts.keep) console.log(`workspace kept: ${ws}`)
  else rmSync(ws, { recursive: true, force: true })
  return code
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
