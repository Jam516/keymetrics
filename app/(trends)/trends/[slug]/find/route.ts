import { getLookupProject } from "@/kit/project/lookup-project"
import { lookupEntries } from "@/kit/templates/lookup/project"
import { remoteFindHandler } from "@/kit/templates/lookup/remote"
import { lookupFindHandler } from "@/kit/templates/lookup/server"

/*
 * Template "lookup": the JS-off form target, /trends/<slug>/find?q=hakney → 303
 * /trends/<slug>/hackney (the same matcher as the island). Remote data: the
 * query's partition is read and matched (remoteFindHandler). Runs on
 * request; one handler per project, built on first use.
 */
const handlers = new Map<string, (request: Request) => Promise<Response>>()

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  let handler = handlers.get(slug)
  if (!handler) {
    const lp = await getLookupProject(slug)
    if (!lp) return new Response("Not found", { status: 404 })
    const base = `/trends/${slug}`
    handler = lp.data.remote
      ? remoteFindHandler({ base, remote: lp.data.remote })
      : lookupFindHandler({ base, entries: () => lookupEntries(lp.data) })
    handlers.set(slug, handler)
  }
  return handler(request)
}
