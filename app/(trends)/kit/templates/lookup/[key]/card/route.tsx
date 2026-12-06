import { ImageResponse } from "next/og"

import { ogFonts, SocialCardImage } from "@/kit/share/og"
import { rentCard } from "@/kit/share/rent-share"

import { rentKeys } from "../../demo"

/*
 * The per-result social card, 1200×630, at /kit/templates/lookup/<key>/card,
 * prerendered for every key. The result page's generateMetadata sets it as
 * og:image and twitter:image with that result's own alt text, and the island
 * shows and downloads the same file.
 *
 * Why a route handler and not an opengraph-image file: under a dynamic
 * segment Next 16 serves opengraph-image at a hashed path
 * (…/opengraph-image-18b4je), which the client can't predict when the
 * reader types a new result, and its alt must be one static string.
 */
export const dynamicParams = false

export function generateStaticParams() {
  return rentKeys.map((key) => ({ key }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const card = rentCard(key)
  if (!card) return new Response("Not found", { status: 404 })
  return new ImageResponse(<SocialCardImage {...card} />, {
    width: 1200,
    height: 630,
    fonts: await ogFonts(),
  })
}
