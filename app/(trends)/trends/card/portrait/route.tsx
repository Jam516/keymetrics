import { renderHubCard } from "@/kit/project/card-image"

// The hub's card at the portrait size (/trends/card/portrait), the same frame and tiles.
export const dynamic = "force-static"

export function GET() {
  return renderHubCard("portrait")
}
