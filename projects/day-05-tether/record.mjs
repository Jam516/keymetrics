/**
 * Day 5 recording for pnpm assets (1080×1350, 432×540 CSS px at 2.5×): the
 * race of short-term Treasury holdings, played from Q1 2020 to Q3 2026.
 *
 * Budget inside the 20 s cap: 0.6 s on the headline, 1 s scroll, then
 * 27 periods × 550 ms (holdMs in story.tsx) ≈ 14.9 s, then 1.2 s on the
 * final period, where Tether sits 2nd with the El Salvador note showing.
 */
export default async function record(page, ctx) {
  // Stop any autoplay and wait on the first period before it scrolls in.
  if (!(await ctx.holdRace())) throw new Error("record.mjs: no bar-chart race on the page")
  await ctx.wait(600)
  // The play button and period label at the top, the plot and pinned row below.
  await ctx.scrollTo(".k-numbers-race", 1000, 8)
  await ctx.playRace()
  await ctx.wait(1200)
}
