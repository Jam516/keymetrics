import { RankedBars } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import type { ChartStoryParts, StoryProps } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

/*
 * Day 0: the kit's own example project (not one of the 20), a one-thing
 * page: the headline (project.json title), the description (hook), this one
 * chart, and the Methodology dialog below. Real data: ONS median agreed
 * one-bed rents by London borough, Apr 2025–Mar 2026 (kit/demo/london-rent.ts).
 * Every number is derived from those rows and listed in project.json claims[].
 */

const rows = londonRent.rows
const median = londonRent.londonMedian
const values = rows.map((r) => r.value)
const top = rows.find((r) => r.value === Math.max(...values))!
const low = Math.min(...values)
const cheapest = rows.filter((r) => r.value === low).map((r) => r.name)
const ratio = (top.value / low).toFixed(1)
const list = (xs: string[]) => xs.slice(0, -1).join(", ") + " and " + xs.at(-1)

export function chartStory({ project }: StoryProps): ChartStoryParts {
  return {
    // No title: the page headline states the finding. The shell's row under
    // the chart carries the source and the back row the Day mark.
    chart: (
      <ChartFrame
        subtitle={`Median monthly rent, one-bedroom homes, by borough, ${project.sources[0].period}`}
        alt={`Ranked bar chart of median one-bed rent in London’s 33 boroughs. ${top.name} is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low)} paid in ${list(cheapest)}.`}
      >
        <RankedBars
          id="rent-boroughs"
          data={rows}
          highlight={[top.name]}
          compare={cheapest}
          noun="boroughs"
          format={gbp}
          reference={{ value: median, label: `London median ${gbp(median)}` }}
        />
      </ChartFrame>
    ),
  }
}

export function methodology(): MethodologyParts {
  return {
    method: (
      <>
        <p>
          Each borough&rsquo;s figure is the median rent agreed for a one-bedroom
          home over the twelve months. Valuation Office Agency rent officers
          collect these rents from letting agents and landlords: they are what
          tenants pay, not asking prices on listing sites. Housing Benefit
          tenancies are left out.
        </p>
        <p>
          The London line on the chart is the median of all of London&rsquo;s
          records, not the middle of the borough medians. The City of London
          has a row of its own, so &ldquo;boroughs&rdquo; here means the
          London boroughs plus the City. The yearly gap in the description is
          twelve times the monthly difference between the highest and lowest
          medians.
        </p>
        <p>This is the kit&rsquo;s own example (Day 0), not one of the 20 stories.</p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          The ONS notes that its sample of rents isn&rsquo;t random, so read
          small gaps between boroughs loosely.
        </li>
        <li>{list(cheapest)} share the lowest median, so they are joint cheapest.</li>
        <li>A borough&rsquo;s median says nothing about the spread of rents inside it.</li>
      </ul>
    ),
  }
}
