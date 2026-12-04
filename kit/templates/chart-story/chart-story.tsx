import type { LoadedProject } from "@/kit/project/load"
import type { ChartStoryParts } from "@/kit/project/story"
import { StoryShell } from "@/kit/project/story-shell"

import "./chart-story.css"

/**
 * Chart story template (Days 5 and 20). One chart carries the story, and its
 * frame carries the page's one Day N/20 mark (as on Lookup pages), so a
 * screenshot of it is credited:
 *
 *   header (kicker, title, byline; the hook is left out so the chart starts
 *   above the fold on a 375×812 phone) → hero chart → optional lookup ("find
 *   your borough", under the chart so it never pushes the chart down) → the finding → 3–6 short
 *   paragraphs in a reading column (--k-measure) → caveat → methods and
 *   sources → how I built this → prev/next.
 *
 * The project's story.tsx supplies the parts by exporting
 * `chartStory({ project })` (see ChartStoryParts in kit/project/story.ts);
 * everything else comes from project.json.
 */
export function ChartStory({ project, parts }: { project: LoadedProject; parts: ChartStoryParts }) {
  return (
    <StoryShell project={project} dek={null} markInChart>
      <div className="k-cs-chart">{parts.chart}</div>
      {parts.lookup ? <div className="k-cs-lookup">{parts.lookup}</div> : null}
      <p className="k-cs-finding">{parts.finding}</p>
      <div className="k-cs-body">{parts.body}</div>
      {parts.caveat ? <div className="k-cs-caveat">{parts.caveat}</div> : null}
    </StoryShell>
  )
}
