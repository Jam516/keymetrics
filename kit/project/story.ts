import type { ReactNode } from "react"

import type { LoadedProject } from "@/kit/project/load"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

/**
 * What a project's story.tsx exports. Every page is a one-thing page
 * (kit/project/story-shell.tsx): headline, a 1–3 sentence description
 * (project.json `hook`), the one visualization or tool, and a Methodology
 * dialog. No long prose on the page.
 *
 * - Every template: `default`, a server component that renders the one
 *   thing (for lookup, what sits under the tool on the landing page, e.g.
 *   leaderboard tables; it is not rendered on result pages).
 * - chart-story: `chartStory(props)`, returning the chart (the page fails
 *   loudly if it is missing).
 * - Optional, every template: `methodology(props)`, the dialog's method and
 *   caveats, built from data/public so any number in it is a claim. Without
 *   it the dialog shows project.json `methods`.
 */
export type StoryProps = {
  project: LoadedProject
  /**
   * Lookup result pages (/20/<slug>/<key>): the key shown above the story.
   */
  resultKey?: string
}

export type ChartStoryParts = {
  /**
   * The one chart (a <ChartFrame> without `title`: the page headline states
   * the finding, and the shell's credit row and back row carry the source
   * and Day mark; keep its subtitle and alt), straight under the
   * description: it must start above the fold on a 375×812 phone.
   */
  chart: ReactNode
}

export type StoryModule = {
  default?: (props: StoryProps) => ReactNode | Promise<ReactNode>
  chartStory?: (props: StoryProps) => ChartStoryParts
  methodology?: (props: StoryProps) => MethodologyParts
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
