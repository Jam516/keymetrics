/*
 * Lookup template, remote mode (server only). Big lookups (street-ticker: every
 * street in England and Wales) keep their rows in one file per partition on
 * object storage, not in the build:
 *
 *   <base URL>/<file pattern>   e.g. https://data.example/v1/districts/e8.json
 *                               (gzip bytes with Content-Encoding: gzip), or
 *                               file:///…/v1/districts/e8.json in dev
 *
 * The base URL comes from an env var the project names (`env`, e.g.
 * STREET_TICKER_DATA_URL), or from `localDir` (a folder in the repo) when
 * the variable is unset. Browsers never fetch the host: they ask the
 * same-origin, CDN-cached route /<base>/data/<partition>, which reads the
 * file here and sends only the match entries (remotePartitionResponse).
 * Result pages /<base>/<key> read the same file on the server, render on
 * demand and are cached (ISR); see app/(trends)/trends/[slug]/[key]/page.tsx.
 *
 * Partition names are checked with isPartitionName before they touch a path
 * or a URL; anything else is a 404.
 */
import { readFile } from "node:fs/promises"
import { join, relative, isAbsolute } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { gunzipSync } from "node:zlib"
import type { ReactNode } from "react"

import type { CardSpec } from "@/kit/project/types"

import { best, compileIndex } from "./match"
import {
  isPartitionName,
  isResultKey,
  partitionForKey,
  partitionForQuery,
  queryKind,
  type PartitionRules,
} from "./partition"
import type { IndexEntry } from "./types"

/** One match entry as the data route sends it: [key, name, ...aliases]. */
export type RemoteEntry = [key: string, name: string, ...aliases: string[]]

/** The body of /<base>/data/<partition>: what the island matches against. */
export type RemotePartition = { v: 1; partition: string; entries: RemoteEntry[] }

/** Messages for the remote island; {q} {part} {count} {noun} are filled in. */
export type RemoteText = {
  /** The partition file does not exist, e.g. "No streets with data in {part}." */
  noPartition?: string
  /** The query names a partition only, e.g. "{count} streets in {part}: type the full postcode or a street name." */
  partition?: string
  /** No partition, no match (and the JS-off no-match note). */
  noMatch?: string
  /** An identifier query (PartitionRules.exact, e.g. a full postcode) with no exact match in its partition. */
  noExact?: string
  /** The link to a partition's overview page (LookupRemote.overview), e.g. "See every {noun} in {part}". */
  overviewLink?: string
}

/**
 * A project's remote data (LookupData.remote, made with `remoteLookup`).
 * `Raw` is the partition file's JSON shape; `Result` whatever `result`
 * returns for one key, handed to `render`, `card`, `meta` and `name`.
 * Functions are methods so a project's typed config fits LookupData.
 */
export type LookupRemote<Raw = unknown, Result = unknown> = {
  /** Env var holding the base URL (https://… or file:///…), e.g. "STREET_TICKER_DATA_URL". */
  env: string
  /** Folder (relative to the repo root) used when the env var is unset: dev and fixtures. */
  localDir?: string
  /** Path of one partition under the base, {part} replaced. Default "{part}.json". */
  file?: string
  /** Query → partition and key → partition (kit/templates/lookup/partition.ts). */
  rules: PartitionRules
  /** Every match entry in a partition: key, display name, aliases (e.g. postcodes). */
  entries(raw: Raw, partition: string): IndexEntry[]
  /** One result from its partition file, or undefined (a 404). */
  result(raw: Raw, key: string): Result | undefined
  /** Name put in the input on a result page. */
  name(result: Result): string
  /** The project's server-rendered result, shown under the input. */
  render(result: Result): ReactNode
  /** The 1200×630 card of one result; `alt` states its finding. */
  card(result: Result): CardSpec
  /** Title and description of one result page, stating its finding. */
  meta(result: Result): { title: string; description: string }
  /**
   * Key pattern of a partition's overview page, e.g. "{part}-district": a
   * result like any other (`result` must answer it). A partition name alone
   * ("M11" + Enter) opens it, and so does an identifier with no exact match,
   * with ?q= so the island can say what was not found.
   */
  overview?: string
  /** The input's autocomplete token, e.g. "postal-code". Default "off". */
  autoComplete?: string
  /** Keys prerendered at build (e.g. the leaderboard); every other key renders on demand. */
  prerender?(): string[] | Promise<string[]>
  text?: RemoteText
}

/** Types a project's remote config and erases its generics for LookupData. */
export function remoteLookup<Raw, Result>(remote: LookupRemote<Raw, Result>): LookupRemote {
  return remote as unknown as LookupRemote
}

export const REMOTE_TEXT: Required<RemoteText> = {
  noPartition: "No {noun}s with data in {part}. Check the postcode.",
  partition: "{count} {noun}s in {part}. Type the full postcode or a {noun} name.",
  noMatch: "Nothing matched that. Type a full postcode, e.g. E8 1AA.",
  noExact: "No {noun} matches {q} exactly.",
  overviewLink: "See every {noun} in {part}.",
}

/** The base URL, with a trailing slash. Throws when neither `env` nor `localDir` is set. */
export function remoteBase(remote: Pick<LookupRemote, "env" | "localDir">): URL {
  const fromEnv = process.env[remote.env]?.trim()
  if (fromEnv) {
    const u = new URL(fromEnv.endsWith("/") ? fromEnv : `${fromEnv}/`)
    if (!["https:", "http:", "file:"].includes(u.protocol))
      throw new Error(`${remote.env}: expected an https:// or file:// URL`)
    return u
  }
  // Not traced: a localDir read at request time in production must be listed
  // in outputFileTracingIncludes (next.config.ts); otherwise the tracer would
  // pull in the whole repo (raw data included).
  if (remote.localDir) return pathToFileURL(join(/* turbopackIgnore: true */ process.cwd(), remote.localDir) + "/")
  throw new Error(`Set ${remote.env} to the data's base URL (https://… or file:///…)`)
}

