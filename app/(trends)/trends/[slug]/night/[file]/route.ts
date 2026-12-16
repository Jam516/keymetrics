import { posterFromFile } from "@/kit/maps/night-lights/poster"
import { posterStaticParams } from "@/kit/maps/night-lights/poster-params"

/*
 * A night-lights poster frame (kit/maps/night-lights/poster.ts) as a static
 * PNG: one small request for the map's LCP image instead of data URLs in the
 * HTML and again in the RSC payload. Prerendered for every poster a story
 * declares; any other valid frame (the kit docs) renders on first request.
 * The name carries frames.json's hash, so a file never changes: immutable.
 */
export const dynamic = "force-static"
export const dynamicParams = true

export function generateStaticParams() {
  return posterStaticParams()
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await params
  const png = posterFromFile(slug, file)
  if (!png) return new Response("Not found", { status: 404 })
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
  })
}
