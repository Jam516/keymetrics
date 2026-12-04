/**
 * Day 5 recording for pnpm assets (1080×1350, 432×540 CSS px at 2.5×): the
 * race of short-term Treasury holdings, played from Q1 2020 to Q3 2026.
 *
 * The whole chart frame is in view, so every frame (the last above all)
 * carries the Day mark, the title and the keymetrics.world credit. For the
 * recording only, the frame is trimmed to fit the 540 px viewport: the
 * subtitle, footnote, play button, scrubber, missing-figure notes and the
 * source text are hidden (the credit stays), the pinned area keeps room for
 * its two rows (Tether and Circle), and two gaps are tightened.
 *
 * Budget inside the 20 s cap: 0.3 s on the headline, 0.7 s scroll, then
 * 27 periods × 550 ms (holdMs in story.tsx) ≈ 15 s, then 2 s on the final
 * period, where Tether sits 2nd with the El Salvador note showing.
 */
const FRAME = ".k-chart:has(.k-numbers-race)"
const HIDE = [
  ".k-chart-sub",
  ".k-chart-note",
  ".k-numbers-race-play",
  ".k-numbers-race-scrub",
  ".k-numbers-race-ends",
  ".k-numbers-race-missing",
  ".k-chart-foot > span:first-child",
]

export default async function record(page, ctx) {
  await page.addStyleTag({
    content: [
      `${FRAME} :is(${HIDE.join(", ")}) { display: none !important; }`,
      `${FRAME} .k-numbers-race-pin { height: calc(2 * var(--pitch)) !important; }`,
      `${FRAME} .k-numbers-race-note { margin-bottom: 2px !important; }`,
      `${FRAME} .k-chart-foot { margin-top: 2px !important; padding-top: 2px !important; }`,
    ].join("\n"),
  })
  // Stop any autoplay and wait on the first period before it scrolls in.
  if (!(await ctx.holdRace())) throw new Error("record.mjs: no bar-chart race on the page")
  await ctx.wait(300)
  // The frame's top rule just above the viewport: Day mark and title at the
  // top, the plot, and the keymetrics.world credit on the last line.
  await ctx.scrollTo(FRAME, 700, -20)
  await ctx.playRace()
  await ctx.wait(2000)
}
