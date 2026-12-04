/**
 * Default recording for template "scrolly": scroll step by step, holding on
 * each so the sticky graphic's transition plays. Up to six steps keeps it
 * inside 20 s.
 */
export async function scrollSteps(page, ctx, selector, { max = 6, hold = 1400 } = {}) {
  await ctx.wait(1200)
  const steps = page.locator(selector)
  const n = Math.min(await steps.count(), max)
  for (let i = 0; i < n; i++) {
    const top = await steps.nth(i).evaluate((e) => e.getBoundingClientRect().top)
    await ctx.scrollBy(top - viewportThird(await page.viewportSize()), 1000)
    await ctx.wait(hold)
  }
  if (!n) {
    await ctx.scrollBy(1200, 5000)
    await ctx.wait(1500)
  }
}

const viewportThird = (vp) => Math.round((vp?.height ?? 720) / 3)

export default async function record(page, ctx) {
  await scrollSteps(page, ctx, ".k-scrolly-step")
}
