/**
 * Default recording for template "live": hold on the dashboard while the
 * numbers tick, with one slow scroll to show what sits under the fold.
 */
export default async function record(page, ctx) {
  await ctx.wait(6000)
  await ctx.scrollBy(500, 2500)
  await ctx.wait(4000)
  await ctx.scrollBy(-500, 2000)
  await ctx.wait(2000)
}
