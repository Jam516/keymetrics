import { renderHubCard } from "@/kit/project/card-image"

// The hub's 1200×630 card at /trends/card (og:image of /trends): the 20 days as
// tiles, each visible story's own card visual in its tile. Static: rebuilt
// with every deploy.
export const dynamic = "force-static"

export function GET() {
  return renderHubCard()
}
