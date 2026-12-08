import { cardImage, cardStaticParams } from "@/kit/project/card-image"

// The project's 1600×900 hero (X's large summary image) at /trends/<slug>/card/hero,
// prerendered per visible project like the 1200×630 card; pnpm assets saves
// it as assets/hero.png.
export const dynamicParams = false

export function generateStaticParams() {
  return cardStaticParams()
}

export function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  return cardImage(ctx, "hero")
}
