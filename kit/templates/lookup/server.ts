/*
 * Server-only helpers for the Lookup template: the JS-off /find redirect and
 * reading partitioned files from public/ at build time. Never import this
 * from a client component.
 */
import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { best, compileIndex, type Matcher } from "./match"
import type { IndexEntry, LookupRow, PartitionFile, PartitionedIndex } from "./types"

/**
 * GET handler for `<base>/find?q=…`, the target of the island's
 * `<form method="get">`. With JS off the reader submits the form; this runs
 * the same matcher the island runs and answers 303 See Other:
 *   match    → <base>/<key> (a prerendered result page)
 *   no match → <base>?q=…#no-match (the static base page shows a no-match
 *              note on :target, and keeps the query for the island)
 * Also covers old `?q=` links: point them at /find.
 */
export function lookupFindHandler({
  base,
  entries,
}: {
  base: string
  /** The index entries, or a loader for them (read once, then cached). */
  entries: IndexEntry[] | (() => Promise<IndexEntry[]>)
}) {
  let matcher: Promise<Matcher> | undefined
  return async function GET(request: Request) {
    matcher ??= Promise.resolve(typeof entries === "function" ? entries() : entries).then(
      compileIndex
    )
    const url = new URL(request.url)
    const q = (url.searchParams.get("q") ?? "").slice(0, 120)
    const hit = q.trim() ? best(await matcher, q) : undefined
    const to = hit
      ? `${base}/${hit.key}`
      : `${base}${q.trim() ? `?q=${encodeURIComponent(q)}#no-match` : ""}`
    // A relative Location (RFC 9110), so the redirect never names an internal host.
    return new Response(null, { status: 303, headers: { Location: to } })
  }
}

const publicPath = (url: string) => join(process.cwd(), "public", ...url.split("/").filter(Boolean))

/** Reads a partitioned index from public/ (build time). */
export async function readPartitionedIndex(indexUrl: string) {
  return JSON.parse(await readFile(publicPath(indexUrl), "utf8")) as PartitionedIndex
}

/** The index as matcher entries. */
export const indexEntries = (ix: PartitionedIndex): IndexEntry[] =>
  ix.entries.map(([key, name, , ...aliases]) => ({ key, name, aliases }))

/** Reads one row from its partition file in public/ (build time), for a result page. */
export async function readPartitionedRow(
  indexUrl: string,
  partition: string,
  key: string
): Promise<LookupRow | undefined> {
  const ix = await readPartitionedIndex(indexUrl)
  const e = ix.entries.find(([k]) => k === key)
  if (!e) return undefined
  const file = JSON.parse(
    await readFile(publicPath(partition.replace("{part}", ix.partitions[e[2]])), "utf8")
  ) as PartitionFile
  return file.rows[key]
}
