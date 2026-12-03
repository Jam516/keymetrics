import { Barlow_Condensed, Newsreader } from "next/font/google"

import type { SkinId } from "@/kit/skins"

/*
 * Display faces for skins (the text and mono faces live in
 * app/(twenty)/layout.tsx). <SkinScope> (kit/components/marks.tsx) puts the
 * active skin's `.variable` class on its wrapper, so /20 story pages and
 * /kit/skins get the face wherever the skin is used.
 *
 * Every face here is `preload: false`. SkinScope is shared by every /20 and
 * /kit page, and next/font preloads a face on every route whose module graph
 * imports it, so preloading here would make each page fetch faces it never
 * shows. Without preload, the browser downloads a face only when a skin that
 * uses it renders text (display: "swap", falling back to the text face).
 * Check the built HTML for <link rel="preload" as="font">: only Geist and
 * Geist Mono should appear.
 */

/** after-dark: condensed grotesk, one static weight (one latin file). */
export const condensed = Barlow_Condensed({
  weight: "600",
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--kit-font-condensed",
})

/** textile: editorial serif, variable weight axis (one latin file). */
export const serif = Newsreader({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--kit-font-serif",
})

/** The font-variable class a skin needs on its wrapper (none for the Geist skins). */
export const skinFontClass: Partial<Record<SkinId, string>> = {
  "after-dark": condensed.variable,
  textile: serif.variable,
}
