import { ImageResponse } from "next/og"
import type { ReactNode } from "react"

import { getProject, getProjects, getTrends, type LoadedProject } from "@/kit/project/load"
import { cardRegistry } from "@/kit/project/registry"
import { SERIES_TAGLINE } from "@/kit/project/series"
import type { CardVisualProps } from "@/kit/project/story"
import type { CardSpec } from "@/kit/project/types"
import { ink } from "@/kit/share/card-fit"
import { CardFrame, frameFonts, frameSizes, visualBox, type FrameFormat } from "@/kit/share/card-frame"
import { DefaultCardVisual } from "@/kit/share/card-visual"
import { cardFormats, ogFonts, SocialCardImage, type CardFormat } from "@/kit/share/og"

/*
 * The project's social cards, served by app/(trends)/trends/[slug]/card/route.tsx
 * (1200×630, og:image and twitter:image with alt = card.alt), /card/hero
 * (1600×900, X's large summary image) and /card/portrait (1080×1350, 4:5
 * feed), prerendered for every visible project; pnpm assets saves them as
 * assets/og.png, hero.png and portrait.png. One design for all three: the
 * kit's frame (kit/share/card-frame.tsx) around the project's own visual
 * (its card.tsx, kit/project/story.ts CardModule; else the kit default).
 * The hub's card (/trends/card) puts the newest trends' visuals in tiles.
 *
 * (A route handler, not an opengraph-image file: file-based metadata would
 * override generateMetadata and carry one static alt for every project.)
 *
 * Lookup result cards (/trends/<slug>/<key>/card) still use the number card,
 * renderCard below (kit/share/og.tsx SocialCardImage).
 */

export const cardSize = { width: 1200, height: 630 }

export function cardStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }))
}

type Visual = (props: CardVisualProps) => ReactNode

async function visualFor(p: LoadedProject): Promise<Visual> {
  const load = cardRegistry[p.slug]
  return load ? (await load()).default : DefaultCardVisual
}

/** The project's card in one of the three sizes. */
export async function renderProjectCard(p: LoadedProject, format: FrameFormat = "og") {
  const Visual = await visualFor(p)
  const box = visualBox(p.title, format)
  return new ImageResponse(
    <CardFrame format={format} date={p.published} title={p.title}>
      <Visual project={p} width={box.width} height={box.height} format={format} />
    </CardFrame>,
    { ...frameSizes[format], fonts: await frameFonts() }
  )
}

/** GET handler body for /trends/<slug>/card, /card/hero and /card/portrait. */
export async function cardImage({ params }: { params: Promise<{ slug: string }> }, format: FrameFormat = "og") {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) return new Response("Not found", { status: 404 })
  return renderProjectCard(p, format)
}

/** At most this many trends on the hub's card (the newest). */
const HUB_TILES = 8

/**
 * The hub's card (/trends/card): the newest trends' own visuals as tiles,
 * newest first, one row of up to four (two rows when there are more, up to
 * eight), titled with the series line. Trends are not a fixed set, so there
 * are no empty slots. The kit's examples are left out, as on the hub.
 */
export async function renderHubCard(format: FrameFormat = "og") {
  const title = SERIES_TAGLINE.replace(/, with the sources and code behind it\.$/, "")
  const box = visualBox(title, format)
  const trends = getTrends().slice(0, HUB_TILES)
  const visuals = await Promise.all(trends.map(visualFor))
  const perRow = format === "portrait" ? 2 : 4
  const cols = Math.max(1, Math.min(perRow, trends.length))
  const rows = Math.max(1, Math.ceil(trends.length / cols))
  const gap = Math.round(box.width * 0.02)
  const tileW = Math.floor((box.width - gap * (cols - 1)) / cols)
  const tileH = Math.min(Math.floor((box.height - gap * (rows - 1)) / rows), tileW)
  const pad = Math.round(Math.min(tileW, tileH) * 0.08)
  const radius = Math.round(Math.min(tileW, tileH) * 0.05)
  return new ImageResponse(
    <CardFrame format={format} title={title}>
      <div style={{ display: "flex", flexWrap: "wrap", gap, width: box.width, height: box.height, alignContent: "center" }}>
        {trends.map((p, i) => {
          const V = visuals[i]
          return (
            <div
              key={p.slug}
              style={{
                display: "flex",
                width: tileW,
                height: tileH,
                padding: pad,
                borderRadius: radius,
                background: ink.panel,
                alignItems: "flex-end",
              }}
            >
              <V project={p} width={tileW - 2 * pad} height={tileH - 2 * pad} format="tile" />
            </div>
          )
        })}
      </div>
    </CardFrame>,
    { ...frameSizes[format], fonts: await frameFonts() }
  )
}

/** A lookup result's number card (CardSpec), 1200×630 by default. */
export async function renderCard(p: LoadedProject, spec: CardSpec, format: CardFormat = "og") {
  const { alt: _alt, ...card } = spec
  void _alt
  return new ImageResponse(<SocialCardImage date={p.published} {...card} format={format} />, {
    ...cardFormats[format],
    fonts: await ogFonts(),
  })
}
