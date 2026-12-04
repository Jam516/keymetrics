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
