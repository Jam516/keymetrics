import type { CardVisualProps } from "@/kit/project/story"
import { DefaultCardVisual } from "@/kit/share/card-visual"

/*
 * The visual of accra-after-dark's social cards (/trends/accra-after-dark/card, /card/hero,
 * /card/portrait and its tile on the hub's card). The kit's frame adds the
 * short title, "0xTrends", the date and keymetrics.world; this fills the rest.
 *
 * For now it is the kit's default: project.json card.bars as columns (the
 * `hi` one in the accent), or card.big set large. Replace it with art drawn
 * from this project's own data/public files: no axes, few or no labels, the
 * one highlight in ink.accent and the rest ink.grey, and no number that is
 * not already a claim. The contract (Satori: flexbox and inline SVG, sizes,
 * colours) is CardModule in kit/project/story.ts; the tether and
 * street-ticker trends are examples (projects/tether/card.tsx,
 * projects/street-ticker/card.tsx).
 * Look at it with pnpm dev at /trends/accra-after-dark/card, then update card.alt.
 */
export default function Card(props: CardVisualProps) {
  return <DefaultCardVisual {...props} />
}
