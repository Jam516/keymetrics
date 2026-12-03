import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { getLookupProject, lookupStaticParams } from "@/kit/project/lookup-project"
import { storyRegistry } from "@/kit/project/registry"
import { LookupProjectPage, lookupMetadata, lookupRow } from "@/kit/templates/lookup/project"

// Template "lookup": one prerendered page per result key; anything else 404s.
export const dynamicParams = false

export function generateStaticParams() {
  return lookupStaticParams()
}

type Params = { params: Promise<{ slug: string; key: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const row = lp && (await lookupRow(lp.data, key))
  return lp && row ? lookupMetadata(lp.project, lp.data, row) : {}
}

export default async function LookupResultPage({ params }: Params) {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const row = lp && (await lookupRow(lp.data, key))
  if (!lp || !row) notFound()
  const Body = (await storyRegistry[slug]?.())?.default
  return (
    <LookupProjectPage project={lp.project} data={lp.data} row={row}>
      {Body ? <Body project={lp.project} /> : null}
    </LookupProjectPage>
  )
}
