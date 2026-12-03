/*
 * Partitioned data for the Lookup template (big data: Street Ticker's
 * postcode districts). Client-side; no React.
 *
 *   index      /kit-data/lookup/<name>-index.json   small, fetched on first
 *              focus of the input: [key, name, partition, ...aliases]
 *   partitions /kit-data/lookup/<name>/<part>.json  every row of one partition,
 *              fetched when the matcher picks a key in it, then cached
 *
 * Every fetch is cached as a promise, so typing "hac", "hack", "hackn" asks
 * for the partition once. A failed fetch is dropped from the cache so the
 * next keystroke retries it.
 */

import { compileIndex, type Matcher } from "./match"
import type { LookupRow, PartitionFile, PartitionedIndex } from "./types"

const cache = new Map<string, Promise<unknown>>()

function getJson<T>(url: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
      return r.json() as Promise<T>
    })
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p
}

export type PartitionedSource = {
  /** Fetches (once) and compiles the index. */
  matcher(): Promise<Matcher>
  /** The partition a key lives in, once the index has loaded. */
  partitionOf(key: string): string | undefined
  /** Fetches (once) the key's partition and returns its row. */
  row(key: string): Promise<LookupRow | undefined>
  /** Starts fetching a key's partition, e.g. for the highlighted suggestion. */
  prefetch(key: string): void
}

const sources = new Map<string, PartitionedSource>()

/** One source per index URL, shared by every island on the page. */
export function partitionedSource(index: string, partition: string): PartitionedSource {
  const id = `${index} ${partition}`
  const existing = sources.get(id)
  if (existing) return existing

  let parts: Map<string, string> | undefined
  let compiled: Promise<Matcher> | undefined
  const url = (part: string) => partition.replace("{part}", encodeURIComponent(part))

  const source: PartitionedSource = {
    matcher() {
      compiled ??= getJson<PartitionedIndex>(index).then((ix) => {
        parts = new Map(ix.entries.map(([key, , p]) => [key, ix.partitions[p]]))
        return compileIndex(
          ix.entries.map(([key, name, , ...aliases]) => ({ key, name, aliases }))
        )
      })
      compiled.catch(() => (compiled = undefined))
      return compiled
    },
    partitionOf: (key) => parts?.get(key),
    async row(key) {
      await source.matcher()
      const part = parts?.get(key)
      if (!part) return undefined
      const file = await getJson<PartitionFile>(url(part))
      return file.rows[key]
    },
    prefetch(key) {
      const part = parts?.get(key)
      if (part) getJson<PartitionFile>(url(part)).catch(() => {})
    },
  }
  sources.set(id, source)
  return source
}
