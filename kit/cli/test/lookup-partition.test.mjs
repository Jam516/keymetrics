/**
 * Lookup template, remote mode: partition-name validation and the
 * query → partition and key → partition rules (kit/templates/lookup/partition.ts).
 * The module is TypeScript with no imports; it is transpiled here with the
 * repo's own `typescript` (a devDependency) so `node --test` can load it.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, test } from "node:test"
import assert from "node:assert/strict"

import ts from "typescript"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const src = readFileSync(join(REPO, "kit", "templates", "lookup", "partition.ts"), "utf8")
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const P = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`)

describe("isPartitionName", () => {
  test("accepts lower-case letters and digits", () => {
    for (const n of ["e8", "sw1a", "cf10", "ls6", "a"]) assert.equal(P.isPartitionName(n), true, n)
  })
  test("rejects traversal, separators, encodings and odd input", () => {
    for (const n of [
      "",
      "..",
      "../e8",
      "e8/..",
      "e8.json",
      "e8\\x",
      "%2e%2e",
      "e8%00",
      "E8",
      "e 8",
      "e8\n",
      "abcdefghi",
      "e8?x=1",
      "e8#",
      "ｅ8",
    ])
      assert.equal(P.isPartitionName(n), false, JSON.stringify(n))
    assert.equal(P.isPartitionName(undefined), false)
    assert.equal(P.isPartitionName(42), false)
  })
  test("a project may narrow the pattern", () => {
    assert.equal(P.isPartitionName("e8", { name: "^[a-z]{1,2}[0-9]{1,2}$" }), true)
    assert.equal(P.isPartitionName("sw1a", { name: "^[a-z]{1,2}[0-9]{1,2}$" }), false)
  })
})

describe("partitionForQuery (postcode rules)", () => {
  const q = (s) => P.partitionForQuery(P.POSTCODE_RULES, s)
  test("full postcodes, with or without the space, any case", () => {
    assert.equal(q("E8 1AA"), "e8")
    assert.equal(q("e81aa"), "e8")
    assert.equal(q("  sw1a   2aa "), "sw1a")
    assert.equal(q("SW1A2AA"), "sw1a")
    assert.equal(q("CF10 1EP"), "cf10")
    assert.equal(q("LS6 3HN"), "ls6")
    assert.equal(q("W1A 0AX"), "w1a")
  })
  test("outward code alone, or with a half-typed inward code", () => {
    assert.equal(q("E8"), "e8")
    assert.equal(q("e8 1"), "e8")
    assert.equal(q("E8 1A"), "e8")
    assert.equal(q("sw1a"), "sw1a")
  })
  test("an outward code and a street name", () => {
    assert.equal(q("E8 Amhurst"), "e8")
    assert.equal(q("m11 bosworth street"), "m11")
    assert.equal(q("SE15 St Mary's Road"), "se15")
  })
  test("no partition for names and junk", () => {
    for (const s of ["", "   ", "Mare Street", "../e8", "e8/../../etc", "8E", "E8 1AAA", "E8-1AA", "%2e%2e"])
      assert.equal(q(s), undefined, JSON.stringify(s))
  })
  test("the result always passes isPartitionName", () => {
    const loose = { query: ["^(.*)$"] }
    assert.equal(P.partitionForQuery(loose, "e8"), "e8")
    assert.equal(P.partitionForQuery(loose, "../E8"), undefined)
    assert.equal(P.partitionForQuery(loose, "E8.JSON"), undefined)
  })
})

describe("partitionForKey", () => {
  const k = (s, rules = {}) => P.partitionForKey(rules, s)
  test("street-ticker keys: the prefix before the first hyphen", () => {
    assert.equal(k("e8-mare-street"), "e8")
    assert.equal(k("sw1a-downing-street"), "sw1a")
    assert.equal(k("cf10-st-marys-street"), "cf10")
  })
  test("malformed keys have no partition", () => {
    for (const s of ["", "e8", "-mare-street", "e8--mare", "E8-mare-street", "e8-mare-street-", "../e8-x", "e8-mare street", "e8-mare.json", "x".repeat(121)])
      assert.equal(k(s), undefined, JSON.stringify(s))
  })
  test("a custom key rule", () => {
    assert.equal(k("2024-q1-acme", { key: "^[0-9]{4}-(q[1-4])-" }), "q1")
    assert.equal(k("acme-2024", { key: "^[0-9]{4}-(q[1-4])-" }), undefined)
  })
  test("isResultKey", () => {
    assert.equal(P.isResultKey("e8-mare-street"), true)
    assert.equal(P.isResultKey("hackney"), true)
    assert.equal(P.isResultKey("e8/mare"), false)
    assert.equal(P.isResultKey("card "), false)
  })
})

describe("queryKind (postcode rules)", () => {
  const k = (s) => P.queryKind(P.POSTCODE_RULES, s)
  test("a full postcode is an identifier: exact matches only", () => {
    for (const s of ["M11 1AA", "m111aa", " e8  4sh "]) assert.equal(k(s), "exact", s)
  })
  test("an outward code alone names the partition", () => {
    for (const s of ["M11", "e8", " SW1A "]) assert.equal(k(s), "partition", s)
  })
  test("half postcodes and names are free text", () => {
    for (const s of ["M11 1", "E8 4S", "Mare Street", "E8 Amhurst"]) assert.equal(k(s), "free", s)
  })
  test("rules without `exact` never ask for exact matches", () => {
    assert.equal(P.queryKind({ query: P.POSTCODE_RULES.query }, "E8 1AA"), "free")
  })
})
