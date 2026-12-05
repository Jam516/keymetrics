import type { ReactNode } from "react"

import type { LoadedProject } from "@/kit/project/load"

/**
 * What a project's story.tsx exports.
 *
 * - Every template: `default`, a server component that renders the story body.
 *   Templates without their own layout yet render it inside <StoryShell>.
 * - chart-story: `chartStory(props)`, returning the template's slots
 *   (kit/templates/chart-story). The page fails loudly if it is missing.
 */
export type StoryProps = {
  project: LoadedProject
  /**
   * Lookup result pages (/20/<slug>/<key>): the key shown above the story.
   * The result carries the page's Day mark then, so the story's charts omit
   * theirs (ChartFrame `day`).
   */
  resultKey?: string
}

export type ChartStoryParts = {
  /** The hero chart (a <ChartFrame>), shown first: it must start above the fold on a 375×812 phone. */
  chart: ReactNode
  /** Optional "find your row" Lookup, shown right under the chart (never above it). */
  lookup?: ReactNode
  /** One or two sentences: the finding, in plain words, with the number. */
  finding: ReactNode
  /** 3–6 short paragraphs (<p> elements) for the reading column. */
  body: ReactNode
  /** Optional <Caveat> after the body. */
  caveat?: ReactNode
}

export type StoryModule = {
  default?: (props: StoryProps) => ReactNode | Promise<ReactNode>
  chartStory?: (props: StoryProps) => ChartStoryParts
}

/**
 * What a project's optional card.tsx exports: the visual of its social cards
 * (/20/<slug>/card, /card/hero, /card/portrait, and its tile on the hub's
 * card). The kit's frame (kit/share/card-frame.tsx) adds the only text, the
 * title, "Day N of 20" and keymetrics.world; the visual fills the rest.
 * A project without card.tsx gets the kit's default (its card.bars, then
 * card.big), and `pnpm new` scaffolds a card.tsx that returns that default.
 *
 * The visual is drawn by Satori (next/og), so:
 * - Return one element exactly `width` × `height` px. Layout is flexbox only
 *   (every element with more than one child needs `display: "flex"`); shapes
 *   go in an inline <svg> (rect, path, polyline, line, circle; no <text>:
 *   put any word in an HTML element over it, in Inter, fontFamily "Inter").
 * - Colours from `ink` in kit/share/card-fit.ts (Satori reads no CSS
 *   variables): the story's one highlight in `ink.accent`, everything else
 *   `ink.grey`, and at most one comparison in `ink.ink2`.
 * - Data only from the project's own data/public files (import the JSON),
 *   never a hand-typed number. It is art, not a chart: no axes, few or no
 *   labels, and any number it shows must already be a claim in project.json.
 * - `card.alt` in project.json says what the image shows (og:image alt).
 * - The same function draws every size, from a ~110 px hub tile to the
 *   1600×900 hero; scale strokes and gaps from width and height.
 */
export type CardVisualProps = {
  project: LoadedProject
  width: number
  height: number
  /** "tile": a small square on the hub's card; the others are the card sizes. */
  format: "og" | "hero" | "portrait" | "tile"
}

export type CardModule = {
  default: (props: CardVisualProps) => ReactNode
}
