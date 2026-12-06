import { cardImage, cardStaticParams } from "@/kit/project/card-image"

// The project's 1200×630 card at /trends/<slug>/card, prerendered per visible
// project; the page's generateMetadata points og:image at it with card.alt.
export const dynamicParams = false

export function generateStaticParams() {
  return cardStaticParams()
}

export function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  return cardImage(ctx)
}
