import type { Metadata } from "next"
import type { ReactNode } from "react"

import type { LoadedProject } from "@/kit/project/load"
import type { CardSpec } from "@/kit/project/types"
import { PrevNext } from "@/kit/story/prev-next"
import { getPrevNext } from "@/kit/project/load"

import { LookupTemplate, type LookupTemplateProps } from "./lookup-template"
import { indexEntries, readPartitionedIndex, readPartitionedRow } from "./server"
import type { IndexEntry, LookupIslandProps, LookupRow } from "./types"

import "@/kit/project/shell.css"

/*
 * Lookup template wired into /20 projects (server only). A project with
 * template "lookup" names a data module in project.json `lookup.data`
 * (kit/project/types.ts LookupSpec); its default export is a LookupData.
 * The routes under app/(twenty)/20/[slug] use the helpers below:
 *   /20/<slug>            LookupProjectPage, no result
 *   /20/<slug>/<key>      LookupProjectPage with that row, lookupMetadata
 *   /20/<slug>/<key>/card lookupCard → SocialCardImage in the project's skin
 *   /20/<slug>/find       lookupFindHandler over lookupEntries
 * The demo at /kit/templates/lookup stays separate.
 */

export type LookupData = {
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
}

export type LookupModule = { default: LookupData }

/** Keys reserved by sibling routes under /20/<slug>. */
export const RESERVED_KEYS = new Set(["card", "find"])

const SITE = "https://keymetrics.world"
const base = (p: Pick<LoadedProject, "slug">) => `/20/${p.slug}`

function check(data: LookupData, p: LoadedProject) {
  if (!data.rows === !data.partitioned)
    throw new Error(`projects/${p.dir}/${p.lookup?.data}: set exactly one of rows or partitioned`)
}

/** Every result key (prerendered), checked against the reserved names. */
export async function lookupKeys(data: LookupData, p: LoadedProject): Promise<string[]> {
  check(data, p)
  const keys = data.rows
    ? data.rows.map((r) => r.key)
    : (await readPartitionedIndex(data.partitioned!.index)).entries.map(([k]) => k)
  const bad = keys.filter((k) => RESERVED_KEYS.has(k))
  if (bad.length) throw new Error(`projects/${p.dir}: lookup keys ${bad.join(", ")} are reserved (card, find)`)
  return keys
}

/** One row by key, from the inline rows or its partition file. */
export async function lookupRow(data: LookupData, key: string): Promise<LookupRow | undefined> {
  if (data.rows) return data.rows.find((r) => r.key === key)
  return readPartitionedRow(data.partitioned!.index, data.partitioned!.partition, key)
}

/** Matcher entries for the JS-off /find handler. */
export async function lookupEntries(data: LookupData): Promise<IndexEntry[]> {
  if (data.rows) return data.rows.map((r) => ({ key: r.key, name: r.name, aliases: r.aliases }))
  return indexEntries(await readPartitionedIndex(data.partitioned!.index))
}

/** Metadata for /20/<slug>/<key>: its own title, description, canonical and card. */
export function lookupMetadata(p: LoadedProject, data: LookupData, row: LookupRow): Metadata {
  const { title, description } = data.meta(row)
  const url = `${SITE}${base(p)}/${row.key}`
  const image = { url: `${base(p)}/${row.key}/card`, width: 1200, height: 630, alt: data.card(row).alt }
  return {
    title: `${title} · 20 Days, 20 Data Stories`,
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
  children,
}: {
  project: LoadedProject
  data: LookupData
  row?: LookupRow
  children?: ReactNode
}) {
  check(data, p)
  const spec = p.lookup!
  const total = data.rows
    ? data.rows.length
    : (await readPartitionedIndex(data.partitioned!.index)).total
  const { prev, next } = getPrevNext(p.day)
  return (
    <LookupTemplate
      day={p.day}
      topic={p.topic}
      skin={p.skin}
      base={base(p)}
      site={SITE}
      findAction={`${base(p)}/find`}
      question={spec.question}
      placeholder={spec.placeholder}
      hint={spec.hint}
      noun={spec.noun}
      format={data.format}
      median={data.median}
      text={data.text}
      resolve={
        data.rows
          ? { mode: "inline", rows: data.rows }
          : { mode: "partitioned", ...data.partitioned!, total }
      }
      chartId={`lookup-${p.slug}`}
      initial={row}
      card={`${base(p)}/{key}/card`}
      chart={data.chart}
      sources={p.sources.map((s) => ({ ...s }))}
      methods={p.methods}
      build={{
        tools: p.tools ?? [],
        cost: p.cost,
        code: {
          href: p.code ?? `https://github.com/Jam516/keymetrics/tree/master/projects/${p.dir}`,
          label: p.code ? undefined : `projects/${p.dir} on GitHub`,
        },
      }}
      footer={<PrevNext prev={prev} next={next} />}
      series={
        <nav className="k-shell-series" aria-label="Series">
          {/* A plain link, like StoryShell's: no client navigation code. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/20">20 Days, 20 Data Stories</a>
        </nav>
      }
    >
      {children}
    </LookupTemplate>
  )
}
