import { getLookupProject } from "@/kit/project/lookup-project"
import { lookupEntries } from "@/kit/templates/lookup/project"
import { lookupFindHandler } from "@/kit/templates/lookup/server"

/*
 * Template "lookup": the JS-off form target, /20/<slug>/find?q=hakney → 303
 * /20/<slug>/hackney (the same matcher as the island). Runs on request; one
 * handler per project, built on first use.
 */
const handlers = new Map<string, (request: Request) => Promise<Response>>()

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  let handler = handlers.get(slug)
  if (!handler) {
    const lp = await getLookupProject(slug)
    if (!lp) return new Response("Not found", { status: 404 })
    handler = lookupFindHandler({ base: `/20/${slug}`, entries: () => lookupEntries(lp.data) })
    handlers.set(slug, handler)
  }
  return handler(request)
}
