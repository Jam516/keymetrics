import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, describe, test } from "node:test"

import {
  agentArgs,
  agentSettings,
  DEFAULT_MODEL,
  buildWorkspace,
  denialLines,
  factcheckFromResult,
  findNumbers,
  isCovered,
  mergeScan,
  parseArgs,
  parseFrontMatter,
  PDF_RUN,
  recordRun,
  renderPrompt,
  reparse,
  reviewFromTable,
  scanNumbers,
  storyText,
  unitScale,
  usageFromResult,
  validateFactcheck,
  withTree,
  workspaceOf,
  WORKSPACE_FILES,
} from "../check.mjs"

const tmp = mkdtempSync(join(tmpdir(), "kit-check-test-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const claims = [
  { id: "top", text: "K&C is highest at £2,578 a month.", value: 2578, derivation: "max", sourceIndex: 0 },
  { id: "ratio", text: "It costs 2.1× the cheapest.", value: 2.1, derivation: "2578/1250", sourceIndex: 0 },
  { id: "gap", text: "The gap is £1,328 a month, £15,936 over a year.", value: 15936, derivation: "x12", sourceIndex: 0 },
]

function factcheck({ pass = 3, fail = 0, cannot = 0, unclaimed = 0, verdict = "PASS", rows, extra = "" } = {}) {
  const r = rows ?? ["| top | … | PASS | 2578 | max |", "| ratio | … | PASS | 2.06 | ÷ |", "| gap | … | PASS | 15936 | ×12 |"]
  return `---
checked: 2026-12-04
claims: 3
pass: ${pass}
fail: ${fail}
cannot_verify: ${cannot}
unclaimed: ${unclaimed}
verdict: ${verdict}
---
# Fact-check: Test

| id | claim | status | value found | how it was re-derived |
| --- | --- | --- | --- | --- |
${r.join("\n")}

## Numbers not in claims
- None
${extra}`
}

describe("workspace", () => {
  test("holds only project.json, story.tsx and THREAD.md; never analysis/ or data/", () => {
    const proj = join(tmp, "day-07-test")
    for (const d of ["analysis", "data/raw", "data/public", ".crew"]) mkdirSync(join(proj, d), { recursive: true })
    writeFileSync(join(proj, "project.json"), JSON.stringify({ title: "T", claims, code: "https://github.com/x/y/tree/main/analysis" }))
    writeFileSync(join(proj, "story.tsx"), "export default () => null")
    writeFileSync(join(proj, "THREAD.md"), "## 1/1\nhi")
    for (const f of ["lookup.ts", "PLAN.md", "AIM.md", "CREW.md", "JUDGE.md", "FACTCHECK.md", "cost.json", "fetch.py", "build.py"])
      writeFileSync(join(proj, f), "secret")
    writeFileSync(join(proj, "analysis", "notebook.py"), "secret")
    writeFileSync(join(proj, "data", "public", "rows.json"), "[]")
    const ws = buildWorkspace(proj, { root: tmp, scan: [] })
    const files = readdirSync(ws, { recursive: true }).map(String).sort()
    assert.deepEqual(files, ["SCAN.md", "THREAD.md", "project.json", "story.tsx"])
    for (const f of files) assert.ok(!/analysis|data|lookup|PLAN|AIM|CREW|JUDGE|FACTCHECK/.test(f))
    // The link to the analysis is dropped from the copy.
    assert.ok(!readdirSync(ws).includes("analysis"))
    const copied = JSON.parse(readFileSync(join(ws, "project.json"), "utf8"))
    assert.equal(copied.code, undefined)
    assert.deepEqual(WORKSPACE_FILES, ["project.json", "story.tsx", "THREAD.md"])
  })

  test("is outside the repo, in the given temp root", () => {
    const proj = join(tmp, "day-08-other")
    mkdirSync(proj, { recursive: true })
    writeFileSync(join(proj, "project.json"), JSON.stringify({ title: "T", claims }))
    const ws = buildWorkspace(proj, { root: tmp })
    assert.ok(ws.startsWith(tmp))
    assert.ok(!existsSync(join(ws, "story.tsx")))
  })
})

describe("agent flags", () => {
  test("restrict tools, deny the repo, no bypass", () => {
    const args = agentArgs({ model: "opus" })
    assert.ok(args.includes("-p"))
    assert.equal(args[args.indexOf("--output-format") + 1], "json")
    assert.equal(args[args.indexOf("--permission-mode") + 1], "dontAsk")
    assert.ok(!args.some((a) => /bypass/i.test(a)))
    assert.equal(args[args.indexOf("--tools") + 1], "Read,Write,Glob,Grep,WebFetch,WebSearch,Bash")
    assert.ok(args.includes("Bash(python:*)") && args.includes("Bash(curl:*)"))
    assert.ok(!args.includes("Bash") && !args.includes("Edit"))
    const s = agentSettings(["C:\\work\\keymetrics"])
    assert.ok(s.permissions.deny.includes("Read(//C:/work/keymetrics/**)"))
    assert.ok(s.permissions.deny.includes("Read(//c/work/keymetrics/**)"))
    assert.ok(s.permissions.deny.includes("Bash(*keymetrics*)"))
    const posix = agentSettings(["/home/k/keymetrics"])
    assert.ok(posix.permissions.deny.includes("Grep(//home/k/keymetrics/**)"))
  })

  test("PDF route: pinned pypdf + cryptography, scoped to the workspace; repo still denied", () => {
    assert.equal(PDF_RUN, "uv run --no-project --with pypdf==7.2.0 --with cryptography==51.0.1 python -I")
    const ws = "C:\\Users\\k\\AppData\\Local\\Temp\\kit-check-day-05-x-AbC123"
    const args = agentArgs({ ws })
    const allow = args.slice(args.indexOf("--allowedTools") + 1, args.indexOf("--settings"))
    for (const f of ["C:/Users/k/AppData/Local/Temp/kit-check-day-05-x-AbC123", "/c/Users/k/AppData/Local/Temp/kit-check-day-05-x-AbC123"]) {
      assert.ok(allow.includes(`Bash(${PDF_RUN} ${f}/*)`), f)
      // cd only to the workspace itself: exact rules, no wildcard.
      assert.ok(allow.includes(`Bash(cd ${f})`) && allow.includes(`Bash(cd "${f}")`))
    }
    assert.ok(!allow.some((a) => /^Bash\(cd[^)]*\*/.test(a) || a === "Bash(cd:*)"))
    // Without a workspace there are no workspace rules.
    assert.ok(!agentArgs().some((a) => a.startsWith("Bash(cd")))
    // The settings still deny the repo, and ".." in the PDF route.
    const s = JSON.parse(args[args.indexOf("--settings") + 1])
    const deny = agentSettings(["C:\\work\\keymetrics"]).permissions.deny
    for (const d of ["Read(//C:/work/keymetrics/**)", "Read(//c/work/keymetrics/**)", "Bash(*keymetrics*)", "Bash(git:*)", `Bash(${PDF_RUN} *..*)`])
      assert.ok(deny.includes(d), d)
    assert.ok(s.permissions.deny.includes("Bash(*keymetrics*)") && s.permissions.deny.includes(`Bash(${PDF_RUN} *..*)`))
    // The prompt names the exact form and the workspace.
    const prompt = renderPrompt({ title: "T", claims: [] }, "2026-12-04", ws)
    assert.ok(prompt.includes(`${PDF_RUN} C:/Users/k/AppData/Local/Temp/kit-check-day-05-x-AbC123/<script>.py`))
    assert.ok(!prompt.includes("{{"))
  })

  test("pins the model: claude-opus-5-5 unless --model overrides it", () => {
    assert.equal(DEFAULT_MODEL, "claude-opus-5-5")
    const model = (args) => args[args.indexOf("--model") + 1]
    assert.equal(model(agentArgs()), "claude-opus-5-5")
    assert.equal(model(agentArgs({ model: undefined })), "claude-opus-5-5")
    assert.equal(parseArgs(["5"]).model, "claude-opus-5-5")
    const o = parseArgs(["5", "--model", "claude-sonnet-5"])
    assert.equal(o.model, "claude-sonnet-5")
    assert.equal(model(agentArgs(o)), "claude-sonnet-5")
    assert.throws(() => parseArgs(["5", "--model"]), /--model needs a model id/)
    assert.throws(() => parseArgs(["5", "--model", "--keep"]), /--model needs a model id/)
  })
})

describe("number scan", () => {
  test("finds money, ratios, percentages and plain numbers", () => {
    const raw = findNumbers("It costs £2,578 a month, 2.1× more, up 12.5% across 33 boroughs.").map((n) => n.raw)
    assert.deepEqual(raw, ["£2,578", "2.1×", "12.5%", "33"])
  })

  test("skips years, dates, Day N/20, the series name and list indices", () => {
    const text = "1. Day 7/20 of 20 Days, 20 Data Stories: from April 2025 to 27 March 2026, 2026-03-27, v3.0, 3rd"
    assert.deepEqual(findNumbers(text), [])
    assert.deepEqual(findNumbers("Apr 2025–Mar 2026").map((n) => n.raw), [])
  })

  test("matches claims at the stated precision", () => {
    assert.ok(isCovered(findNumbers("2.1×")[0], [2.062]))
    assert.ok(!isCovered(findNumbers("2.2×")[0], [2.062]))
    assert.ok(isCovered(findNumbers("£1.3m")[0], [1_328_000]))
    assert.ok(isCovered(findNumbers("£1,250")[0], [1250]))
  })

  test("normalises magnitude suffixes and currency on both sides", () => {
    assert.deepEqual(
      ["$122.8bn", "$122.8 billion", "US$122.8bn", "£3m", "3 million", "3mn", "4k", "4 thousand", "1.2tn", "1.2 trillion", "5 pts", "5 points"].map(
        (t) => findNumbers(t)[0].value
      ),
      [122.8e9, 122.8e9, 122.8e9, 3e6, 3e6, 3e6, 4e3, 4e3, 1.2e12, 1.2e12, 5, 5]
    )
    assert.deepEqual(["US$ billion", "$bn", "£m", "million", "thousand", "tn", "%", "times", "rank", "GBP/month"].map(unitScale), [1e9, 1e9, 1e6, 1e6, 1e3, 1e12, 1, 1, 1, 1])
    const claims = [
      { id: "a", value: 122.84, unit: "US$ billion", text: "Tether held $122.8 billion." },
      { id: "b", value: 85, unit: "%", text: "That equals 85% of it." },
      { id: "c", value: 2.5, unit: "points", text: "Up 2.5 points." },
    ]
    const scan = (text) => scanNumbers({ "THREAD.md": text }, claims).map((f) => f.number)
    // Same number, any spelling: covered.
    assert.deepEqual(scan("$122.8bn, $122.8 billion, US$122.8bn, 122.8, 85%, 85, 2.5pts, 2.5 points"), [])
    // A number no claim states is still flagged, whatever its suffix.
    assert.deepEqual(scan("$105.9bn, 122.8m, $124bn, 86%, 4 pts"), ["$105.9bn", "122.8m", "$124bn", "86%", "4 pts"])
    // The claim's value alone, scaled by its unit, covers it too.
    assert.deepEqual(scanNumbers({ "THREAD.md": "$191.5bn" }, [{ id: "r", value: 191.45, unit: "US$ billion", text: "Reserves." }]), [])
  })

  test("reads JSX text and literals, not code", () => {
    const src = `
      const n = rows.filter((r) => r.value >= 2000).length // 2000 in code
      export default function S() {
        return <>
          <p className="k-x-12">Rents rose 9% and {n} boroughs top {gbp(2000)}.</p>
          <Chart title={\`The top costs \${ratio}× the 4 cheapest\`} id="chart-3" />
        </>
      }`
    const texts = storyText(src).map((t) => t.text)
    assert.ok(texts.some((t) => t.includes("Rents rose 9%")))
    assert.ok(texts.some((t) => t.includes("{…}× the 4 cheapest")))
    assert.ok(!texts.some((t) => t.includes("2000")))
    assert.ok(!texts.some((t) => t.includes("chart-3") || t.includes("k-x-12")))
  })

  test("flags reader-facing numbers no claim covers, across files", () => {
    const project = { title: "A one-bed costs 2.1× more", hook: "From £1,250 to £2,578 in 33 boroughs.", card: { before: "Costs", big: "2.1", suffix: "×", after: "more", alt: "x" } }
    const story = "export default () => <p>The gap is £1,328 a month; 9 boroughs rose.</p>"
    const thread = "<!-- header 999 -->\n## 1/2 (40 chars)\nRents in 5 boroughs.\n\nDay 7/20 https://keymetrics.world/20/x-1"
    const f = scanNumbers({ "project.json": project, "story.tsx": story, "THREAD.md": thread }, claims)
    assert.deepEqual(f.map((x) => `${x.file}:${x.number}`).sort(), ["THREAD.md:5", "project.json:£1,250", "project.json:33", "story.tsx:9"].sort())
  })

  test("ignores THREAD.md headings with CRLF line endings (Windows checkout)", () => {
    const thread = "<!-- header 999 -->\r\n## 1/2 (40 chars)\r\nRents in 5 boroughs.\r\n"
    const f = scanNumbers({ "THREAD.md": thread }, claims)
    assert.deepEqual(f.map((x) => `${x.file}:${x.number}`), ["THREAD.md:5"])
  })
})

describe("FACTCHECK.md", () => {
  test("parses front matter", () => {
    const { data, body } = parseFrontMatter(factcheck())
    assert.equal(data.verdict, "PASS")
    assert.equal(data.claims, 3)
    assert.equal(data.checked, "2026-12-04")
    assert.match(body, /^# Fact-check/)
  })

  test("accepts a consistent PASS", () => {
    const v = validateFactcheck(factcheck(), claims)
    assert.deepEqual(v.errors, [])
    assert.ok(v.ok)
  })

  test("rejects a PASS verdict with unclaimed numbers, bad counts or missing rows", () => {
    assert.ok(!validateFactcheck(factcheck({ unclaimed: 1 }), claims).ok)
    assert.ok(!validateFactcheck(factcheck({ pass: 2 }), claims).ok)
    const missing = validateFactcheck(factcheck({ rows: ["| top | … | PASS | 1 | x |", "| ratio | … | PASS | 1 | x |"] }), claims)
    assert.ok(missing.errors.some((e) => /no row for claim "gap"/.test(e)))
    assert.ok(!validateFactcheck("no front matter", claims).ok)
    assert.ok(!validateFactcheck(factcheck().replace("verdict: PASS", "verdict: MAYBE"), claims).ok)
  })

  test("accepts a FAIL with matching table statuses", () => {
    const md = factcheck({ pass: 1, fail: 1, cannot: 1, verdict: "FAIL", rows: ["| top | … | PASS | 1 | x |", "| ratio | … | FAIL | 1.9 | x |", "| gap | … | CANNOT VERIFY | — | no file |"] })
    assert.ok(validateFactcheck(md, claims).ok)
    assert.ok(!validateFactcheck(md.replace("| FAIL | 1.9", "| PASS | 1.9"), claims).ok)
  })

  test("merges scan findings the agent didn't rule on, and fails the verdict", () => {
    const findings = [
      { file: "story.tsx", line: 3, number: "9", text: "9 boroughs rose" },
      { file: "project.json", line: "hook", number: "33", text: "in 33 boroughs" },
    ]
    const md = factcheck({ extra: "\n## Scan notes\n- S2: 33 is the number of rows in the source table\n" })
    const { md: out, added } = mergeScan(md, findings)
    assert.equal(added.length, 1)
    assert.equal(added[0].number, "9")
    const v = validateFactcheck(out, claims)
    assert.ok(v.ok, v.errors.join("; "))
    assert.equal(v.data.unclaimed, 1)
    assert.equal(v.data.verdict, "FAIL")
    assert.ok(!/- None/.test(out.split("## Numbers not in claims")[1].split("## Scan notes")[0]))
    // Nothing to add: unchanged.
    assert.equal(mergeScan(md, []).md, md)
  })
})

describe("isolation record", () => {
  test("lists each refused tool call", () => {
    const r = { permission_denials: [
      { tool_name: "Read", tool_use_id: "a", tool_input: { file_path: "C:/repo/analysis/x.py" } },
      { tool_name: "Bash", tool_use_id: "b", tool_input: { command: "git log" } },
    ] }
    assert.deepEqual(denialLines(r), ["Read: C:/repo/analysis/x.py", "Bash: git log"])
    assert.deepEqual(denialLines({}), [])
  })
})

describe("cost.json", () => {
  test("appends the run and adds tokens and usd", () => {
    const dir = join(tmp, "cost")
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "cost.json"), JSON.stringify({ minutes: 35, tokens: 100, usd: 0.5 }))
    const r = usageFromResult({
      total_cost_usd: 1.23456,
      modelUsage: {
        "claude-opus-4-8": { inputTokens: 10, outputTokens: 500, cacheReadInputTokens: 1000, cacheCreationInputTokens: 90 },
        "claude-haiku-4-5": { inputTokens: 5, outputTokens: 5 },
      },
    })
    assert.deepEqual(r.model, "claude-opus-4-8")
    assert.equal(r.tokens, 1610)
    assert.equal(r.usd, 1.2346)
    const cost = recordRun(dir, { command: "check", date: "2026-12-04", ...r, seconds: 90 })
    assert.equal(cost.tokens, 1710)
    assert.equal(cost.usd, 1.7346)
    assert.equal(cost.minutes, 35)
    assert.equal(cost.runs.length, 1)
    assert.deepEqual(cost.ambition, [])
  })

  // Day 5's second run, as the result JSON reported it: WebFetch's Haiku wrote
  // more output than Opus, but Opus did the work and cost almost all of it.
  const day5 = {
    total_cost_usd: 24.57602879999999,
    modelUsage: {
      "claude-opus-5-5": { inputTokens: 441738, outputTokens: 45420, cacheReadInputTokens: 13350823, cacheCreationInputTokens: 2368518, costUSD: 24.2906516 },
      "claude-haiku-5-5": { inputTokens: 1830382, outputTokens: 84678, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.2853772 },
    },
  }

  test("names the model asked for, not the one with the most output", () => {
    const r = usageFromResult(day5, "claude-opus-5-5")
    assert.equal(r.model, "claude-opus-5-5")
    assert.equal(r.tokens, 18121559)
    assert.equal(r.usd, 24.576)
    assert.deepEqual(r.models, {
      "claude-opus-5-5": { tokens: 16206499, usd: 24.2907 },
      "claude-haiku-5-5": { tokens: 1915060, usd: 0.2854 },
    })
  })

  test("without a requested model in the result, names the one that cost most", () => {
    assert.equal(usageFromResult(day5).model, "claude-opus-5-5")
    assert.equal(usageFromResult(day5, "opus").model, "claude-opus-5-5")
    assert.equal(usageFromResult({ total_cost_usd: 0, usage: { input_tokens: 3, output_tokens: 4 } }, "claude-opus-5-5").tokens, 7)
  })
})

