import { Geist, Geist_Mono } from "next/font/google"

import { banknote, condensed, serif } from "@/kit/fonts"

// Tailwind's preflight alone (the base /20 was built on), not app/globals.css.
import "@/kit/preflight.css"
import "@/kit/kit.css"
// The story kit's stylesheets are imported here, not by their components:
// CSS imported only by this layout ships in the layout's one stylesheet with
// kit.css. Imported by a component too, each becomes one more render-blocking
// request on every page that uses it (Day 5's /20/tether had 9 stylesheets and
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

const geist = Geist({
  subsets: ["latin"],
  variable: "--kit-font-sans",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--kit-font-mono",
})

// Shell for "20 Days, 20 Data Stories" (/20/*) and the /kit docs page.
// Brand: Instrument (picked 2026-12-03). Skins are set per page with data-skin.
export default function TwentyLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // The skin display faces' variables sit here too (not on <SkinScope>), for
    // the same reason: their @font-face rules join the layout's stylesheet.
    // No skin face is preloaded, so a page downloads one only if it uses it.
    <div className={`kit ${geist.variable} ${geistMono.variable} ${condensed.variable} ${serif.variable} ${banknote.variable}`}>
      {children}
    </div>
  )
}
