import type { Metadata } from "next"
import type { ReactNode } from "react"

import type { LoadedProject } from "@/kit/project/load"
import { SERIES } from "@/kit/project/series"
import { ShellBackRow, ShellEnd, ShellHeader } from "@/kit/project/story-shell"
import type { CardSpec } from "@/kit/project/types"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import { LookupTemplate, type LookupTemplateProps } from "./lookup-template"
import { isResultKey } from "./partition"
import { REMOTE_TEXT, remoteResult, type LookupRemote } from "./remote"
import { RemoteLookupTemplate } from "./remote-template"
import { indexEntries, readPartitionedIndex, readPartitionedRow } from "./server"
import type { IndexEntry, LookupIslandProps, LookupRow } from "./types"

/*
 * Lookup template wired into /trends projects (server only). A project with
 * template "lookup" names a data module in project.json `lookup.data`
 * (kit/project/types.ts LookupSpec); its default export is a LookupData.
 * The routes under app/(trends)/trends/[slug] use the helpers below:
 *   /trends/<slug>            LookupProjectPage, no result
 *   /trends/<slug>/<key>      LookupProjectPage with that row, lookupMetadata
 *   /trends/<slug>/<key>/card lookupCard → SocialCardImage
 *   /trends/<slug>/find       lookupFindHandler over lookupEntries
 *
 * Remote mode (LookupData.remote, kit/templates/lookup/remote.ts): rows live
 * in partition files on a data host, result pages render on demand (cached),
 * the project renders its own result, and the browser reads partitions from
 *   /trends/<slug>/data/<partition>   remotePartitionResponse (CDN-cached)
 * The demos at /kit/templates/lookup[/partitioned|/remote] stay separate.
 */

/** Inline or partitioned rows (small and medium data): the template draws the result card. */
export type LookupLocalData = {
  /**
   * Inline rows (small data), or a partitioned index and file pattern under
   * public/, e.g. { index: "/kit-data/lookup/rent-index.json", partition:
   * "/kit-data/lookup/rent/{part}.json" }.
   */
  rows?: LookupRow[]
  partitioned?: { index: string; partition: string }
  format: LookupIslandProps["format"]
  median: LookupIslandProps["median"]
  text: LookupIslandProps["text"]
  /** The context chart under the result (rows need `key`). */
  chart: LookupTemplateProps["chart"]
  /** The 1200×630 card for one result; `alt` states its finding. */
  card: (row: LookupRow) => CardSpec
  /** Title and description of one result page, stating its finding. */
  meta: (row: LookupRow) => { title: string; description: string }
  remote?: undefined
}

/**
 * Remote rows (big data, e.g. street-ticker): see LookupRemote in ./remote. Make
 * `remote` with remoteLookup<Raw, Result>({ ... }) so its functions are typed.
 */
export type LookupRemoteData = {
  remote: LookupRemote
  /** Under the result on every page, e.g. a leaderboard ChartFrame. */
  context?: ReactNode
  rows?: undefined
  partitioned?: undefined
}

export type LookupData = LookupLocalData | LookupRemoteData

export type LookupModule = { default: LookupData }

/** Keys reserved by sibling routes under /trends/<slug>. */
export const RESERVED_KEYS = new Set(["card", "find", "data"])

const SITE = "https://keymetrics.world"
const base = (p: Pick<LoadedProject, "slug">) => `/trends/${p.slug}`

function check(data: LookupData, p: LoadedProject) {
  if ([data.rows, data.partitioned, data.remote].filter(Boolean).length !== 1)
    throw new Error(`projects/${p.dir}/${p.lookup?.data}: set exactly one of rows, partitioned or remote`)
}

/**
 * The result keys prerendered at build, checked against the reserved names:
 * every key for inline and partitioned data; for remote data only
 * `remote.prerender()` (the rest render on demand).
 */
export async function lookupKeys(data: LookupData, p: LoadedProject): Promise<string[]> {
  check(data, p)
  const keys = data.remote
    ? ((await data.remote.prerender?.()) ?? [])
    : data.rows
      ? data.rows.map((r) => r.key)
      : (await readPartitionedIndex(data.partitioned!.index)).entries.map(([k]) => k)
  const bad = keys.filter((k) => RESERVED_KEYS.has(k) || (data.remote && !isResultKey(k)))
  if (bad.length)
    throw new Error(`projects/${p.dir}: lookup keys ${bad.join(", ")} are reserved (card, find, data) or malformed`)
  return keys
}

/** One row by key, from the inline rows or its partition file (local data only). */
export async function lookupRow(data: LookupData, key: string): Promise<LookupRow | undefined> {
  if (data.remote) return undefined
  if (data.rows) return data.rows.find((r) => r.key === key)
  return readPartitionedRow(data.partitioned!.index, data.partitioned!.partition, key)
}

/** Matcher entries for the JS-off /find handler (local data only; remote uses remoteFindHandler). */
export async function lookupEntries(data: LookupData): Promise<IndexEntry[]> {
  if (data.remote) return []
  if (data.rows) return data.rows.map((r) => ({ key: r.key, name: r.name, aliases: r.aliases }))
  return indexEntries(await readPartitionedIndex(data.partitioned!.index))
}

