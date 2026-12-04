import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { getLookupProject, lookupStaticParams } from "@/kit/project/lookup-project"
import { storyRegistry } from "@/kit/project/registry"
import { LookupProjectPage, lookupHit, lookupMetadata } from "@/kit/templates/lookup/project"

// Template "lookup": result pages. Inline and partitioned data prerender
// every key; remote data prerenders only the project's `prerender()` keys,
// and any other key renders on its first request and is then cached (ISR,
// refreshed at most once a day). A key with no result is a 404.
export const dynamicParams = true
export const revalidate = 86400

export function generateStaticParams() {
  return lookupStaticParams()
}

type Params = { params: Promise<{ slug: string; key: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const hit = lp && (await lookupHit(lp.data, key))
  return lp && hit ? lookupMetadata(lp.project, lp.data, hit) : {}
}

export default async function LookupResultPage({ params }: Params) {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const hit = lp && (await lookupHit(lp.data, key))
  if (!lp || !hit) notFound()
  const Body = (await storyRegistry[slug]?.())?.default
  return (
    <LookupProjectPage project={lp.project} data={lp.data} hit={hit}>
      {Body ? <Body project={lp.project} resultKey={key} /> : null}
    </LookupProjectPage>
  )
}
