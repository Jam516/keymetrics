/**
 * Default recording for template "chart-story": the headline, then the
 * chart (a bar-chart race plays when it scrolls into view, so hold on it),
 * then, if the page has a lookup under the chart, type the first example
 * its hint names and show the highlighted result.
 */
import { exampleFromHint } from "./lookup.mjs"

export default async function record(page, ctx) {
  await ctx.wait(1500)
  const race = page.locator(".k-numbers-race").first()
  if (await race.count()) {
    await ctx.scrollTo(".k-numbers-race", 1200, 40)
    await ctx.wait(9000) // the race plays through
    await ctx.scrollBy(400, 1500)
    await ctx.wait(1500)
    return
  }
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
