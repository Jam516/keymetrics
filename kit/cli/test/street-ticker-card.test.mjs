/**
 * Day 2 (street-ticker), CREW.md #7: a result's social card says exactly
 * what its page says. For every street and the district page of a few real
 * district files, card.before + card.big + card.after must equal meta().title
 * (the sentence the page leads with). share.ts and street.ts are TypeScript
 * with JSON imports; they are transpiled with the repo's own `typescript`
 * into a temp folder, JSON imports pointed at the committed files.
 * Skipped when the gitignored local district files (build.py) are absent.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { gunzipSync } from "node:zlib"
import { after, describe, test } from "node:test"
import assert from "node:assert/strict"

import ts from "typescript"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const DIR = join(REPO, "projects", "day-02-street-ticker")
const summary = JSON.parse(readFileSync(join(DIR, "data", "public", "summary.json"), "utf8"))
const FILES = join(DIR, "data", "raw", "r2", summary.version ?? "v3", "districts")
const SAMPLE = ["e5", "e8", "m11", "ts7", "le2", "al3"]

const tmp = mkdtempSync(join(tmpdir(), "st-card-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

function load(name) {
  let src = readFileSync(join(DIR, `${name}.ts`), "utf8")
  src = src.replace(/from "\.\/data\/public\/([\w-]+)\.json"/g, (_, f) => {
    const url = pathToFileURL(join(DIR, "data", "public", `${f}.json`)).href
    return `from "${url}" with { type: "json" }`
  })
  src = src.replace(/from "\.\/(\w+)"/g, 'from "./$1.mjs"')
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  writeFileSync(join(tmp, `${name}.mjs`), js)
}

const have = existsSync(FILES)

describe("street-ticker cards match their pages", { skip: !have && "no local district files" }, async () => {
  load("street")
  load("share")
  const share = await import(pathToFileURL(join(tmp, "share.mjs")).href)
  const line = (c) => [c.before, c.big, c.after].filter(Boolean).join(" ")
  for (const d of SAMPLE) {
    const path = join(FILES, `${d}.json`)
    if (!existsSync(path)) continue
    const file = JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"))
    test(`${d}: every street card is its page's sentence`, () => {
      for (const street of file.streets) {
        const r = { kind: "street", file, street }
        assert.equal(line(share.streetCard(r)), share.streetMeta(r).title, street.key)
      }
    })
    test(`${d}: the district card is its page's sentence`, () => {
      const r = { kind: "district", file }
      assert.equal(line(share.districtCard(r)), share.districtMeta(r).title)
    })
  }
})
