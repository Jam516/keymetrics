/*
 * ci:visual. A full-page screenshot of every /kit page at 375 px and
 * 1440 px. Light theme only: /trends has no dark mode (Kofi's decision), so the
 * brief's "both themes" doesn't apply.
 *
 * Made deterministic:
 * - animations and transitions disabled (toHaveScreenshot animations:
 *   "disabled") and prefers-reduced-motion: reduce (config);
 * - live data frozen: kit/live polls static snapshot files
 *   (/kit-data/live/*.json, kit/live/use-snapshot.ts). Every such request is
 *   answered with the committed file from public/ (404 when there is none:
 *   the "offline" demo polls a missing file on purpose), and Playwright's fake
 *   clock is installed at five minutes after that snapshot's generatedAt.
 *   Timers only advance when the test says so (clock.runFor), so each poll
 *   runs exactly once, "updated N min ago", the live/stale/offline status,
 *   retry counts and time-driven counters never change between runs;
 * - the MapLibre canvas (WebGL; tiles and GPU differ by machine) is masked;
 *   the map's server HTML around it is still compared.
 *
 * Baselines: kit/ci/specs/__screenshots__/visual.spec.mjs/<name>-<platform>.png.
 * Update with `pnpm ci:visual --update-snapshots` after an intended change,
 * and look at every changed image before committing it.
 */
import { existsSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"

import { expect, test } from "@playwright/test"

import { ROOT, kitPages } from "../pages.mjs"

const WIDTHS = [375, 1440]

const LIVE_DIR = join(ROOT, "public", "kit-data", "live")
const carbon = JSON.parse(readFileSync(join(LIVE_DIR, "carbon.json"), "utf8"))
/** Five minutes after the committed snapshot: fresh ("live"), never stale. */
const FROZEN_NOW = new Date(Date.parse(carbon.generatedAt) + 5 * 60_000)

for (const path of kitPages()) {
  for (const width of WIDTHS) {
    test(`visual ${path} @${width}`, async ({ page }) => {
      await page.clock.install({ time: FROZEN_NOW })
      await page.route("**/kit-data/live/*.json*", (route) => {
        const file = join(LIVE_DIR, basename(new URL(route.request().url()).pathname))
        return existsSync(file)
          ? route.fulfill({ status: 200, contentType: "application/json", body: readFileSync(file, "utf8") })
          : route.fulfill({ status: 404, contentType: "text/plain", body: "not found" })
      })
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path, { waitUntil: "load" })
      await page.evaluate(() => document.fonts.ready)
      // Fire the first poll of each live island (scheduled at 0 ms), let the
      // responses land, then render. Retries (>= 1 s) never fire.
      await page.clock.runFor(200)
      await page.waitForTimeout(500)
      await page.clock.runFor(200)
      // Bring lazy islands (maps, scrolly steps) into play, then settle back at the top.
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      for (let y = 0; y < height; y += 700) {
        await page.evaluate((top) => window.scrollTo(0, top), y)
        await page.waitForTimeout(40)
      }
      // Images rendered on request (the PNG card routes) can still be loading.
      // decode() resolves once each has loaded and decoded (and rejects on error).
      await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => null))))
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(500)
      await page.clock.runFor(200)
      const name = (path.replace(/^\//, "").replace(/\//g, "-") || "root") + `-${width}.png`
      await expect(page).toHaveScreenshot(name, {
        fullPage: true,
        mask: [page.locator(".maplibregl-canvas, .maplibregl-ctrl")],
        timeout: 30_000,
      })
    })
  }
}
