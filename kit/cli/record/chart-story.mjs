/**
 * Default recording for template "chart-story": the headline, then the
 * chart. A bar-chart race is held on its first period, brought into view,
 * then played from the start to its last period (ctx.playRace waits for
 * data-race-state="done"), so the film always shows the whole race: budget
 * frames × holdMs + ~3 s inside the 20 s cap (e.g. 27 × 600 ms). Otherwise,
 * if the page has a lookup under the chart, type the first example its hint
 * names and show the highlighted result.
 */
import { exampleFromHint } from "./lookup.mjs"

export default async function record(page, ctx) {
  if (await ctx.holdRace()) {
    await ctx.wait(800)
    // the period label and the plot in view (the period sits above the bars)
    await ctx.scrollTo(".k-numbers-race", 1200, 72)
    await ctx.playRace()
    await ctx.wait(1200) // hold on the final period
    return
  }
  await ctx.wait(1500)
  await ctx.scrollTo(".k-chart", 1400, 24)
  await ctx.wait(2000)
  const input = page.locator(".k-lookup-input").first()
  if (await input.count()) {
    const hint = (await page.locator(".k-lookup-hint").first().textContent().catch(() => "")) ?? ""
    const example = exampleFromHint(hint)
    if (example) {
      // Bring the input up, type, and hold on the highlighted bar.
      await input.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }))
      await ctx.wait(1000)
      await ctx.typeSlowly(".k-lookup-input", example)
      await ctx.wait(800)
      await page.keyboard.press("Enter")
      await ctx.wait(3000)
      await ctx.scrollBy(-300, 1500)
      await ctx.wait(2000)
      return
    }
  }
  await ctx.scrollBy(900, 4000)
  await ctx.wait(1500)
  await ctx.scrollBy(900, 4000)
  await ctx.wait(1500)
}
