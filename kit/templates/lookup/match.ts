/*
 * Instant fuzzy matching on a prebuilt index. Pure: runs on the server (the
 * JS-off /find redirect) and in the client island, with the same results.
 *
 * Tiers, best first:
 *   0 exact      the normalised query is the name, an alias or the key
 *   1 prefix     the name (or an alias) starts with the query
 *   2 words      every query word starts a word of the name, in any order
 *                ("chelsea kens", "kensington chelsea")
 *   3 substring  the query appears inside the name, ignoring spaces and "and"
 *   4 typo       optimal-string-alignment edit distance ≤ 1 (queries of 3–4
 *                characters) or ≤ 2 (5+), against the start of the name or of
 *                any word in it, so "hakney" and a half-typed "westminstr" match
 * The typo pass only runs when the cheaper tiers found fewer than `limit`
 * results. Measured with Node 22 on 10,000 generated place names: the index
 * compiles once in ~80 ms; a keystroke takes 2–11 ms, typo pass included
 * (the template docs page lists the runs).
 */

import type { IndexEntry } from "./types"

/** Lowercase, strip accents, "&" → "and", apostrophes dropped, other punctuation → space. */
export function normalise(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

const STOP = new Set(["and", "the", "of", "upon", "on"])
/** Normalised, then spaces and filler words dropped: "kensington and chelsea" → "kensingtonchelsea". */
const squash = (n: string) =>
  n
    .split(" ")
    .filter((w) => !STOP.has(w))
    .join("")

type Name = { norm: string; flat: string; words: string[] }
type Compiled = { key: string; name: string; names: Name[] }

export type Matcher = { entries: Compiled[] }

export type Match = {
  key: string
  name: string
  /** 0 exact · 1 prefix · 2 words · 3 substring · 4 typo */
  tier: 0 | 1 | 2 | 3 | 4
  /** Edit distance for typo matches, else 0. */
  dist: number
}

function compileName(s: string): Name {
  const norm = normalise(s)
  return { norm, flat: squash(norm), words: norm.split(" ").filter(Boolean) }
}

const dedupe = (names: Name[]) =>
  names.filter((n, i) => names.findIndex((x) => x.norm === n.norm) === i)

/** Precomputes every normalised form once, so a keystroke is a plain scan. */
export function compileIndex(entries: IndexEntry[]): Matcher {
  return {
    entries: entries.map((e) => ({
      key: e.key,
      name: e.name,
      names: dedupe([e.name, e.key.replace(/-/g, " "), ...(e.aliases ?? [])].map(compileName)),
    })),
  }
}

// Three reusable DP rows: a keystroke allocates nothing per comparison.
const CAP = 64
const rows = [new Int32Array(CAP + 3), new Int32Array(CAP + 3), new Int32Array(CAP + 3)]

/**
 * Smallest optimal-string-alignment distance between `q` and any prefix of
 * `t` (so a half-typed name still matches), or Infinity once it exceeds `max`.
 * A cheap first-letter gate runs first: the first letter of the query must
 * be one of the first two letters of the target (or the reverse), which
 * keeps typos and swaps but skips most of the index. A wrong first letter is
 * the one typo this does not forgive.
 */
function prefixDistance(q: string, t: string, max: number) {
  const m = q.length
  if (m > CAP || !t) return Infinity
  if (q[0] !== t[0] && q[0] !== t[1] && q[1] !== t[0]) return Infinity
  const n = Math.min(t.length, m + max)
  let prev2 = rows[0]
  let prev = rows[1]
  let cur = rows[2]
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    cur[0] = i
    let rowMin = i
    const qi = q.charCodeAt(i - 1)
    for (let j = 1; j <= n; j++) {
      const tj = t.charCodeAt(j - 1)
      let v = prev[j - 1] + (qi === tj ? 0 : 1)
      if (prev[j] + 1 < v) v = prev[j] + 1
      if (cur[j - 1] + 1 < v) v = cur[j - 1] + 1
      if (
        i > 1 &&
        j > 1 &&
        qi === t.charCodeAt(j - 2) &&
        q.charCodeAt(i - 2) === tj &&
        prev2[j - 2] + 1 < v
      )
        v = prev2[j - 2] + 1
      cur[j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > max) return Infinity
    const r = prev2
    prev2 = prev
    prev = cur
    cur = r
  }
  let best = Infinity
  for (let j = Math.max(0, m - max); j <= n; j++) if (prev[j] < best) best = prev[j]
  return best > max ? Infinity : best
}

function tierOf(q: Name, n: Name): 0 | 1 | 2 | 3 | undefined {
  if (n.norm === q.norm || (q.flat && n.flat === q.flat)) return 0
  if (n.norm.startsWith(q.norm)) return 1
  if (q.words.length && q.words.every((w) => n.words.some((x) => x.startsWith(w)))) return 2
  if (q.flat && n.flat.includes(q.flat)) return 3
  return undefined
}

/** Ranked matches for a query: best tier, then smallest distance, then shortest name. */
export function search(m: Matcher, query: string, limit = 6): Match[] {
  const q = compileName(query)
  if (!q.norm) return []
  const out: Match[] = []
  const seen = new Set<string>()
  for (const e of m.entries) {
    let best: 0 | 1 | 2 | 3 | undefined
    for (const n of e.names) {
      const t = tierOf(q, n)
      if (t !== undefined && (best === undefined || t < best)) best = t
      if (best === 0) break
    }
    if (best !== undefined) {
      out.push({ key: e.key, name: e.name, tier: best, dist: 0 })
      seen.add(e.key)
    }
  }
  const flat = q.flat || q.norm.replace(/ /g, "")
  if (out.length < limit && flat.length >= 3) {
    const max = flat.length <= 4 ? 1 : 2
    for (const e of m.entries) {
      if (seen.has(e.key)) continue
      let d = Infinity
      for (const n of e.names) {
        d = Math.min(d, prefixDistance(flat, n.flat, max))
        if (d > 0 && n.words.length > 1)
          for (const w of n.words)
            if (w.length >= 3) d = Math.min(d, prefixDistance(flat, w, max))
        if (d <= 1) break
      }
      if (d <= max) out.push({ key: e.key, name: e.name, tier: 4, dist: d })
    }
  }
  out.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.dist - b.dist ||
      a.name.length - b.name.length ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  )
  return out.slice(0, limit)
}

/** The single best match, or undefined. */
export function best(m: Matcher, query: string) {
  return search(m, query, 1)[0]
}
