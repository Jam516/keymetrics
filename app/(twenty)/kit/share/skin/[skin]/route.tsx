import { ImageResponse } from "next/og"

import { ogFonts, skinOgAccent, SocialCardImage } from "@/kit/share/og"
import { rentCard } from "@/kit/share/rent-share"
import { skinDay, skins, type SkinId } from "@/kit/skins"

// The same social card in each skin's accent (and Textile's woven bar), at
// /kit/share/skin/<skin>, prerendered for all five. For checking skins on the
// share PNG; projects use /20/<slug>/card.
export const dynamicParams = false

export function generateStaticParams() {
  return Object.keys(skins).map((skin) => ({ skin }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ skin: string }> }) {
  const { skin } = await params
  if (!(skin in skins)) return new Response("Not found", { status: 404 })
  const id = skin as SkinId
  const { day: _day, name: _name, post: _post, alt: _alt, ...card } = rentCard("kensington-and-chelsea")!
  void [_day, _name, _post, _alt]
  return new ImageResponse(
    <SocialCardImage {...card} day={skinDay[id]} accent={skinOgAccent[id]} />,
    { width: 1200, height: 630, fonts: await ogFonts() }
  )
}
