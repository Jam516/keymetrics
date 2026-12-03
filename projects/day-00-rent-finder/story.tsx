import { gbp } from "@/kit/demo/london-rent"
import { rentLookup } from "@/kit/demo/lookup-rent"
import type { StoryProps } from "@/kit/project/story"

/*
 * Day 0 rent finder: the kit's example of a "lookup" project. The template
 * draws the question, result card and context chart from lookup.ts; this is
 * the short story under the chart. Numbers are derived from the same rows.
 */

const rows = rentLookup.rows
const min = Math.min(...rows.map((r) => r.value))
const max = Math.max(...rows.map((r) => r.value))
const above = rows.filter((r) => r.value > rentLookup.median).length

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function Story(_props: StoryProps) {
  return (
    <>
      <h2>Where a one-bed costs most</h2>
      <p>
        Across London&rsquo;s {rows.length} boroughs the median agreed rent for a
        one-bed runs from {gbp(min)} to {gbp(max)} a month. {above}{" "}boroughs
        sit above London&rsquo;s median of {gbp(rentLookup.median)}.
      </p>
    </>
  )
}
