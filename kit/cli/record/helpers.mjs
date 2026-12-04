/**
 * Helpers for the screen-recording scripts pnpm assets runs (one default per
 * template in this folder; a project overrides with projects/<dir>/record.mjs,
 * which exports `default async (page, ctx) => {}`).
 *
 * `ctx` holds: project (project.json), wait(ms), scrollBy(px, ms),
 * scrollTo(selector, ms), typeSlowly(selector, text). The recording runs
 * 10–20 s: the scripts aim for ~15 s and pnpm assets trims or warns.
 */

export const wait = (page, ms) => page.waitForTimeout(ms)

/** Scroll the window by `px` over `ms`, eased, so the recording reads as a person scrolling. */
export async function scrollBy(page, px, ms = 1200) {
  await page.evaluate(
    ([px, ms]) =>
      new Promise((done) => {
        const y0 = window.scrollY
        const t0 = performance.now()
        const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
        const step = (now) => {
          const t = Math.min(1, (now - t0) / ms)
          window.scrollTo(0, y0 + px * ease(t))
          if (t < 1) requestAnimationFrame(step)
          else done()
        }
        requestAnimationFrame(step)
      }),
    [px, ms]
  )
}

/** Scroll so the element's top sits `offset` px below the top of the viewport. */
export async function scrollTo(page, selector, ms = 1200, offset = 60) {
  const el = page.locator(selector).first()
  if (!(await el.count())) return false
  const top = await el.evaluate((e) => e.getBoundingClientRect().top)
  await scrollBy(page, top - offset, ms)
  return true
}

/** Type like a person: one key at a time. */
export async function typeSlowly(page, selector, text, delay = 140) {
  const el = page.locator(selector).first()
  await el.click()
  await el.pressSequentially(text, { delay })
}

export function makeContext(page, project) {
  return {
    project,
    wait: (ms) => wait(page, ms),
    scrollBy: (px, ms) => scrollBy(page, px, ms),
    scrollTo: (sel, ms, offset) => scrollTo(page, sel, ms, offset),
    typeSlowly: (sel, text, delay) => typeSlowly(page, sel, text, delay),
  }
}
