import { ImageResponse } from "next/og"

import { getProject, getProjects, type LoadedProject } from "@/kit/project/load"
import type { CardSpec } from "@/kit/project/types"
import { cardFormats, ogFonts, skinOgAccent, SocialCardImage, type CardFormat } from "@/kit/share/og"

/*
 * The project's 1200×630 card (project.card), drawn by the kit's renderer in
 * the project's skin accent, served by app/(twenty)/20/[slug]/card/route.tsx
 * and prerendered for every visible project at build time. The page's
 * generateMetadata sets it as og:image and twitter:image with alt = card.alt
 * (a route handler, not an opengraph-image file: file-based metadata would
 * override generateMetadata and carry one static alt for every project).
 * Lookup result cards (/20/<slug>/<key>/card) use renderCard too.
 *
 * Two more sizes for pnpm assets, from the same CardSpec, each laid out for
 * its aspect (kit/share/og.tsx SocialCardImage `format`):
 *   /20/<slug>/card/hero      1600×900, X's large summary image
 *   /20/<slug>/card/portrait  1080×1350 (4:5), takes more of a phone feed
 */

export const cardSize = { width: 1200, height: 630 }

export function cardStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }))
}

/** One CardSpec as a PNG in the project's day and skin. */
export async function renderCard(p: LoadedProject, spec: CardSpec, format: CardFormat = "og") {
  const { alt: _alt, ...card } = spec
  void _alt
  return new ImageResponse(
    <SocialCardImage day={p.day} {...card} accent={skinOgAccent[p.skin]} format={format} />,
    { ...cardFormats[format], fonts: await ogFonts() }
  )
}

/** GET handler body for /20/<slug>/card, /card/hero and /card/portrait. */
export async function cardImage({ params }: { params: Promise<{ slug: string }> }, format: CardFormat = "og") {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) return new Response("Not found", { status: 404 })
  return renderCard(p, p.card, format)
}
