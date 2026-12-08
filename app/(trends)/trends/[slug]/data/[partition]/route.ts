import { getLookupProject } from "@/kit/project/lookup-project"
import { remotePartitionResponse } from "@/kit/templates/lookup/remote"

/*
 * Template "lookup", remote data: /trends/<slug>/data/<partition> is the only
 * way the browser reads a partition (same origin, so no CORS, and the data
 * host is shielded by the CDN). It reads <base URL>/<file> on the server and
 * answers the partition's match entries as JSON; a malformed or unknown
 * partition (or a project without remote data) is a 404. Rendered on the
 * first request for each partition, then cached (ISR, refreshed at most
 * once a day) with Cache-Control for the CDN.
 */
export const dynamic = "force-static"
export const dynamicParams = true
export const revalidate = 86400

// Nothing prerendered: an empty list lets every partition render on demand.
export function generateStaticParams() {
  return []
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; partition: string }> }
) {
  const { slug, partition } = await params
  const lp = await getLookupProject(slug)
  if (!lp?.data.remote) return Response.json({ error: "not found" }, { status: 404 })
  return remotePartitionResponse(lp.data.remote, partition)
}
