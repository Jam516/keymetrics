import { Geist, Geist_Mono } from "next/font/google"

import { banknote, condensed, serif } from "@/kit/fonts"

import "@/kit/kit.css"
// RankedBars' stylesheet is imported here, not by the component: CSS imported
// only by this layout ships in the layout's one stylesheet with kit.css,
// instead of one more render-blocking request on every page with a chart.
import "@/kit/components/ranked-bars.css"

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
