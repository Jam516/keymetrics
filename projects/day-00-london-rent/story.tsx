import { Lookup } from "@/kit/components/lookup"
import { RankedBars } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import type { ChartStoryParts, StoryProps } from "@/kit/project/story"
import { Caveat } from "@/kit/story/caveat"

/*
 * Day 0: the kit's own example project (not one of the 20). Real data:
 * ONS median agreed one-bed rents by London borough, Apr 2025–Mar 2026
 * (kit/demo/london-rent.ts). Every number below is derived from those rows;
 * the headline numbers are listed with derivations in project.json claims[].
 */

const rows = londonRent.rows
const median = londonRent.londonMedian
const values = rows.map((r) => r.value)
const top = rows.find((r) => r.value === Math.max(...values))!
const low = Math.min(...values)
const cheapest = rows.filter((r) => r.value === low).map((r) => r.name)
const ratio = (top.value / low).toFixed(1)
const gap = top.value - low
const over2000 = rows.filter((r) => r.value >= 2000).length
const above = rows.filter((r) => r.value > median).length
const below = rows.filter((r) => r.value < median).length
const at = rows.filter((r) => r.value === median).length
const list = (xs: string[]) => xs.slice(0, -1).join(", ") + " and " + xs.at(-1)

export function chartStory({ project }: StoryProps): ChartStoryParts {
  const chartId = "rent-boroughs"
  return {
    chart: (
      <ChartFrame
          day={project.day}
          title={`The priciest borough costs ${ratio}× the cheapest`}
          subtitle={`Median monthly rent, one-bedroom homes, by borough, ${project.sources[0].period}`}
          source={`${londonRent.source}. Agreed rents, not asking prices.`}
          alt={`Ranked bar chart of median one-bed rent in London’s 33 boroughs. ${top.name} is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low)} paid in ${list(cheapest)}.`}
        >
          <RankedBars
            id={chartId}
            data={rows}
            highlight={[top.name]}
            compare={cheapest}
            noun="boroughs"
            format={gbp}
            reference={{ value: median, label: `London median ${gbp(median)}` }}
          />
        </ChartFrame>
    ),
    // Under the chart (chart-story's lookup slot), so the bars start above the fold.
    lookup: (
      <Lookup
        chartId={chartId}
        items={rows}
        param="b"
        label="Find your borough"
        placeholder="Your borough"
        hint="Start typing: Hackney, Croydon, Camden…"
        unit="/month"
        median={{ value: median, label: "London’s median" }}
        numberFormat={{ style: "currency", currency: "GBP", maximumFractionDigits: 0 }}
        path={`keymetrics.world/20/${project.slug}`}
      />
    ),
    // The headline and chart title carry the ratio; the finding adds what
    // they don't: the gap in pounds, over a year.
    finding: (
      <>
        Over a year, a one-bed in {top.name} costs {gbp(gap * 12)} more than
        the same home in the cheapest boroughs.
      </>
    ),
    body: (
      <>
        <p>
          A one-bed in {top.name} has a median rent of {gbp(top.value)} a
          month; in {list(cheapest)} it is {gbp(low)}. The gap is {gbp(gap)} a
          month.
        </p>
        <p>
          The expensive end is in the centre. All {over2000} boroughs with a
          median of {gbp(2000)} or more are inner London: the City of London,
          Hackney, Islington, Kensington and Chelsea, and Westminster.
        </p>
        <p>
          London as a whole sits at {gbp(median)}. Of the {rows.length}{" "}
          boroughs, {above} are above that, {below} are below it and {at} sit
          exactly on it.
        </p>
      </>
    ),
    caveat: (
      <Caveat>
        These are agreed rents collected by rent officers, not asking prices,
        and the ONS notes the sample isn&rsquo;t random. Read small gaps
        between boroughs loosely.
      </Caveat>
    ),
  }
}

/** Fallback body for templates without slots: the chart and the body. */
export default function Story(props: StoryProps) {
  const parts = chartStory(props)
  return (
    <>
      {parts.chart}
      {parts.lookup}
      {parts.body}
    </>
  )
}
