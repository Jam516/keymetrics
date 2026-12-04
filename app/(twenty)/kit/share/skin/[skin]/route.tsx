import { skinCard, skinParams } from "./preview"

// The same social card in each skin's accent (and Textile's woven bar), at
// /kit/share/skin/<skin>, prerendered for all five. For checking skins on the
// share PNG; projects use /20/<slug>/card. The other sizes are ./hero and
// ./portrait; /kit/share shows all fifteen side by side.
export const dynamicParams = false

export function generateStaticParams() {
  return skinParams()
}

export function GET(_request: Request, { params }: { params: Promise<{ skin: string }> }) {
  return skinCard(params, "og")
}
