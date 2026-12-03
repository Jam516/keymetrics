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
export type StoryProps = { project: LoadedProject }

export type ChartStoryParts = {
  /** The hero chart (a <ChartFrame>), shown first, above the fold on mobile. Put a Lookup in here, above the chart, if the story has one. */
  chart: ReactNode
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