const GZIP = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b

function parse(bytes: Uint8Array): unknown {
  // Local folders may hold the same gzip bytes that go to the host; a host
  // that sends them without Content-Encoding is handled the same way.
  const buf = GZIP(bytes) ? gunzipSync(bytes) : Buffer.from(bytes)
  return JSON.parse(buf.toString("utf8"))
}

/** Seconds a fetched partition stays in Next's data cache (and the route/page ISR window). */
export const REMOTE_REVALIDATE = 86400

/**
 * Reads one partition file: undefined when the name is not allowed or the
 * file does not exist (404/403/ENOENT); throws on any other failure, so an
 * outage is a 500 (never cached as "not found").
 */
async function load(remote: LookupRemote, part: string): Promise<unknown | undefined> {
  if (!isPartitionName(part, remote.rules)) return undefined
  const base = remoteBase(remote)
  const rel = (remote.file ?? "{part}.json").replace("{part}", part)
  if (base.protocol === "file:") {
    const root = fileURLToPath(base)
    const path = join(root, ...rel.split("/"))
    const inside = relative(root, path)
    if (!inside || inside.startsWith("..") || isAbsolute(inside)) return undefined
    try {
      return parse(await readFile(path))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined
      throw e
    }
  }
  const url = new URL(rel, base)
  const res = await fetch(url, { next: { revalidate: REMOTE_REVALIDATE } })
  if (res.status === 404 || res.status === 403) return undefined
  if (!res.ok) throw new Error(`${remote.env}: ${url.pathname} HTTP ${res.status}`)
  return parse(new Uint8Array(await res.arrayBuffer()))
}

// Per-process memo: a result page reads its partition for generateMetadata,
// the page and the card. Short TTL, so a dev edit to a local file shows up.
const memo = new Map<string, { at: number; p: Promise<unknown | undefined> }>()
const TTL = 60_000

/** One partition's raw JSON (see `load`), memoised for a minute. */
export function readRemotePartition(remote: LookupRemote, part: string): Promise<unknown | undefined> {
  const id = `${remote.env} ${remote.localDir ?? ""} ${remote.file ?? ""} ${part}`
  const hit = memo.get(id)
  if (hit && Date.now() - hit.at < TTL) return hit.p
  const p = load(remote, part)
  p.catch(() => memo.delete(id))
  memo.set(id, { at: Date.now(), p })
  if (memo.size > 64) memo.delete(memo.keys().next().value!)
  return p
}

/** One result by key, or undefined (malformed key, missing partition, unknown key). */
export async function remoteResult(remote: LookupRemote, key: string): Promise<unknown | undefined> {
  const part = partitionForKey(remote.rules, key)
  if (!part) return undefined
  const raw = await readRemotePartition(remote, part)
  return raw === undefined ? undefined : remote.result(raw, key)
}

const entriesOf = (remote: LookupRemote, raw: unknown, part: string): RemoteEntry[] =>
  remote.entries(raw, part).map((e) => [e.key, e.name, ...(e.aliases ?? [])])

/**
 * GET body for /<base>/data/<partition>: the partition's match entries as
 * JSON, or 404 for a bad or unknown partition. Cached on the CDN.
 */
export async function remotePartitionResponse(remote: LookupRemote, part: string): Promise<Response> {
  const raw = isPartitionName(part, remote.rules) ? await readRemotePartition(remote, part) : undefined
  if (raw === undefined)
    return Response.json(
      { error: "unknown partition" },
      { status: 404, headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } }
    )
  const body: RemotePartition = { v: 1, partition: part, entries: entriesOf(remote, raw, part) }
  return Response.json(body, {
    headers: {
      "Cache-Control": `public, max-age=3600, s-maxage=${REMOTE_REVALIDATE}, stale-while-revalidate=604800`,
    },
  })
}

/**
 * GET handler for <base>/find?q= in remote mode (the JS-off form): the
 * query's partition, then the template matcher over its entries.
 *   identifier (rules.exact) with an exact hit        → 303 <base>/<key>
 *   identifier without one, or the partition alone    → 303 <base>/<overview>?q=… (when `overview` is set)
 *   any other query with a match                      → 303 <base>/<key>
 *   anything else                                     → 303 <base>?q=…#no-match
 * An identifier never falls through to a prefix or typo match: that would
 * open someone else's row as if it were the reader's.
 */
export function remoteFindHandler({ base, remote }: { base: string; remote: LookupRemote }) {
  return async function GET(request: Request) {
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 120)
    const part = partitionForQuery(remote.rules, q)
    const kind = queryKind(remote.rules, q)
    let to: string | undefined
    if (part) {
      const raw = await readRemotePartition(remote, part)
      if (raw !== undefined) {
        const hit = best(compileIndex(remote.entries(raw, part)), q)
        const overview = remote.overview?.replace("{part}", part)
        if (hit && isResultKey(hit.key) && (kind === "free" || hit.tier === 0)) to = `${base}/${hit.key}`
        else if (overview && kind !== "free" && isResultKey(overview))
          to = `${base}/${overview}${kind === "exact" ? `?q=${encodeURIComponent(q)}` : ""}`
      }
    }
    to ??= `${base}${q.trim() ? `?q=${encodeURIComponent(q)}#no-match` : ""}`
    return new Response(null, { status: 303, headers: { Location: to } })
  }
}
