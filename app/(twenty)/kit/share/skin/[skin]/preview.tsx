import { ImageResponse } from "next/og"

import { cardFormats, ogFonts, skinOgAccent, SocialCardImage, type CardFormat } from "@/kit/share/og"
import { rentCard } from "@/kit/share/rent-share"
import { skinDay, skins, type SkinId } from "@/kit/skins"

// Shared by the three skin preview routes (route.tsx, hero/, portrait/): the
// Kensington and Chelsea rent card in one skin and one size.

export const skinParams = () => Object.keys(skins).map((skin) => ({ skin }))

export async function skinCard(params: Promise<{ skin: string }>, format: CardFormat) {
  const { skin } = await params
  if (!(skin in skins)) return new Response("Not found", { status: 404 })
  const id = skin as SkinId
  const { day: _day, name: _name, post: _post, alt: _alt, ...card } = rentCard("kensington-and-chelsea")!
  void [_day, _name, _post, _alt]
  return new ImageResponse(
    <SocialCardImage {...card} day={skinDay[id]} accent={skinOgAccent[id]} format={format} />,
    { ...cardFormats[format], fonts: await ogFonts() }
  )
}
