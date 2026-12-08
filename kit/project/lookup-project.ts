import { getProject, getProjects, type LoadedProject } from "@/kit/project/load"
import { lookupRegistry } from "@/kit/project/registry"
import { lookupKeys, type LookupData } from "@/kit/templates/lookup/project"

/** A visible lookup project and its data module, or undefined. Server only. */
export async function getLookupProject(
  slug: string
): Promise<{ project: LoadedProject; data: LookupData } | undefined> {
  const project = getProject(slug)
  if (!project || project.template !== "lookup") return undefined
  const load = lookupRegistry[project.slug]
  if (!load)
    throw new Error(`projects/${project.dir}: lookup.data is not in kit/project/registry.ts; run node kit/project/gen-registry.mjs`)
  return { project, data: (await load()).default }
}

/** Every { slug, key } of every visible lookup project, for generateStaticParams. */
export async function lookupStaticParams(): Promise<{ slug: string; key: string }[]> {
  const out: { slug: string; key: string }[] = []
  for (const p of getProjects()) {
    if (p.template !== "lookup") continue
    const lp = await getLookupProject(p.slug)
    if (!lp) continue
    for (const key of await lookupKeys(lp.data, lp.project)) out.push({ slug: p.slug, key })
  }
  return out
}
