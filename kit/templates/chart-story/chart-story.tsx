import type { LoadedProject } from "@/kit/project/load"
import type { ChartStoryParts } from "@/kit/project/story"
import { StoryShell } from "@/kit/project/story-shell"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

/**
 * Chart story template (Days 5 and 20): the one-thing page around one chart.
 * Headline, description, the chart, then the Methodology button and source
 * credit (kit/project/story-shell.tsx). The project's story.tsx exports
 * `chartStory({ project })` (ChartStoryParts in kit/project/story.ts) and,
 * optionally, `methodology({ project })`; everything else comes from
 * project.json.
 */
export function ChartStory({
  project,
  parts,
  methodology,
}: {
  project: LoadedProject
  parts: ChartStoryParts
  methodology?: MethodologyParts
}) {
  return (
    <StoryShell project={project} methodology={methodology}>
      <div className="k-cs-chart">{parts.chart}</div>
    </StoryShell>
  )
}