/** A result for /trends/<slug>/<key>: a local row, or a remote project's result. Undefined → 404. */
export type LookupHit = { kind: "row"; row: LookupRow } | { kind: "remote"; key: string; result: unknown }

export async function lookupHit(data: LookupData, key: string): Promise<LookupHit | undefined> {
  if (RESERVED_KEYS.has(key)) return undefined
  if (data.remote) {
    const result = await remoteResult(data.remote, key)
    return result === undefined ? undefined : { kind: "remote", key, result }
  }
  const row = await lookupRow(data, key)
  return row ? { kind: "row", row } : undefined
}

/** The 1200×630 card of one result. */
export function lookupCard(data: LookupData, hit: LookupHit): CardSpec {
  return hit.kind === "remote" ? data.remote!.card(hit.result) : (data as LookupLocalData).card(hit.row)
}

/** Metadata for /trends/<slug>/<key>: its own title, description, canonical and card. */
export function lookupMetadata(p: LoadedProject, data: LookupData, hit: LookupHit | LookupRow): Metadata {
  const h: LookupHit = "kind" in hit ? hit : { kind: "row", row: hit }
  const key = h.kind === "row" ? h.row.key : h.key
  const { title, description } =
    h.kind === "remote" ? data.remote!.meta(h.result) : (data as LookupLocalData).meta(h.row)
  const url = `${SITE}${base(p)}/${key}`
  const image = { url: `${base(p)}/${key}/card`, width: 1200, height: 630, alt: lookupCard(data, h).alt }
  return {
    title: `${title} · ${SERIES}`,
    description,
    alternates: { canonical: url },
    robots: p.status === "draft" ? { index: false, follow: false } : undefined,
    openGraph: { type: "article", url, title, description, siteName: "keymetrics.world", images: [image] },
    twitter: { card: "summary_large_image", title, description, creator: "@0xKofi", images: [image] },
  }
}

export async function LookupProjectPage({
  project: p,
  data,
  row,
  hit,
  methodology,
  children,
}: {
  project: LoadedProject
  data: LookupData
  /** A local row (inline or partitioned data). */
  row?: LookupRow
  /** Or any result, from lookupHit. */
  hit?: LookupHit
  /** From story.tsx `methodology()`, for the Methodology dialog. */
  methodology?: MethodologyParts
  /** Landing page only: what sits under the tool (story.tsx default). */
  children?: ReactNode
}) {
  check(data, p)
  const spec = p.lookup!
  // The one-thing shell (kit/project/story-shell.tsx). The landing page
  // leads with the headline and description, the tool's question an h2 under
  // them; a result page is the tool and its result, the question its h1.
  const isResult = Boolean(row || hit)
  const head = isResult ? (
    <>
      <ShellBackRow project={p} />
      <p className="k-kicker k-lt-kicker">{p.topic}</p>
    </>
  ) : (
    <>
      <ShellBackRow project={p} />
      <ShellHeader project={p} />
    </>
  )
  const end = <ShellEnd project={p} methodology={methodology} />
  const questionTag = isResult ? "h1" : "h2"
  if (data.remote) {
    const remote = data.remote
    const result = hit?.kind === "remote" ? hit.result : undefined
    return (
      <RemoteLookupTemplate
        topic={p.topic}
        base={base(p)}
        findAction={`${base(p)}/find`}
        question={spec.question}
        questionTag={questionTag}
        placeholder={spec.placeholder}
        hint={spec.hint}
        noun={spec.noun}
        data={`${base(p)}/data/{part}`}
        rules={remote.rules}
        text={{ ...REMOTE_TEXT, ...remote.text }}
        initial={hit?.kind === "remote" ? { key: hit.key, name: remote.name(result) } : undefined}
        overview={remote.overview ? `${base(p)}/${remote.overview}` : undefined}
        autoComplete={remote.autoComplete}
        result={result === undefined ? undefined : remote.render(result)}
        context={isResult ? undefined : data.context}
        sources={p.sources.map((s) => ({ ...s }))}
        methods={p.methods}
        head={head}
        end={end}
      >
        {isResult ? null : children}
      </RemoteLookupTemplate>
    )
  }
  const local = data as LookupLocalData
  if (!row && hit?.kind === "row") row = hit.row
  const total = local.rows
    ? local.rows.length
    : (await readPartitionedIndex(local.partitioned!.index)).total
  return (
    <LookupTemplate
      topic={p.topic}
      base={base(p)}
      site={SITE}
      findAction={`${base(p)}/find`}
      question={spec.question}
      questionTag={questionTag}
      placeholder={spec.placeholder}
      hint={spec.hint}
      noun={spec.noun}
      format={local.format}
      median={local.median}
      text={local.text}
      resolve={
        local.rows
          ? { mode: "inline", rows: local.rows }
          : { mode: "partitioned", ...local.partitioned!, total }
      }
      chartId={`lookup-${p.slug}`}
      initial={row}
      card={`${base(p)}/{key}/card`}
      chart={local.chart}
      sources={p.sources.map((s) => ({ ...s }))}
      methods={p.methods}
      head={head}
      end={end}
    >
      {isResult ? null : children}
    </LookupTemplate>
  )
}
