import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, describe, test } from "node:test"

import { judgedTree } from "../tree.mjs"
import { cleanup, git, NAME, passingRepo, write } from "./fixture.mjs"
import {
  agentArgs,
  agentSettings,
  appendixHashes,
  DEFAULT_MODEL,
  buildWorkspace,
  claimFingerprint,
  denialLines,
  factcheckFromResult,
  findNumbers,
  isCovered,
  pageSegments,
  parseArgs,
  parseFrontMatter,
  parseReview,
  PDF_RUN,
  planClaims,
  recordRun,
  renderPrompt,
  reparse,
  reviewFromTable,
  sampleClaims,
  sampleRows,
  scanNumbers,
  seedCache,
  unitScale,
  updateCache,
  usageFromResult,
  validateFactcheck,
  withSamples,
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
    const proj = join(tmp, "test")
    for (const d of ["analysis", "data/raw", "data/public", ".crew"]) mkdirSync(join(proj, d), { recursive: true })
    writeFileSync(join(proj, "project.json"), JSON.stringify({ title: "T", claims, code: "https://github.com/x/y/tree/main/analysis" }))
    writeFileSync(join(proj, "story.tsx"), "export default () => null")
    writeFileSync(join(proj, "THREAD.md"), "## 1/1\nhi")
    for (const f of ["lookup.ts", "PLAN.md", "AIM.md", "CREW.md", "JUDGE.md", "FACTCHECK.md", "FACTCHECK.cache.json", "cost.json", "fetch.py", "build.py"])
      writeFileSync(join(proj, f), "secret")
    writeFileSync(join(proj, "analysis", "notebook.py"), "secret")
    writeFileSync(join(proj, "data", "public", "rows.json"), "[]")
    const ws = buildWorkspace(proj, { root: tmp, pageText: "# /trends/test\nRents rose 9%.\n" })
    const files = readdirSync(ws, { recursive: true }).map(String).sort()
    assert.deepEqual(files, ["PAGE.txt", "THREAD.md", "project.json", "story.tsx"])
    for (const f of files) assert.ok(!/analysis|data|lookup|PLAN|AIM|CREW|JUDGE|FACTCHECK/.test(f))
    // The link to the analysis is dropped from the copy.
    assert.ok(!readdirSync(ws).includes("analysis"))
    const copied = JSON.parse(readFileSync(join(ws, "project.json"), "utf8"))
    assert.equal(copied.code, undefined)
    assert.deepEqual(WORKSPACE_FILES, ["project.json", "story.tsx", "THREAD.md"])
  })

  test("copies the project's appendix files (data/public only) into appendix/", () => {
    const proj = join(tmp, "appendix")
    for (const d of ["analysis", "data/public"]) mkdirSync(join(proj, d), { recursive: true })
    const appendix = ["data/public/model.json", "analysis/notebook.py", "data/public/missing.json", "../x.json"]
    writeFileSync(join(proj, "project.json"), JSON.stringify({ title: "T", claims, appendix }))
    writeFileSync(join(proj, "data", "public", "model.json"), '{"k":3.4}')
    writeFileSync(join(proj, "data", "public", "rows.json"), "[]")
    writeFileSync(join(proj, "analysis", "notebook.py"), "secret")
    const ws = buildWorkspace(proj, { root: tmp })
    const files = readdirSync(ws, { recursive: true }).map((f) => String(f).split("\\").join("/")).sort()
    assert.deepEqual(files, ["appendix", "appendix/model.json", "project.json"])
    assert.equal(readFileSync(join(ws, "appendix", "model.json"), "utf8"), '{"k":3.4}')
    assert.deepEqual(Object.keys(appendixHashes(proj, { appendix })), ["model.json"])
  })

  test("is outside the repo, in the given temp root", () => {
    const proj = join(tmp, "other")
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
    const ws = "C:\\Users\\k\\AppData\\Local\\Temp\\kit-check-x-AbC123"
    const args = agentArgs({ ws })
    const allow = args.slice(args.indexOf("--allowedTools") + 1, args.indexOf("--settings"))
    for (const f of ["C:/Users/k/AppData/Local/Temp/kit-check-x-AbC123", "/c/Users/k/AppData/Local/Temp/kit-check-x-AbC123"]) {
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
    assert.ok(prompt.includes(`${PDF_RUN} C:/Users/k/AppData/Local/Temp/kit-check-x-AbC123/<script>.py`))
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

  test("skips years, dates, tweet indices, the series name and list indices", () => {
    const text = "1. 0xTrends · 6 December 2026, tweet 2/4: from April 2025 to 27 March 2026, 2026-03-27, v3.0, 1st May, Dec ’21, Q3 2026"
    assert.deepEqual(findNumbers(text), [])
    assert.deepEqual(findNumbers("Apr 2025–Mar 2026").map((n) => n.raw), [])
  })

  test("the old series mark is no longer furniture: its numbers count", () => {
    assert.deepEqual(findNumbers("Day 5 of 20").map((n) => n.raw), ["5", "20"])
  })

  test("counts ranks: ordinals are numbers a claim must cover", () => {
    assert.deepEqual(findNumbers("From 14th in 2021 to 2nd, then 3rd").map((n) => [n.raw, n.value]), [["14th", 14], ["2nd", 2], ["3rd", 3]])
    assert.deepEqual(scanNumbers({ "THREAD.md": "Tether ranks 2nd, not 4th" }, [{ id: "r", value: 2, unit: "rank", text: "Tether would be 2nd." }]).map((f) => f.number), ["4th"])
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

  test("flags reader-facing numbers no claim covers, across the card, the thread and the page", () => {
    const project = { title: "A one-bed costs 2.1× more", hook: "From £1,250 to £2,578 in 33 boroughs.", card: { before: "Costs", big: "2.1", suffix: "×", after: "more", alt: "x" } }
    const page = pageSegments("<body><p>The gap is £1,328 a month; 9 boroughs rose.</p></body>")
    const thread = "<!-- header 999 -->\n## 1/2 (40 chars)\nRents in 5 boroughs.\n\n0xTrends: https://keymetrics.world/trends/x-1"
    const f = scanNumbers({ "project.json": project, pages: [{ path: "/trends/x", segments: page }], "THREAD.md": thread }, claims)
    assert.deepEqual(f.map((x) => `${x.file}:${x.number}`).sort(), ["/trends/x:9", "THREAD.md:5", "project.json:£1,250", "project.json:33"].sort())
  })

  test("reads the rendered page: visible text and alt / aria-label / title, sentence by sentence", () => {
    const html = `<html><head><title>99 in the head</title><script>var x = 77</script></head><body>
      <p class="k-cs-finding">Tether held <span class="k-num">$122.8 billion</span> at <time>30 September 2026</time>.</p>
      <!-- 55 in a comment --><img alt="A chart: up 9% since 2021" src="/x-44.png"><a title="Rank 3rd" aria-label="0xTrends, 6 December 2026" href="/trends/a-66">x</a>
      <p>Fish &amp; chips cost &pound;4<!-- -->.50, about 2&#x27;s worth</p></body></html>`
    const segs = pageSegments(html)
    assert.deepEqual(segs.map((s) => [s.kind, s.text]), [
      ["text", "Tether held $122.8 billion at 30 September 2026."],
      ["alt", "A chart: up 9% since 2021"],
      ["aria-label", "0xTrends, 6 December 2026"],
      ["title", "Rank 3rd"],
      ["text", "x"],
      ["text", "Fish & chips cost £4.50, about 2's worth"],
    ])
    const found = scanNumbers({ pages: [{ path: "/trends/a", segments: segs }] }, [{ id: "t", value: 122.84, unit: "US$ billion", text: "x" }])
    assert.deepEqual(found.map((f) => `${f.line}:${f.number}`), ["alt:9%", "title:3rd", "text:£4.50", "text:2"])
    assert.equal(found[0].file, "/trends/a")
  })

  test("chart data rows are not scanned; the chart's title, subtitle, notes, annotations and alt are", () => {
    const html = `<body><figure class="k-chart" aria-label="Line chart. Tether rises from $15.3 billion to $122.8 billion.">
      <figcaption><p class="k-chart-title">Up 8-fold since 2021</p><p class="k-chart-sub">US$ billion, 13 countries</p></figcaption>
      <div class="k-ch"><div class="k-ch-plot"><span class="k-ch-yl">$50bn</span><span class="k-ch-end">$29.3bn</span>
        <span class="k-ch-ann"><span class="k-ch-ann-note">$18.5bn gap</span></span></div>
        <table class="k-sr"><tr><td>Jun 2021</td><td>$5.2bn</td></tr></table></div>
      <p class="k-chart-note">Circle shown at $27.1bn</p>
      <footer class="k-chart-foot">Source: TIC, 2021–2026</footer></figure>
      <div class="k-lt-result"><p>Camden: £1,925, 4th of 33</p></div><p class="k-sr" aria-live="polite">Camden: £1,925</p>
      <ol class="k-story-sources"><li>Period 30 Jun 2021 – 30 Sep 2026, codes 31089, under $500 million</li></ol>
      <nav class="k-story-pn"><a>Rent Gap: 12 boroughs</a></nav></body>`
    const segs = pageSegments(html)
    const text = segs.map((s) => s.text).join(" | ")
    assert.ok(text.includes("$29.3bn") && text.includes("$5.2bn"), "data rows stay in the page text for the reviewer")
    assert.ok(!text.includes("31089") && !text.includes("12 boroughs"), "skipped containers are left out")
    const claims = [
      { id: "a", value: 15.28, unit: "US$ billion", text: "$15.3 billion in June 2021." },
      { id: "b", value: 122.84, unit: "US$ billion", text: "$122.8 billion." },
      { id: "c", value: 8.04, unit: "times", text: "about eightfold" },
    ]
    const found = scanNumbers({ pages: [{ path: "/trends/t", segments: segs }] }, claims).map((f) => f.number)
    assert.deepEqual(found, ["13", "$18.5bn", "$27.1bn"])
  })

  test("tether: the line chart's first-quarter value renders as an existing claim ($15.3bn), so it is covered", () => {
    // story.tsx: alt={`Line chart, ${monthShort(firstQ.date)} to … rise from ${bnLong(firstQ.tetherBills)} to …`}.
    // A reviewer reading that source could not see the value; the rendered page states it.
    const html = `<body><figure class="k-chart" aria-label="Line chart, Jun 2021 to Sep 2026. Tether’s T-bills rise from $15.3 billion to $122.8 billion. The British Virgin Islands line holds 80% to 88% of Tether’s bills.">
      <figcaption><p class="k-chart-title">Since Mar 2025, an unnamed Latin American line has equalled 76% to 87% of Tether’s bills</p></figcaption></figure></body>`
    const claims = [
      { id: "tether-tbills-2021q2", value: 15.28, unit: "US$ billion", text: "Tether held $15.3 billion of US Treasury bills at 30 June 2021." },
      { id: "tether-tbills-2026q3", value: 122.84, unit: "US$ billion", text: "Tether held $122.8 billion of US Treasury bills directly at 30 September 2026." },
      { id: "bvi-share-2024", value: 80.27, unit: "%", text: "between 80% and 88% of Tether's attested T-bills." },
      { id: "latam-unlisted-share-range", value: 76.48, unit: "%", text: "equalled between 76% and 87% of Tether's attested T-bills." },
    ]
    const pages = [{ path: "/trends/tether", segments: pageSegments(html) }]
    assert.deepEqual(scanNumbers({ pages }, claims), [])
    // Had the first quarter been something else, the scan says so, with the sentence.
    const other = [{ path: "/trends/tether", segments: pageSegments(html.replace("$15.3 billion", "$19.4 billion")) }]
    const f = scanNumbers({ pages: other }, claims)
    assert.deepEqual(f.map((x) => [x.number, x.line]), [["$19.4 billion", "aria-label"]])
    assert.match(f[0].text, /^Line chart, Jun 2021 to Sep 2026\. Tether’s T-bills rise from \$19\.4 billion/)
  })

  test("a sentence repeated across a lookup's pages is one finding", () => {
    const seg = (t) => [{ kind: "text", text: t, scan: t }]
    const pages = ["/trends/r", "/trends/r/a", "/trends/r/b"].map((path) => ({ path, segments: seg("2.1× the cheapest") }))
    const f = scanNumbers({ pages }, claims.slice(0, 1))
    assert.equal(f.length, 1)
    assert.equal(f[0].pages, 3)
  })

  test("a [data-k-data] region is data, rows included; [data-k-text] inside it is scanned", () => {
    const html = `<body><p>We ranked 2,136 districts.</p>
      <table class="st-table" data-k-data=""><caption data-k-text="">The 2 districts with the highest change of 2,136</caption>
        <thead><tr><th>#</th><th>District</th><th>A year</th></tr></thead>
        <tbody><tr><td>1</td><td><a href="/x">E5</a><span>Hackney</span></td><td>9.5%<span>9.3–9.7%</span></td></tr>
          <tr><td>=1</td><td>E8</td><td>9.2%</td></tr></tbody></table>
      <article data-k-data=""><h2>E5 rose 1,523% since 1995</h2>
        <section data-k-row="E5, houses"><h3>Houses · 1,590 repeat sales</h3><p>A year 9.5%</p>
          <figure class="k-chart"><table class="k-sr"><tr><td>1995</td><td>100</td></tr></table></figure></section>
        <p data-k-text="">Read with care: 7 checks.</p></article></body>`
    const segs = pageSegments(html)
    const found = scanNumbers({ pages: [{ path: "/trends/s", segments: segs }] }, [{ id: "n", value: 2136, text: "2,136 districts" }])
    assert.deepEqual(found.map((f) => f.number), ["2", "7"], "only the caption's and the marked note's other numbers are scanned")
    assert.deepEqual(segs.rows, [
      { label: "1", text: "1 | E5 Hackney | 9.5% 9.3–9.7%", head: ["#", "District", "A year"] },
      { label: "=1", text: "=1 | E8 | 9.2%", head: ["#", "District", "A year"] },
      { label: "E5, houses", text: "Houses · 1,590 repeat sales A year 9.5%", head: null },
    ])
  })

  test("the kit's lookup result wrappers are data regions", () => {
    const segs = pageSegments(`<body><div class="k-lt-result" data-k-data=""><p>Camden: £1,925</p></div><div class="k-lookup-result"><p>4th of 33</p></div></body>`)
    assert.deepEqual(scanNumbers({ pages: [{ path: "/trends/r", segments: segs }] }, []), [])
  })

  test("sampleRows: K rows, the same for the same seed, spread over kinds of row, deduplicated across pages", () => {
    const head = ["Street", "A year", "Against E5"]
    const mk = (path, rows) => {
      const segments = []
      segments.rows = rows
      return { path, segments }
    }
    const pages = [
      mk("/trends/s", [{ label: "E5", text: "E5 16.2×", head: null }, ...[1, 2, 3].map((i) => ({ label: `B${i}`, text: `B${i} | 9.${i}%`, head: ["#", "District"] }))]),
      mk("/trends/s/e5-district", [{ label: "E5", text: "E5 16.2×", head: null }, ...[1, 2, 3, 4, 5, 6].map((i) => ({ label: `S${i}`, text: `S${i} | 4.${i}% | in line`, head }))]),
      mk("/trends/s/e8-district", [1, 2].map((i) => ({ label: `T${i}`, text: `T${i} | 5.${i}% | in line`, head: ["Street", "A year", "Against E8"] }))),
    ]
    const a = sampleRows(pages, { k: 3, seed: "tree-1" })
    assert.equal(a.length, 3)
    assert.deepEqual(sampleRows(pages, { k: 3, seed: "tree-1" }), a, "reproducible")
    const kinds = new Set(a.map((r) => (r.head ? r.head[0] : "row")))
    assert.equal(kinds.size, 3, "one of each kind before a second of any")
    assert.equal(sampleRows(pages, { k: 50, seed: "x" }).length, 1 + 3 + 6 + 2, "a row on two pages counts once")
    assert.deepEqual(sampleRows(pages, { k: 0 }), [])
  })

  test("sampleClaims: auto-claims with the project's template, verified like any claim and cached by fingerprint", () => {
    const rows = [{ label: "1", text: "1 | E5 Hackney | 9.5% 9.3–9.7%", head: ["#", "District", "A year"], page: "/trends/s", key: "1|x" }]
    const [c] = sampleClaims({ lookup: { sampleDerivation: "Rebuild {row} on {page} ({figures})", sampleSourceIndex: 2 } }, rows)
    assert.match(c.id, /^sample-[0-9a-f]{10}$/)
    assert.equal(c.text, "/trends/s: #: 1; District: E5 Hackney; A year: 9.5% 9.3–9.7%")
    assert.equal(c.derivation, "Rebuild #: 1; District: E5 Hackney; A year: 9.5% 9.3–9.7% on /trends/s (1, 9.5%, 9.3, 9.7%)")
    assert.equal(c.sourceIndex, 2)
    assert.equal(c.sample, true)
    const [d] = sampleClaims({}, rows)
    assert.equal(d.derivation.startsWith("A data row the page at /trends/s renders"), true)
    assert.equal(d.sourceIndex, 0)
    const project = withSamples({ claims: [{ id: "a", text: "x", value: 1 }], sources: [] }, [c])
    assert.deepEqual(project.claims.map((x) => x.id), ["a", c.id])
    const cache = { version: 1, claims: { [c.id]: { fingerprint: claimFingerprint(c, []), status: "PASS" } } }
    assert.deepEqual(planClaims(project, cache).verify.map((x) => x.id), ["a"], "an unchanged sampled row reuses its PASS")
  })

  test("parseArgs: --samples", () => {
    assert.equal(parseArgs(["2"]).samples, 5)
    assert.equal(parseArgs(["2", "--samples", "0"]).samples, 0)
    assert.throws(() => parseArgs(["2", "--samples", "x"]), /whole number/)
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

  test("checks verified + reused against claims", () => {
    const md = factcheck().replace("verdict: PASS", "verified: 1\nreused: 2\nverdict: PASS")
    assert.ok(validateFactcheck(md, claims).ok)
    assert.ok(!validateFactcheck(md.replace("reused: 2", "reused: 1"), claims).ok)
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

  // The tether trend's second run, as the result JSON reported it: WebFetch's Haiku wrote
  // more output than Opus, but Opus did the work and cost almost all of it.
  const tetherRun = {
    total_cost_usd: 24.57602879999999,
    modelUsage: {
      "claude-opus-5-5": { inputTokens: 441738, outputTokens: 45420, cacheReadInputTokens: 13350823, cacheCreationInputTokens: 2368518, costUSD: 24.2906516 },
      "claude-haiku-5-5": { inputTokens: 1830382, outputTokens: 84678, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.2853772 },
    },
  }

  test("names the model asked for, not the one with the most output", () => {
    const r = usageFromResult(tetherRun, "claude-opus-5-5")
    assert.equal(r.model, "claude-opus-5-5")
    assert.equal(r.tokens, 18121559)
    assert.equal(r.usd, 24.576)
    assert.deepEqual(r.models, {
      "claude-opus-5-5": { tokens: 16206499, usd: 24.2907 },
      "claude-haiku-5-5": { tokens: 1915060, usd: 0.2854 },
    })
  })

  test("without a requested model in the result, names the one that cost most", () => {
    assert.equal(usageFromResult(tetherRun).model, "claude-opus-5-5")
    assert.equal(usageFromResult(tetherRun, "opus").model, "claude-opus-5-5")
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
    notes: ["33 is the row count of the source table"],
  }
  const reply = (o) => "Done.\n\n```json\n" + JSON.stringify(o, null, 2) + "\n```\n"

  test("JSON path: renders a valid FACTCHECK.md with computed counts, verdict and tree", () => {
    const v = factcheckFromResult({ replyText: reply(review), project, tree, date: "2026-12-04" })
    assert.ok(v.ok, v.errors.join("; "))
    assert.equal(v.format, "json")
    assert.deepEqual([v.data.pass, v.data.fail, v.data.unclaimed, v.data.verified, v.data.reused, v.data.verdict, v.data.tree], [3, 0, 0, 3, 0, "PASS", tree])
    assert.equal(v.data.checked, "2026-12-04")
    assert.match(v.md, /\| ratio \| It costs 2\.1× the cheapest\. \| PASS \| 2\.06× \| 2578 \/ 1250 \\\| rounded \| this run \|/)
    assert.match(v.md, /## Reviewer notes\n\n.*\n\n- 33 is the row count/)
    // Round trip: the rendered table parses back by header name.
    assert.deepEqual(reviewFromTable(v.md).claims.map((c) => c.status), ["PASS", "PASS", "PASS"])
  })

  test("JSON path: a FAIL gives verdict FAIL; the reviewer's unclaimed list is advisory", () => {
    const r = { ...review, claims: [review.claims[0], { ...review.claims[1], status: "FAIL" }, { ...review.claims[2], status: "CANNOT VERIFY" }], unclaimed: [{ text: "9 boroughs rose", file: "story.tsx" }] }
    const v = factcheckFromResult({ replyText: reply(r), project, tree, date: "2026-12-04" })
    assert.ok(v.ok, v.errors.join("; "))
    assert.deepEqual([v.data.pass, v.data.fail, v.data.cannot_verify, v.data.unclaimed, v.data.verdict], [1, 1, 1, 0, "FAIL"])
    assert.match(v.md, /## Reviewer notes[\s\S]*- story\.tsx: "9 boroughs rose"/)
  })

  test("the scan alone decides unclaimed: every claim PASSes but one scan finding → FAIL", () => {
    const scan = [{ file: "/trends/x", line: "aria-label", number: "$19.4 billion", text: "Line chart. Up from $19.4 billion." }]
    const v = factcheckFromResult({ replyText: reply({ ...review, unclaimed: [] }), project, scan, tree, date: "2026-12-04" })
    assert.ok(v.ok, v.errors.join("; "))
    assert.deepEqual([v.data.pass, v.data.unclaimed, v.data.verdict], [3, 1, "FAIL"])
    assert.match(v.md, /## Numbers not in claims[\s\S]*- "Line chart\. Up from \$19\.4 billion\." \(\/trends\/x, aria-label\): \$19\.4 billion matches no claim/)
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
    // The tether trend's INVALID run: the reviewer added a leading "#" column.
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
    const saved = { result: reply(review), total_cost_usd: 8.92, kit_check: { project: "x", tree, date: "2026-12-04", model: DEFAULT_MODEL, scan: [], verify: ["top", "ratio", "gap"], reused: [] } }
    const ok = reparse(saved, { project, name: "x", tree })
    assert.ok(ok.ok, (ok.errors ?? []).join("; "))
    assert.equal(ok.data.verdict, "PASS")
    assert.equal(ok.data.tree, tree)
    const stale = reparse(saved, { project, name: "x", tree: "a".repeat(40) })
    assert.ok(!stale.ok)
    assert.match(stale.refused, /checked tree 5f4ec2255cc8, but projects\/x is now aaaaaaaaaaaa/)
    assert.match(reparse({ result: reply(review) }, { project, name: "x", tree }).refused, /records no tree/)
    assert.match(reparse(saved, { project, name: "y", tree }).refused, /x, not y/)
    assert.equal(workspaceOf("C:/t/kit-check-tether-6Cha92.result.json"), "C:/t/kit-check-tether-6Cha92")
  })

  test("--from parses as an option", () => {
    assert.equal(parseArgs(["5", "--from", "x.result.json"]).from, "x.result.json")
    assert.throws(() => parseArgs(["5", "--from"]), /--from needs/)
    assert.equal(parseArgs(["5", "--full"]).full, true)
    assert.equal(parseArgs(["5"]).full, false)
    assert.equal(parseArgs(["5", "--seed", "6d8964d"]).seed, "6d8964d")
  })
})

describe("claim cache", () => {
  const sources = [{ url: "https://example.org/a.csv", period: "2025", name: "A" }, { url: "https://example.org/b.csv", period: "2026", name: "B" }]
  const project = { title: "Test", sources, claims }
  const tree = "5f4ec2255cc8ad619f2ce1803c66b8f58da6a223"
  const passAll = { claims: claims.map((c) => ({ id: c.id, status: "PASS", value_found: String(c.value), how: "re-derived" })), unclaimed: [], notes: [] }
  const run = { checked: "2026-12-04", model: DEFAULT_MODEL, tree }
  const json = (o) => "```json\n" + JSON.stringify(o) + "\n```"
  const full = updateCache(project, { review: passAll, verifyIds: new Set(claims.map((c) => c.id)), run })

  test("fingerprint covers id, text, value, unit, derivation and the source's url and period, nothing else", () => {
    const fp = claimFingerprint(claims[0], sources)
    assert.match(fp, /^[0-9a-f]{16}$/)
    for (const change of [{ id: "x" }, { text: "y" }, { value: 1 }, { unit: "£" }, { derivation: "min" }, { sourceIndex: 1 }])
      assert.notEqual(claimFingerprint({ ...claims[0], ...change }, sources), fp, JSON.stringify(change))
    assert.notEqual(claimFingerprint(claims[0], [{ ...sources[0], url: "https://example.org/v2.csv" }]), fp)
    assert.notEqual(claimFingerprint(claims[0], [{ ...sources[0], period: "2026" }]), fp)
    assert.equal(claimFingerprint(claims[0], [{ ...sources[0], name: "renamed", retrieved: "2027-01-01" }]), fp)
  })

  test("fingerprint covers an appendix file only when the derivation names it", () => {
    const c = { ...claims[0], derivation: "refit with appendix/model.json" }
    const fp = claimFingerprint(c, sources)
    assert.equal(claimFingerprint(claims[0], sources, { "model.json": "aaaa" }), claimFingerprint(claims[0], sources))
    const a = claimFingerprint(c, sources, { "model.json": "aaaa", "other.json": "cccc" })
    assert.notEqual(a, fp)
    assert.notEqual(claimFingerprint(c, sources, { "model.json": "bbbb" }), a, "a rebuilt model file re-verifies the claim")
    assert.equal(claimFingerprint(c, sources, { "model.json": "aaaa", "other.json": "dddd" }), a)
    const cache = updateCache({ ...project, claims: [c] }, { review: { claims: [{ id: c.id, status: "PASS" }] }, verifyIds: new Set([c.id]), run, appendix: { "model.json": "aaaa" } })
    assert.equal(planClaims({ ...project, claims: [c] }, cache, { appendix: { "model.json": "aaaa" } }).reused.length, 1)
    assert.equal(planClaims({ ...project, claims: [c] }, cache, { appendix: { "model.json": "bbbb" } }).verify.length, 1)
  })

  test("miss on an empty cache: every claim is verified; its PASSes are stored", () => {
    const plan = planClaims(project, { version: 1, claims: {} })
    assert.deepEqual([plan.verify.length, plan.reused.length], [3, 0])
    assert.deepEqual(Object.keys(full.claims), ["top", "ratio", "gap"])
    assert.equal(full.claims.top.fingerprint, claimFingerprint(claims[0], sources))
    assert.deepEqual([full.claims.top.checked, full.claims.top.tree], ["2026-12-04", tree])
  })

  test("hit: unchanged claims reuse their PASS with no reviewer, and FACTCHECK.md says from which run", () => {
    const plan = planClaims(project, full)
    assert.deepEqual([plan.verify.length, plan.reused.length], [0, 3])
    const v = factcheckFromResult({ project, tree, date: "2026-12-05", reused: plan.reused })
    assert.ok(v.ok, v.errors.join("; "))
    assert.deepEqual([v.data.pass, v.data.verified, v.data.reused, v.data.verdict], [3, 0, 3, "PASS"])
    assert.equal(v.format, "cache (no reviewer run)")
    assert.match(v.md, /\| top \| .* \| PASS \| 2578 \| re-derived \| reused \(2026-12-04, claude-opus-5-5\) \|/)
    assert.match(v.md, /## Reused claims\n\n- 3 from 2026-12-04, claude-opus-5-5, fingerprint unchanged: top, ratio, gap/)
  })

  test("--full verifies every claim, cache or not", () => {
    const plan = planClaims(project, full, { full: true })
    assert.deepEqual([plan.verify.length, plan.reused.length], [3, 0])
  })

  test("a changed claim (or source) is verified again; the rest are reused", () => {
    const edited = { ...project, claims: [claims[0], { ...claims[1], text: "It costs 2.2× the cheapest." }, claims[2]] }
    const plan = planClaims(edited, full)
    assert.deepEqual(plan.verify.map((c) => c.id), ["ratio"])
    assert.deepEqual(plan.reused.map((c) => c.id), ["top", "gap"])
    assert.match(renderPrompt(edited, "2026-12-05", "/ws", plan.verify), /Verify these 1 claims, by `id`: `ratio`\. The other 2 claims in project\.json passed an earlier check/)
    const resourced = { ...project, sources: [{ ...sources[0], period: "2026" }, sources[1]] }
    assert.deepEqual(planClaims(resourced, full).verify.map((c) => c.id), ["top", "ratio", "gap"])
    // The reviewer FAILs it: verdict FAIL, the cache drops it, the reused entries stay.
    const v = factcheckFromResult({ replyText: json({ claims: [{ id: "ratio", status: "FAIL", value_found: "2.06", how: "÷" }] }), project: edited, tree, date: "2026-12-05", reused: plan.reused })
    assert.ok(v.ok, v.errors.join("; "))
    assert.deepEqual([v.data.pass, v.data.fail, v.data.verified, v.data.reused, v.data.verdict], [2, 1, 1, 2, "FAIL"])
    const next = updateCache(edited, { reused: plan.reused, review: v.review, verifyIds: new Set(["ratio"]), run })
    assert.deepEqual(Object.keys(next.claims), ["top", "gap"])
  })

  test("claims gone from project.json leave the cache; a reviewer row for a reused claim is ignored", () => {
    const fewer = { ...project, claims: claims.slice(0, 2) }
    const plan = planClaims(fewer, full)
    assert.deepEqual(Object.keys(updateCache(fewer, { reused: plan.reused, review: { claims: [] }, verifyIds: new Set(), run }).claims), ["top", "ratio"])
    const v = factcheckFromResult({ replyText: json({ claims: [{ id: "top", status: "FAIL", value_found: "1", how: "x" }] }), project: fewer, tree, reused: plan.reused })
    assert.deepEqual([v.data.pass, v.data.reused], [2, 2])
  })

  test("--seed: from a committed FACTCHECK.md where every claim PASSed, only claims unchanged since", () => {
    const root = passingRepo()
    try {
      const pj = JSON.parse(readFileSync(join(root, "projects", NAME, "project.json"), "utf8"))
      const then = { ...pj, sources, claims }
      write(root, `projects/${NAME}/project.json`, JSON.stringify(then, null, 2) + "\n")
      git(root, "commit", "-q", "-am", "claims")
      const passed = factcheckFromResult({ replyText: json(passAll), project: then, tree: judgedTree(NAME, root), date: "2026-12-04" })
      write(root, `projects/${NAME}/FACTCHECK.md`, passed.md)
      git(root, "commit", "-q", "-am", "factcheck PASS")
      const rev = git(root, "rev-parse", "HEAD")
      const now = { ...then, claims: [claims[0], { ...claims[1], value: 2.2 }, claims[2]] }
      const { cache, seeded, skipped } = seedCache(NAME, rev, now, root)
      assert.deepEqual(seeded, ["top", "gap"])
      assert.deepEqual(skipped, [{ id: "ratio", why: "changed since (fingerprint differs)" }])
      assert.equal(cache.claims.top.commit, git(root, "rev-parse", "--short", rev))
      assert.equal(cache.claims.top.value_found, "2578")
      assert.deepEqual(planClaims(now, cache).verify.map((c) => c.id), ["ratio"])
      // Never from a run in which a claim failed.
      const oneFail = { ...passAll, claims: [{ ...passAll.claims[0], status: "FAIL" }, ...passAll.claims.slice(1)] }
      const failed = factcheckFromResult({ replyText: json(oneFail), project: then, tree: judgedTree(NAME, root), date: "2026-12-04" })
      write(root, `projects/${NAME}/FACTCHECK.md`, failed.md)
      git(root, "commit", "-q", "-am", "factcheck FAIL")
      assert.throws(() => seedCache(NAME, "HEAD", now, root), /passed 2 of 3 claims/)
    } finally {
      cleanup(root)
    }
  })
})


describe("parseReview: REVIEW.json fallback", () => {
  const review = { claims: [{ id: "a", status: "PASS", value_found: "1", how: "x" }], unclaimed: [], notes: [] }
  test("a later, shorter reply falls back to the REVIEW.json the reviewer wrote", () => {
    const parsed = parseReview("The last download finished; nothing above changes.", undefined, JSON.stringify(review))
    assert.equal(parsed.format, "json (REVIEW.json)")
    assert.equal(parsed.review.claims[0].id, "a")
  })
  test("the reply's own JSON still wins", () => {
    const reply = "```json\n" + JSON.stringify({ ...review, claims: [{ ...review.claims[0], id: "b" }] }) + "\n```"
    assert.equal(parseReview(reply, undefined, JSON.stringify(review)).review.claims[0].id, "b")
  })
  test("the prompt asks for REVIEW.json and no background jobs", () => {
    const p = readFileSync(new URL("../prompts/factcheck.md", import.meta.url), "utf8")
    assert.match(p, /REVIEW\.json/)
    assert.match(p, /nothing running in the background/)
  })
})
