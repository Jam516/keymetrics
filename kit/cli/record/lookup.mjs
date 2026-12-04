/**
 * Default recording for template "lookup": type a real key into the
 * question, pick the suggestion and hold on the result card. The key is the
 * first example in project.json lookup.hint ("Type a London borough: Hackney,
 * Croydon…" → "Hackney"); the hint is written from the project's own lookup
 * data, so the example is a real row.
 */

/** "Type a London borough: Hackney, Croydon, Camden…" → "Hackney". */
export function exampleFromHint(hint) {
  const after = String(hint).split(":").slice(1).join(":")
  const first = (after || hint).split(/[,…]|\.\.\./)[0].trim()
  return /\p{L}|\d/u.test(first) && first.length <= 40 ? first : undefined
}

export default async function record(page, ctx) {
  const example = exampleFromHint(ctx.project.lookup?.hint ?? "")
  if (!example) throw new Error("lookup.hint names no example to type; add record.mjs to the project")
  await ctx.wait(1500)
  await ctx.typeSlowly(".k-lt-input", example, 160)
  await ctx.wait(700)
  // Pick the first suggestion if the list is open; otherwise submit.
  const option = page.locator(".k-lt-option").first()
  if (await option.isVisible().catch(() => false)) await option.click()
  else await page.keyboard.press("Enter")
  await page.locator(".k-lt-card").first().waitFor({ timeout: 8000 })
  await ctx.wait(3500)
  await ctx.scrollTo(".k-chart", 1600, 24)
  await ctx.wait(3500)
}
