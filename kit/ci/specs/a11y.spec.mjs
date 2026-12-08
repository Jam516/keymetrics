/*
 * ci:a11y. On every /kit page, /trends, every visible project page and a sample
 * of lookup result pages:
 *
 * 1. axe-core (WCAG 2.0/2.1/2.2 A + AA rules and best practices): zero
 *    violations with impact "serious" or "critical".
 * 2. Every chart has a text alternative that states its finding.
 *    Charts = <figure class="k-chart"> (ChartFrame) and any [role="img"].
 *    Each must have a non-empty accessible name (aria-label, or
 *    aria-labelledby pointing at text). For ChartFrame figures, the name must
 *    also *state a finding*. Heuristic, kept simple on purpose: it contains a
 *    number (a digit, or a number word like "twice"/"half"), or a comparison
 *    word (more, less, higher, cheapest, rose, fell, than, ...). "A chart of
 *    rents by borough" fails; "Westminster rents are three times Bexley's"
 *    passes. A false pass is possible; a topic-only label is not.
 */
import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

import { kitPages, lookupSamples, projects } from "../pages.mjs"

const pages = [
  ...kitPages(),
  "/trends",
  ...projects()
    .filter((p) => p.visible)
    .map((p) => `/trends/${p.slug}`),
  ...lookupSamples(),
]

const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred|thousand|million|billion|trillion|half|halved|third|quarter|twice|double[ds]?|triple[ds]?|tripled|times)\b/i
const COMPARISON_WORDS =
  /\b(more|most|less|least|fewer|fewest|higher|highest|lower|lowest|bigger|biggest|smaller|smallest|larger|largest|greater|greatest|cheaper|cheapest|dearer|dearest|costlier|costliest|above|below|than|rose|rise[sn]?|rising|fell|fall[sn]?|falling|grew|grow[sn]?|growing|drop(ped|s)?|climb(ed|s)?|jump(ed|s)?|surge[ds]?|slump(ed|s)?|increase[ds]?|decrease[ds]?|up|down|ahead|behind|outpace[ds]?|overtake[ns]?|overtook|top|bottom|peak(ed)?|record|only|every|all|none|same|equal|gap|widen(ed|s)?|narrow(ed|s)?)\b/i

/** True when a chart's text alternative states a finding, not just a topic. */
function statesFinding(text) {
  return /\d/.test(text) || NUMBER_WORDS.test(text) || COMPARISON_WORDS.test(text)
}

for (const path of pages) {
  test(`a11y ${path}`, async ({ page }) => {
    // Not "networkidle": live demos poll (and one retries a missing file on purpose).
    const res = await page.goto(path, { waitUntil: "load" })
    expect(res?.status(), `${path} status`).toBe(200)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1000) // let client islands hydrate

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      // MapLibre's WebGL canvas and its attribution control are third-party
      // widgets; the map's text alternative is checked below like any chart.
      .exclude(".maplibregl-ctrl")
      .analyze()
    const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    const found = bad.flatMap((v) =>
      v.nodes.map((n) => `[${v.impact}] ${v.id} at ${n.target.join(" ")}: ${n.failureSummary?.split("\n").slice(1).join(" ").trim()}`)
    )
    expect(found, `serious/critical axe violations on ${path}`).toEqual([])

    const charts = await page.locator('figure.k-chart, [role="img"]').evaluateAll((els) =>
      els.map((el) => {
        const byId = (el.getAttribute("aria-labelledby") ?? "")
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
        const name = (el.getAttribute("aria-label") ?? "").trim() || byId.trim()
        const where = el.className && typeof el.className === "string" ? `${el.tagName.toLowerCase()}.${el.className.split(" ")[0]}` : el.tagName.toLowerCase()
        return { where, name, isChart: el.matches("figure.k-chart") }
      })
    )
    const unnamed = charts.filter((c) => !c.name)
    expect(unnamed, `charts/images without a text alternative on ${path}`).toEqual([])
    const vague = charts.filter((c) => c.isChart && !statesFinding(c.name))
    expect(
      vague.map((c) => `${c.where}: "${c.name}"`),
      `ChartFrame alt text should state the finding (a number or a comparison) on ${path}`
    ).toEqual([])
  })
}
