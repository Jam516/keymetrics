import { Barlow_Condensed, Newsreader } from "next/font/google"

/*
 * Display faces for skins (the text and mono faces live in
 * app/(twenty)/layout.tsx). Import this module ONLY from the page module that
 * renders the skin, and put the font's `.variable` class on that page's
 * wrapper: next/font preloads a face on every route whose module graph
 * imports it, so a shared import would make every /20 page preload it.
 * Watch the CSS too: if that page also imports a stylesheet another route
 * imports, Turbopack can merge the font CSS into that shared chunk and the
 * other route preloads the face (seen with kit-docs.css; check the built
 * HTML for <link rel="preload" as="font">).
 * Each skin's --k-font-display falls back to the text face when its variable
 * is missing.
 */

/** after-dark: condensed grotesk, one static weight (one latin file). */
export const condensed = Barlow_Condensed({
  weight: "600",
  subsets: ["latin"],
  display: "swap",
  variable: "--kit-font-condensed",
})

/** textile: editorial serif, variable weight axis (one latin file). */
export const serif = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--kit-font-serif",
})
