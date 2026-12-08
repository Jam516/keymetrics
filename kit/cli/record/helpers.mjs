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

/**
 * Bar-chart races (kit/numbers/bar-chart-race.tsx) play deterministically
 * from their first period: `holdRace` puts the race on its first period and
 * cancels its autoplay (call it before scrolling to it); `playRace` plays it
 * from the first period and resolves when the last period shows
 * (data-race-state="done"), after frames × holdMs plus a margin at most.
 * Returns false when the page has no race.
 */
export async function holdRace(page, selector = ".k-numbers-race") {
  const el = page.locator(selector).first()
  if (!(await el.count())) return false
  await el.evaluate((e) => e.dispatchEvent(new Event("k-race:hold")))
  await page.waitForFunction((e) => e.dataset.raceFrame === "0", await el.elementHandle())
  return true
}

export async function playRace(page, selector = ".k-numbers-race") {
  const el = page.locator(selector).first()
  if (!(await el.count())) return false
  const handle = await el.elementHandle()
  const { frames, hold } = await el.evaluate((e) => ({
    frames: Number(e.dataset.raceFrames),
    hold: Number(e.dataset.holdMs),
  }))
  await el.evaluate((e) => e.dispatchEvent(new Event("k-race:play")))
  await page.waitForFunction((e) => e.dataset.raceState === "playing", handle)
  await page.waitForFunction((e) => e.dataset.raceState === "done", handle, {
    timeout: frames * hold + 3000,
  })
  return true
}

export function makeContext(page, project) {
  return {
    project,
    holdRace: (sel) => holdRace(page, sel),
    playRace: (sel) => playRace(page, sel),
    wait: (ms) => wait(page, ms),
    scrollBy: (px, ms) => scrollBy(page, px, ms),
    scrollTo: (sel, ms, offset) => scrollTo(page, sel, ms, offset),
    typeSlowly: (sel, text, delay) => typeSlowly(page, sel, text, delay),
  }
}
