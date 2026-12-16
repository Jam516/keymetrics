import { isValidElement, type ReactNode } from "react"

import { NightLights, type NightLightsProps } from "@/kit/maps/night-lights/night-lights"
import { posterFileName } from "@/kit/maps/night-lights/poster"
import { getProjects } from "@/kit/project/load"
import { storyRegistry } from "@/kit/project/registry"

/*
 * Which poster frames to prerender at /trends/<slug>/night/<file>: every
 * <NightLights> a project's story renders (found by walking the element tree
 * its default export returns, through every prop that holds elements, e.g.
 * MapStory's `stage`), and the months of its poster (default: its start).
 * Other pages using NightLights (the kit docs) get theirs on first request.
 */

function find(node: unknown, out: NightLightsProps[], depth = 0) {
  if (depth > 40 || node == null || typeof node !== "object") return
  if (Array.isArray(node)) {
    for (const n of node) find(n, out, depth + 1)
    return
  }
  if (!isValidElement(node)) return
  const props = node.props as Record<string, unknown>
  if (node.type === NightLights) out.push(props as unknown as NightLightsProps)
  for (const v of Object.values(props)) find(v as ReactNode, out, depth + 1)
}

export async function posterStaticParams() {
  const params: { slug: string; file: string }[] = []
  for (const p of getProjects()) {
    const load = storyRegistry[p.slug]
    if (!load) continue
    try {
      const mod = await load()
      const tree = await mod.default?.({ project: p })
      const found: NightLightsProps[] = []
      find(tree, found)
      for (const nl of found) {
        const view = nl.poster?.view ?? nl.start.view
        for (const month of nl.poster?.months ?? [nl.start.month]) {
          const file = posterFileName(nl.base, view, month)
          const slug = nl.base.split("/")[2]
          if (file && slug && !params.some((x) => x.slug === slug && x.file === file)) params.push({ slug, file })
        }
      }
    } catch (e) {
      console.warn(`night-lights posters: ${p.slug}:`, e)
    }
  }
  return params
}
