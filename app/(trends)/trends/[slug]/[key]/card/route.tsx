import { renderCard } from "@/kit/project/card-image"
import { getLookupProject, lookupStaticParams } from "@/kit/project/lookup-project"
import { lookupCard, lookupHit } from "@/kit/templates/lookup/project"

// Template "lookup": each result's 1200×630 card; the result page sets it as
// og:image with that result's alt. Prerendered for the same keys as the
// result pages; any other key (remote data) renders on first request and is
// cached like the page.
export const dynamic = "force-static"
export const dynamicParams = true
export const revalidate = 86400

export function generateStaticParams() {
  return lookupStaticParams()
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; key: string }> }
) {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const hit = lp && (await lookupHit(lp.data, key))
  if (!lp || !hit) return new Response("Not found", { status: 404 })
  return renderCard(lp.project, lookupCard(lp.data, hit))
}
