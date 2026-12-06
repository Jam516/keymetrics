import { getLookupProject } from "@/kit/project/lookup-project"
import { lookupKeys } from "@/kit/templates/lookup/project"

/*
 * /kit/lookup-keys/<slug>: the result keys a lookup project prerenders
 * (lookupKeys, the same list generateStaticParams uses), as JSON. pnpm check
 * renders /trends/<slug>/<key> for each one and scans it for unclaimed numbers
 * (kit/cli/check.mjs renderPages). Keys are public anyway: each one is a
 * prerendered page. 404 for anything that is not a visible lookup project.
 */
export const dynamic = "force-dynamic"

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const lp = await getLookupProject(slug)
  if (!lp) return new Response("Not found", { status: 404 })
  return Response.json({ slug, keys: await lookupKeys(lp.data, lp.project) })
}
