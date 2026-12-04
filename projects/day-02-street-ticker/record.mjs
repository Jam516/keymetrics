/**
 * Day 2 recording for pnpm assets (1080×1350, 432×540 CSS px at 2.5×):
 * type a real postcode (M7 4AJ, Norton Street in Salford, half of the
 * "closest neighbours, biggest gap" pair), pick the street, hold on its
 * ticker line and chart, then switch to the after-inflation view.
 * About 15 s.
 */
export default async function record(page, ctx) {
  await ctx.wait(800)
  await ctx.typeSlowly(".k-lt-input", "M7 4AJ", 170)
  const option = page.locator(".k-lt-option").first()
  await option.waitFor({ timeout: 10000 }).catch(() => {})
  await ctx.wait(600)
  if (await option.isVisible().catch(() => false)) await option.click()
  else await page.keyboard.press("Enter")
  await page.locator(".st-result").first().waitFor({ timeout: 15000 })
  await ctx.wait(700)
  await ctx.scrollTo(".st-ticker", 900, 12)
  await ctx.wait(1800)
  await ctx.scrollTo(".st-nominal .k-chart", 1200, 8)
  await ctx.wait(2000)
  await ctx.scrollTo(".st-mode", 900, 12)
  await page.locator(".st-mode-real").check()
  await ctx.wait(800)
  await ctx.scrollTo(".st-real .k-chart", 1200, 8)
  await ctx.wait(2500)
}
