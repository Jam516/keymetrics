import { renderCard } from "@/kit/project/card-image"
import { getLookupProject, lookupStaticParams } from "@/kit/project/lookup-project"
import { lookupRow } from "@/kit/templates/lookup/project"

// Template "lookup": each result's 1200×630 card, prerendered; the result
// page sets it as og:image with that result's alt.
export const dynamicParams = false

export function generateStaticParams() {
  return lookupStaticParams()
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; key: string }> }
) {
  const { slug, key } = await params
  const lp = await getLookupProject(slug)
  const row = lp && (await lookupRow(lp.data, key))
  if (!lp || !row) return new Response("Not found", { status: 404 })
  return renderCard(lp.project, lp.data.card(row))
}
