/**
 * Default recording for template "map-story": scroll the map steps, holding
 * on each while the map flies to it.
 */
import { scrollSteps } from "./scrolly.mjs"

export default async function record(page, ctx) {
  // Give the map tiles a moment before the first move.
  await page.locator(".k-mapstory").first().waitFor({ timeout: 10000 }).catch(() => {})
  await ctx.wait(1500)
  await scrollSteps(page, ctx, ".k-mapstory-step", { max: 5, hold: 2200 })
}
