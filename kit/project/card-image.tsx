import { ImageResponse } from "next/og"
import type { ReactNode } from "react"

import { getProject, getProjects, type LoadedProject } from "@/kit/project/load"
import { cardRegistry } from "@/kit/project/registry"
import type { CardVisualProps } from "@/kit/project/story"
import type { CardSpec } from "@/kit/project/types"
import { ink } from "@/kit/share/card-fit"
import { CardFrame, frameFonts, frameSizes, visualBox, type FrameFormat } from "@/kit/share/card-frame"
import { DefaultCardVisual } from "@/kit/share/card-visual"
import { cardFormats, ogFonts, SocialCardImage, type CardFormat } from "@/kit/share/og"

/*
 * The project's social cards, served by app/(twenty)/20/[slug]/card/route.tsx
 * (1200×630, og:image and twitter:image with alt = card.alt), /card/hero
 * (1600×900, X's large summary image) and /card/portrait (1080×1350, 4:5
 * feed), prerendered for every visible project; pnpm assets saves them as
 * assets/og.png, hero.png and portrait.png. One design for all three: the
 * kit's frame (kit/share/card-frame.tsx) around the project's own visual
 * (its card.tsx, kit/project/story.ts CardModule; else the kit default).
 * The hub's card (/20/card) puts every story's visual in a tile.
 *
 * (A route handler, not an opengraph-image file: file-based metadata would
 * override generateMetadata and carry one static alt for every project.)
 *
 * Lookup result cards (/20/<slug>/<key>/card) still use the number card,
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
    <CardFrame format={format} day={p.day} title={p.title}>
      <Visual project={p} width={box.width} height={box.height} format={format} />
    </CardFrame>,
    { ...frameSizes[format], fonts: await frameFonts() }
  )
}

/** GET handler body for /20/<slug>/card, /card/hero and /card/portrait. */
export async function cardImage({ params }: { params: Promise<{ slug: string }> }, format: FrameFormat = "og") {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) return new Response("Not found", { status: 404 })
  return renderProjectCard(p, format)
}

/**
 * The hub's card (/20/card): the 20 days as tiles, two rows of ten, each
 * visible story's visual in its day's tile and the days to come as empty
 * panels; titled with the series name. Day 0 (the kit's examples) is left
 * out, as on the hub.
 */
export async function renderHubCard(format: FrameFormat = "og") {
  const title = "One data story a day for 20 days, each built on public data"
  const box = visualBox(title, format)
  const byDay = new Map(getProjects().filter((p) => p.day >= 1).map((p) => [p.day, p]))
  const visuals = new Map<number, Visual>()
  for (const [day, p] of byDay) visuals.set(day, await visualFor(p))
  const cols = format === "portrait" ? 4 : 10
  const rows = 20 / cols
  const gap = Math.round(box.width * 0.012)
  const tileW = Math.floor((box.width - gap * (cols - 1)) / cols)
  const tileH = Math.min(Math.floor((box.height - gap * (rows - 1)) / rows), tileW)
  const pad = Math.round(tileW * 0.1)
  const radius = Math.round(tileW * 0.06)
  return new ImageResponse(
    <CardFrame format={format} title={title}>
      <div style={{ display: "flex", flexWrap: "wrap", gap, width: box.width, height: box.height, alignContent: "center" }}>
        {Array.from({ length: 20 }, (_, i) => {
          const day = i + 1
          const p = byDay.get(day)
          const V = visuals.get(day)
          return (
            <div
              key={day}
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
              {p && V ? (
                <V project={p} width={tileW - 2 * pad} height={tileH - 2 * pad} format="tile" />
              ) : (
                <div style={{ display: "flex", width: "100%", height: Math.max(2, Math.round(tileW * 0.02)), background: ink.rule }} />
              )}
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
  return new ImageResponse(<SocialCardImage day={p.day} {...card} format={format} />, {
    ...cardFormats[format],
    fonts: await ogFonts(),
  })
}
