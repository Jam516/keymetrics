import { renderHubCard } from "@/kit/project/card-image"

// The hub's card at the hero size (/20/card/hero), the same frame and tiles.
export const dynamic = "force-static"

export function GET() {
  return renderHubCard("hero")
}
