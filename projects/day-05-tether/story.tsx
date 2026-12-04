import { RankedBars, type BarDatum } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import type { ChartStoryParts, StoryProps } from "@/kit/project/story"
import { Caveat } from "@/kit/story/caveat"

import rowsJson from "./data/public/rows.json"

/*
 * Day 5: tether (template "chart-story", scaffolded by pnpm new).
 *
 * Every placeholder below starts with the draft marker (DRAFT and a colon).
 * pnpm ship refuses while any is left here, in project.json or in lookup.ts.
 *
 * Data: build.py writes data/public/rows.json ({ name, value }[]); this file
 * imports it at build time. Every number in the text must be derived from
 * those rows and listed in project.json claims[].
 */

const rows = rowsJson as BarDatum[]
const fmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })
const format = (v: number) => fmt.format(v)

export function chartStory({ project }: StoryProps): ChartStoryParts {
  const chartId = "tether-chart"
  const source = project.sources[0]
  return {
    chart: (
      <ChartFrame
        day={project.day}
        title="DRAFT: the chart title states the finding, with its number"
        subtitle={`DRAFT: measure, unit, ${source.period}`}
        source={source.name}
        alt="DRAFT: a text alternative that states the finding"
      >
        {rows.length ? (
          <RankedBars id={chartId} data={rows} format={format} noun="rows" />
        ) : (
          <p className="k-chart-note">
            DRAFT: no data yet. Run fetch.py, then build.py, to write
            data/public/rows.json.
          </p>
        )}
      </ChartFrame>
    ),
    finding: <>DRAFT: the finding in one or two plain sentences, with its number.</>,
    body: (
      <>
        <p>DRAFT: three to six short paragraphs. Every number comes from the rows.</p>
      </>
    ),
    caveat: <Caveat>DRAFT: what the data cannot tell you.</Caveat>,
  }
}

/** Fallback body (templates without slots): the chart and the body. */
export default function Story(props: StoryProps) {
  const parts = chartStory(props)
  return (
    <>
      {parts.chart}
      {parts.body}
    </>
  )
}
