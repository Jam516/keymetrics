import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { cardImageHref, getProject, getProjects, projectHref } from "@/kit/project/load"
import { getLookupProject } from "@/kit/project/lookup-project"
import { storyRegistry } from "@/kit/project/registry"
import { StoryShell } from "@/kit/project/story-shell"
import { ChartStory } from "@/kit/templates/chart-story/chart-story"
import { LookupProjectPage } from "@/kit/templates/lookup/project"

const SITE = "https://keymetrics.world"

// Only the visible projects exist; anything else (including a draft in
// production) is a 404.
export const dynamicParams = false

export function generateStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) return {}
  const url = `${SITE}${projectHref(p)}`
  const title = `${p.title} · 20 Days, 20 Data Stories`
  // The prerendered card route (static), with this project's own alt text.
  const image = { url: cardImageHref(p), width: 1200, height: 630, alt: p.card.alt }
  return {
    title,
    description: p.hook,
    alternates: { canonical: url },
    // Drafts render on previews; keep them out of search either way.
    robots: p.status === "draft" ? { index: false, follow: false } : undefined,
    authors: [{ name: "Kofi Kufuor", url: "https://x.com/0xKofi" }],
    openGraph: {
      type: "article",
      url,
      title: p.title,
      description: p.hook,
      siteName: "keymetrics.world",
      ...(p.published ? { publishedTime: p.published } : {}),
      ...(p.updated ? { modifiedTime: p.updated } : {}),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: p.title,
      description: p.hook,
      creator: "@0xKofi",
      images: [image],
    },
  }
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const project = getProject(slug)
  if (!project) notFound()
  const load = storyRegistry[project.slug]
  if (!load)
    throw new Error(`projects/${project.dir}: not in kit/project/registry.ts; run node kit/project/gen-registry.mjs`)
  const story = await load()
  const methodology = story.methodology?.({ project })

  if (project.template === "chart-story") {
    if (!story.chartStory)
      throw new Error(`projects/${project.dir}/story.tsx: template "chart-story" needs an exported chartStory({ project }) function`)
    return <ChartStory project={project} parts={story.chartStory({ project })} methodology={methodology} />
  }

  if (project.template === "lookup") {
    const lp = await getLookupProject(project.slug)
    if (!lp) notFound()
    const Body = story.default
    return (
      <LookupProjectPage project={lp.project} data={lp.data} methodology={methodology}>
        {Body ? <Body project={project} /> : null}
      </LookupProjectPage>
    )
  }

  if (!story.default)
    throw new Error(`projects/${project.dir}/story.tsx: needs a default-exported story component`)
  const Body = story.default
  return (
    <StoryShell project={project} methodology={methodology}>
      <Body project={project} />
    </StoryShell>
  )
}
