/*
 * Lighthouse CI against the mission targets. Run after `pnpm build`:
 *
 *   pnpm ci:lighthouse     (lhci autorun --config=kit/ci/lighthouserc.cjs)
 *
 * Pages: /trends, every visible project page (/trends/<slug>, prerendered by the
 * build), /kit. Profile: Lighthouse's mobile preset (Moto G Power class
 * device, 412×823 at DPR 1.75) with simulated throttling of a 4G connection
 * (150 ms RTT, 1.6 Mbps down, 750 Kbps up, 4× CPU slowdown). Each assertion
 * uses the median of 3 runs for that value (not one "median run", whose
 * score can be a single TBT spike on a busy runner).
 *
 * SEO skips "is-crawlable" (see settings.skipAudits).
 *
 * Targets, all errors (the brief's Mission table):
 *   performance, accessibility, best-practices, SEO   >= 0.95
 *   largest-contentful-paint                         <= 1200 ms
 *
 * Chrome: CHROME_PATH if set; on Windows the installed Google Chrome;
 * elsewhere whatever chrome-launcher finds (ubuntu-latest has Google Chrome).
 * Reports go to .lighthouseci/ (gitignored); nothing is uploaded anywhere.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- lhci requires a CommonJS config */
const { existsSync, readdirSync, readFileSync } = require("node:fs")
const { join } = require("node:path")

const ROOT = join(__dirname, "..", "..")
const PORT = Number(process.env.LHCI_PORT || 4318)
const BASE = `http://127.0.0.1:${PORT}`

function projectSlugs() {
  const dir = join(ROOT, "projects")
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "project.json")))
    .map((d) => JSON.parse(readFileSync(join(dir, d.name, "project.json"), "utf8")).slug)
    .filter((slug) => existsSync(join(ROOT, ".next", "server", "app", "trends", `${slug}.html`)))
    .sort()
}

const WIN_CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const chromePath =
  process.env.CHROME_PATH || (process.platform === "win32" && existsSync(WIN_CHROME) ? WIN_CHROME : undefined)

module.exports = {
  ci: {
    collect: {
      startServerCommand: `pnpm start -p ${PORT} -H 127.0.0.1`,
      startServerReadyPattern: "Ready in",
      startServerReadyTimeout: 120000,
      url: [`${BASE}/trends`, ...projectSlugs().map((s) => `${BASE}/trends/${s}`), `${BASE}/kit`],
      numberOfRuns: 3,
      ...(chromePath ? { chromePath } : {}),
      settings: {
        formFactor: "mobile",
        screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
        throttlingMethod: "simulate",
        throttling: {
          rttMs: 150,
          throughputKbps: 1638.4,
          requestLatencyMs: 562.5,
          downloadThroughputKbps: 1474.56,
          uploadThroughputKbps: 675,
          cpuSlowdownMultiplier: 4,
        },
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
        // Drafts and /kit are noindex on purpose, which fails "is-crawlable"
        // (SEO 0.63). Indexability is asserted exactly instead, in ci:links
        // (kit/ci/specs/links.spec.mjs "robots"): /trends and ready/live projects
        // must be indexable, drafts and /kit must not be.
        skipAudits: ["is-crawlable"],
        // --disable-gpu: headless Chrome's GPU process (SwiftShader, software
        // GL) sometimes stalls the renderer's main thread for 240-320 ms around
        // first paint (a RunTask with no script, style or layout inside, the
        // same length as a GPUTask in the GPU process). Lighthouse multiplies
        // it by the 4x CPU slowdown into a ~1 s "Unattributable" long task:
        // TBT 800-1250 ms and performance ~0.8 on 1-2 runs of 3, on every
        // page including the hub, with script evaluation unchanged (~200 ms).
        // With the GPU process off, 9 of 9 runs on /trends, /trends/london-rent and
        // /trends/rent-finder scored 1.0 (TBT 41-58 ms). A phone composites on a
        // real GPU, so the stall measures the harness, not the page.
        chromeFlags: "--headless=new --no-sandbox --disable-gpu",
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.95, aggregationMethod: "median" }],
        "categories:accessibility": ["error", { minScore: 0.95, aggregationMethod: "median" }],
        "categories:best-practices": ["error", { minScore: 0.95, aggregationMethod: "median" }],
        "categories:seo": ["error", { minScore: 0.95, aggregationMethod: "median" }],
        "largest-contentful-paint": ["error", { maxNumericValue: 1200, aggregationMethod: "median" }],
      },
    },
    upload: {
      target: "filesystem",
      outputDir: ".lighthouseci/reports",
      reportFilenamePattern: "%%PATHNAME%%-%%DATETIME%%-report.%%EXTENSION%%",
    },
  },
}
