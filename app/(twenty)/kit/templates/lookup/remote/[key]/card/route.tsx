import { ImageResponse } from "next/og"

import { ogFonts, skinOgAccent, SocialCardImage } from "@/kit/share/og"

import { PRERENDER, streetCard, streetResult } from "../../demo"

// The result's 1200×630 card, cached like the page (on demand, ISR).
export const dynamic = "force-static"
export const dynamicParams = true
export const revalidate = 86400

export function generateStaticParams() {
  return PRERENDER.map((key) => ({ key }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const r = await streetResult(key)
  if (!r) return new Response("Not found", { status: 404 })
  const { alt: _alt, ...card } = streetCard(r)
  void _alt
  return new ImageResponse(<SocialCardImage day={2} {...card} accent={skinOgAccent.terminal} />, {
    width: 1200,
    height: 630,
    fonts: await ogFonts(),
  })
}
