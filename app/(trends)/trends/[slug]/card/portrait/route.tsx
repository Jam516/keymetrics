import { cardImage, cardStaticParams } from "@/kit/project/card-image"

// The project's 1080×1350 (4:5) portrait, for the phone feed at /trends/<slug>/card/portrait,
// prerendered per visible project like the 1200×630 card; pnpm assets saves
// it as assets/portrait.png.
export const dynamicParams = false

export function generateStaticParams() {
  return cardStaticParams()
}

export function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  return cardImage(ctx, "portrait")
}
