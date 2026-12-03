import { ImageResponse } from "next/og"

import { getProject, getProjects } from "@/kit/project/load"
import { ogFonts, skinOgAccent, SocialCardImage } from "@/kit/share/og"

/*
 * Shared body of app/(twenty)/20/[slug]/opengraph-image.tsx and
 * twitter-image.tsx: the project's 1200×630 card (project.card), drawn by the
 * kit's renderer in the project's skin accent, prerendered for every visible
 * project at build time.
 */

export const cardSize = { width: 1200, height: 630 }

export function cardStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }))
}

/*
 * og:image:alt has to be one static string per file: generateImageMetadata
 * would allow a per-project alt (card.alt), but Next 16 then can't prerender
 * the image under a dynamic segment (its generated generateStaticParams never
 * receives the slug), so the PNGs would render on request. Static wins; the
 * page's description carries the finding. card.alt is used for the hub
 * thumbnails' <img alt>.
 */
export const cardAlt =
  "Social card from 20 Days, 20 Data Stories on keymetrics.world: the story's headline number, the values it compares, and the source."

export async function cardImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) return new Response("Not found", { status: 404 })
  const { alt: _alt, ...card } = p.card
  void _alt
  return new ImageResponse(
    <SocialCardImage day={p.day} {...card} accent={skinOgAccent[p.skin]} />,
    { ...cardSize, fonts: await ogFonts() }
  )
}
