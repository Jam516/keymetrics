import { cardAlt, cardImage, cardSize, cardStaticParams } from "@/kit/project/card-image"

// The project's 1200×630 card (project.card), prerendered per visible project.
export const dynamicParams = false
export const alt = cardAlt
export const size = cardSize
export const contentType = "image/png"

export function generateStaticParams() {
  return cardStaticParams()
}

export default function Image(props: { params: Promise<{ slug: string }> }) {
  return cardImage(props)
}
