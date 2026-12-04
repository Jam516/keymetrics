import type { StoryProps } from "@/kit/project/story"

/*
 * Day 2: street-ticker (template "lookup", scaffolded by pnpm new). The
 * template draws the question, result card and context chart from lookup.ts
 * (project.json lookup.data); this is the short story under the chart.
 * Every placeholder starts with the draft marker (DRAFT and a colon); pnpm
 * ship refuses while any is left.
 */

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function Story(_props: StoryProps) {
  return (
    <>
      <h2>DRAFT: a subhead that states what the chart shows</h2>
      <p>DRAFT: two or three short paragraphs. Every number comes from the rows and is a claim.</p>
    </>
  )
}
