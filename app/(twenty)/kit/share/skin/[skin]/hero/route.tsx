import { skinCard, skinParams } from "../preview"

// /kit/share/skin/<skin>/hero: the skin preview card at 1600×900.
export const dynamicParams = false

export function generateStaticParams() {
  return skinParams()
}

export function GET(_request: Request, { params }: { params: Promise<{ skin: string }> }) {
  return skinCard(params, "hero")
}
