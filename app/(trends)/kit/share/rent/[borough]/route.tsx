import { ImageResponse } from "next/og"

import { ogFonts, SocialCardImage } from "@/kit/share/og"
import { rentBoroughs, rentCard } from "@/kit/share/rent-share"

// One 1200×630 PNG per borough, all prerendered at build time. Unknown slugs 404.
export const dynamicParams = false

export function generateStaticParams() {
  return rentBoroughs.map((b) => ({ borough: b.slug }))
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ borough: string }> }
) {
  const { borough } = await params
  const card = rentCard(borough)
  if (!card) return new Response("Not found", { status: 404 })
  return new ImageResponse(<SocialCardImage {...card} />, {
    width: 1200,
    height: 630,
    fonts: await ogFonts(),
  })
}
