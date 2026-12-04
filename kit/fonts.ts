import { Barlow_Condensed, Newsreader, Source_Serif_4 } from "next/font/google"

/*
 * Display faces for skins (the text and mono faces live in
 * app/(twenty)/layout.tsx). Only that layout imports this module: it puts
 * every face's `.variable` class on the .kit wrapper, so any skin anywhere
 * under it gets its face, and the @font-face rules ship in the layout's one
 * stylesheet rather than a render-blocking request of their own (a module
 * imported by pages too gets its own CSS chunk).
 *
 * Every face here is `preload: false`: every /20 and /kit page carries these
 * variables, and next/font preloads a face on every route whose module graph
 * imports it, so preloading would make each page fetch faces it never shows.
 * Without preload, the browser downloads a face only when a skin that uses
 * it renders text (display: "swap", falling back to the text face). Check the
 * built HTML for <link rel="preload" as="font">: only Geist and Geist Mono
 * should appear.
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


/**
 * treasury: banknote serif with lining tabular figures, variable weight axis
 * (one latin file). The social card uses a static SemiBold instance of the
 * same face (kit/fonts/og/SourceSerif4-SemiBold.ttf).
 */
export const banknote = Source_Serif_4({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--kit-font-banknote",
})