describe("FACTCHECK.md tree", () => {
  test("withTree sets tree: in the front matter and validates", () => {
    const tree = "5f4ec2255cc8ad619f2ce1803c66b8f58da6a223"
    const md = withTree(factcheck(), tree)
    assert.equal(parseFrontMatter(md).data.tree, tree)
    assert.ok(validateFactcheck(md, claims).ok)
    assert.equal(parseFrontMatter(withTree(md, "a".repeat(40))).data.tree, "a".repeat(40))
    assert.ok(!validateFactcheck(withTree(md, "nothex"), claims).ok)
  })
})

describe("reviewer result → FACTCHECK.md", () => {
  const project = { title: "Test", claims }
  const tree = "5f4ec2255cc8ad619f2ce1803c66b8f58da6a223"
  const review = {
    claims: [
      { id: "top", status: "PASS", value_found: "£2,578", how: "max of col B" },
      { id: "ratio", status: "pass", value_found: "2.06×", how: "2578 / 1250 | rounded" },
      { id: "gap", status: "PASS", value_found: "£15,936", how: "1328 × 12" },
    ],
    unclaimed: [],
    notes: ["S1: 33 is the row count of the source table"],
  }
  const reply = (o) => "Done.\n\n```json\n" + JSON.stringify(o, null, 2) + "\n```\n"

  test("JSON path: renders a valid FACTCHECK.md with computed counts, verdict and tree", () => {
    const v = factcheckFromResult({ replyText: reply(review), project, scan: [{ file: "project.json", line: "hook", number: "33", text: "in 33 boroughs" }], tree, date: "2026-12-04" })
    assert.ok(v.ok, v.errors.join("; "))
    assert.equal(v.format, "json")
    assert.deepEqual([v.data.pass, v.data.fail, v.data.unclaimed, v.data.verdict, v.data.tree], [3, 0, 0, "PASS", tree])
    assert.equal(v.data.checked, "2026-12-04")
    assert.match(v.md, /\| ratio \| It costs 2\.1× the cheapest\. \| PASS \| 2\.06× \| 2578 \/ 1250 \\\| rounded \|/)
    assert.match(v.md, /## Scan notes\n- S1: 33 is the row count/)
    // Round trip: the rendered table parses back by header name.
    assert.deepEqual(reviewFromTable(v.md).claims.map((c) => c.status), ["PASS", "PASS", "PASS"])
  })

  test("JSON path: a FAIL and unclaimed numbers give verdict FAIL", () => {
    const r = { ...review, claims: [review.claims[0], { ...review.claims[1], status: "FAIL" }, { ...review.claims[2], status: "CANNOT VERIFY" }], unclaimed: [{ text: "9 boroughs rose", file: "story.tsx" }] }
    const v = factcheckFromResult({ replyText: reply(r), project, tree, date: "2026-12-04" })
    assert.ok(v.ok, v.errors.join("; "))
    assert.deepEqual([v.data.pass, v.data.fail, v.data.cannot_verify, v.data.unclaimed, v.data.verdict], [1, 1, 1, 1, "FAIL"])
    assert.match(v.md, /- "9 boroughs rose" \(story\.tsx\)/)
  })

  test("missing claim IDs → INVALID", () => {
    const v = factcheckFromResult({ replyText: reply({ ...review, claims: review.claims.slice(0, 2) }), project, tree, date: "2026-12-04" })
    assert.ok(!v.ok)
    assert.ok(v.errors.some((e) => /no row for claim "gap"/.test(e)))
    const wrongIds = factcheckFromResult({ replyText: reply({ ...review, claims: review.claims.map((c, i) => ({ ...c, id: String(i + 1) })) }), project, tree })
    assert.ok(!wrongIds.ok)
    const nothing = factcheckFromResult({ replyText: "PASS: 3/3", project, tree })
    assert.ok(!nothing.ok)
    assert.match(nothing.errors[0], /no JSON result block/)
  })

  test("table fallback: a leading # column, reordered and extra columns", () => {
    // Day 5's INVALID run: the reviewer added a leading "#" column.
    const hashCol = factcheck({ rows: ["| 1 | top | … | PASS | 2578 | max |", "| 2 | ratio | … | PASS | 2.06 | ÷ |", "| 3 | gap | … | PASS | 15936 | ×12 |"] })
      .replace("| id | claim |", "| # | id | claim |").replace("| --- | --- |", "| --- | --- | --- |")
    const a = factcheckFromResult({ replyText: "PASS — 3 pass", factcheckMd: hashCol, project, tree, date: "2026-12-04" })
    assert.ok(a.ok, a.errors.join("; "))
    assert.equal(a.format, "table (FACTCHECK.md)")
    assert.equal(a.data.verdict, "PASS")
    const reordered = [
      "| Status | Value found | Claim ID | Notes | How it was re-derived |",
      "|:---|---|---|---|---|",
      "| **PASS** | 2578 | top | x | max |",
      "| Pass | 2.06 | ratio | y | ÷ |",
      "| CANNOT_VERIFY | — | gap | z | no file |",
      "",
      "## Numbers not in claims",
      "- None",
    ].join("\n")
    const b = factcheckFromResult({ replyText: reordered, project, tree, date: "2026-12-04" })
    assert.ok(b.ok, b.errors.join("; "))
    assert.equal(b.format, "table (reply)")
    assert.deepEqual([b.data.pass, b.data.cannot_verify, b.data.verdict], [2, 1, "FAIL"])
    assert.match(b.md, /\| gap \| .* \| CANNOT VERIFY \| — \| no file \|/)
    // validateFactcheck reads a hand-made table by header name too.
    assert.ok(validateFactcheck(hashCol, claims).ok)
  })

  test("--from: re-parses a saved result whose tree matches, refuses a stale one", () => {
    const saved = { result: reply(review), total_cost_usd: 8.92, kit_check: { project: "day-07-x", tree, date: "2026-12-04", model: DEFAULT_MODEL, scan: [] } }
    const ok = reparse(saved, { project, name: "day-07-x", tree })
    assert.ok(ok.ok, (ok.errors ?? []).join("; "))
    assert.equal(ok.data.verdict, "PASS")
    assert.equal(ok.data.tree, tree)
    const stale = reparse(saved, { project, name: "day-07-x", tree: "a".repeat(40) })
    assert.ok(!stale.ok)
    assert.match(stale.refused, /checked tree 5f4ec2255cc8, but projects\/day-07-x is now aaaaaaaaaaaa/)
    assert.match(reparse({ result: reply(review) }, { project, name: "day-07-x", tree }).refused, /records no tree/)
    assert.match(reparse(saved, { project, name: "day-08-y", tree }).refused, /day-07-x, not day-08-y/)
    assert.equal(workspaceOf("C:/t/kit-check-day-05-tether-6Cha92.result.json"), "C:/t/kit-check-day-05-tether-6Cha92")
  })

  test("--from parses as an option", () => {
    assert.equal(parseArgs(["5", "--from", "x.result.json"]).from, "x.result.json")
    assert.throws(() => parseArgs(["5", "--from"]), /--from needs/)
  })
})
