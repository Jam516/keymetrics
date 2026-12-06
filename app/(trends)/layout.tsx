import { Fraunces, Inter } from "next/font/google"

import { SiteFrame } from "@/kit/components/site-frame"

// Tailwind's preflight alone (the base /trends was built on), not app/globals.css.
import "@/kit/preflight.css"
import "@/kit/kit.css"
import "@/kit/site.css"
// The story kit's stylesheets are imported here, not by their components:
// CSS imported only by this layout ships in the layout's one stylesheet with
// kit.css. Imported by a component too, each becomes one more render-blocking
// request on every page that uses it (tether's /trends/tether had 9 stylesheets and
// an LCP of 1,219-1,223 ms against 1,200). Keep component files free of these
// imports. Only the rare, heavy ones stay with their components: kit/live
// (live.css) and kit/maps (maps.css, maplibre-gl.css).
import "@/kit/project/shell.css"
import "@/kit/story/story.css"
import "@/kit/share/share.css"
import "@/kit/charts/charts.css"
import "@/kit/numbers/numbers.css"
import "@/kit/table/table.css"
import "@/kit/components/ranked-bars.css"
import "@/kit/templates/chart-story/chart-story.css"
import "@/kit/templates/lookup/lookup-template.css"
import "@/kit/templates/scrolly/scrolly.css"

// The site's faces (app/(site)/layout.tsx). Not the site's exact calls: the
// build gives identical next/font calls in two layouts one shared CSS chunk,
// a third render-blocking stylesheet on /trends (one more simulated round trip:
// street-ticker and tether went from ~1,060 to ~1,210 ms LCP) that also made each
// side preload the other's files. `display: "swap"` (the default, so the
// same CSS) keeps these calls distinct, so the @font-face rules ship in this
// layout's one stylesheet. Inter is the site's file. Fraunces asks only for
// the optical-size axis: the site also asks for SOFT and WONK but leaves them
// at their defaults, which is what a font without those axes renders, so the
// glyphs are the same and the file is ~70 KB, not ~120 KB. Both faces are
// above the fold on every page (text; the headline), so both are preloaded.
const fontSans = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
})

const fontSerif = Fraunces({
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-serif",
})

// Shell for "0xTrends" (/trends/*) and the /kit docs: the
// keymetrics.world look (Kofi, 2026-12-05), one look for every trend.
export default function TrendsLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className={`kit ${fontSans.variable} ${fontSerif.variable}`}>
      <SiteFrame>{children}</SiteFrame>
    </div>
  )
}
