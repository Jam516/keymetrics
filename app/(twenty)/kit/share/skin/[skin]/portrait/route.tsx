import { skinCard, skinParams } from "../preview"

// /kit/share/skin/<skin>/portrait: the skin preview card at 1080×1350 (4:5).
export const dynamicParams = false

export function generateStaticParams() {
  return skinParams()
}

export function GET(_request: Request, { params }: { params: Promise<{ skin: string }> }) {
  return skinCard(params, "portrait")
}
