/*
 * Playwright for the /trends kit CI checks. Run after `pnpm build`:
 *
 *   pnpm ci:a11y     axe (zero serious/critical) + chart text alternatives
 *   pnpm ci:visual   screenshots of every /kit page at 375 and 1440 px
 *   pnpm ci:links    internal links from /trends and /kit, OG/Twitter tags, card images
 *
 * The web server is `pnpm start` (the production build) on CI_PORT (4317).
 * Browser: the installed Google Chrome locally (channel "chrome"); in CI
 * (env CI set) Playwright's bundled Chromium, installed with
 * `pnpm exec playwright install --with-deps chromium`.
 *
 * Visual baselines are per platform (Playwright's default
 * `{name}-{project}-{platform}.png` suffix): win32 baselines are committed;
 * Linux ones are produced by CI, see .github/workflows/ci.yml.
 */
import { defineConfig } from "@playwright/test"

import { BASE_URL, PORT } from "./pages.mjs"

const CI = !!process.env.CI

export default defineConfig({
  testDir: "./specs",
  outputDir: "../../test-results",
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}-{platform}{ext}",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  timeout: 60_000,
  reporter: [
    ["list"],
    ["html", { outputFolder: "../../playwright-report", open: "never" }],
  ],
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      scale: "css",
      // Font hinting differs a hair between runs; layout shifts won't fit in this.
      maxDiffPixelRatio: 0.002,
    },
  },
  use: {
    baseURL: BASE_URL,
    channel: CI ? undefined : "chrome",
    reducedMotion: "reduce",
    colorScheme: "light",
    locale: "en-GB",
    timezoneId: "Europe/London",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "a11y", testMatch: /a11y\.spec\.mjs/ },
    { name: "visual", testMatch: /visual\.spec\.mjs/ },
    { name: "links", testMatch: /links\.spec\.mjs/ },
  ],
  webServer: {
    command: "pnpm start",
    env: { PORT: String(PORT), HOSTNAME: "127.0.0.1" },
    url: `${BASE_URL}/trends`,
    reuseExistingServer: !CI,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
})
