import type { Metadata } from "next"

import { getProject, projectHref } from "@/kit/project/load"
import type { TemplateId } from "@/kit/project/types"

import "../kit-docs.css"
import "./templates.css"

export const metadata: Metadata = {
  title: "Templates · Kit · 0xTrends",
  description:
    "The story templates for /trends pages: chart story, scrolly, lookup, live and map story, with live examples where they exist.",
  robots: { index: false },
}

// The chart-story example is a draft project: linked only where it is
// visible (previews and dev), never to a production 404.
const rent = getProject("london-rent")

/** One line per template; `href` only where a working example exists. */
const templates: { id: TemplateId; name: string; line: string; href?: string; example?: string }[] = [
  {
    id: "chart-story",
    name: "Chart story",
    line: "One chart under the headline and description, then the Methodology button and dialog. The tether trend is one.",
    href: rent ? projectHref(rent) : undefined,
    example: "Kit example: London one-bed rents",
  },
  {
    id: "scrolly",
    name: "Scrolly",
    line: "A sticky chart that changes step by step as the reader scrolls through a sentence or two per step.",
    href: "/kit/templates/scrolly",
    example: "Five-step essay on London rents",
  },
  {
    id: "lookup",
    name: "Lookup",
    line: "The tool is the one thing: the reader finds their own row (borough, product, country), then the wider picture. Each result has its own page and card. Rows ship inline, as partitioned files, or remote (partition files on a data host, result pages rendered on demand).",
    href: "/kit/templates/lookup",
    example: "London borough rents (also /kit/templates/lookup/partitioned and /remote)",
  },
  {
    id: "live",
    name: "Live",
    line: "A snapshot-fed ticker, status banner and history line that refresh without a rebuild.",
    href: "/kit/live",
    example: "LiveDashboard on /kit/live",
  },
  {
    id: "map-story",
    name: "Map story",
    line: "A full-bleed map that the story moves across, with a static choropleth for JS-off readers.",
    href: "/kit/maps",
    example: "MapStory on /kit/maps",
  },
]

export default function TemplatesPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /trends · kit / templates</p>
        <h1 className="d-title">Templates</h1>
        <p className="d-lede">
          Each project names one in the <code>template</code>{" "}
          field of its project.json. Pages are served at /trends/&lt;slug&gt;, and every
          one is a one-thing page (kit/project/story-shell.tsx): the back row
          (&ldquo;← 0xTrends&rdquo; and the date), the short title
          (<code>title</code>, 2–4 words), the finding in one to three plain
          sentences (<code>hook</code>), the one viz or
          tool, then a Methodology button and source credit, with the method,
          caveats, sources and build in the Methodology dialog (story.tsx{" "}
          <code>methodology()</code>). See it on <a href="/kit/story">/kit/story</a>.
        </p>
      </header>
      <ul className="t-list" aria-label="Templates">
        {templates.map((t) => (
          <li key={t.id}>
            <p className="t-name">
              {t.name} <code>{t.id}</code>
            </p>
            <p className="t-line">{t.line}</p>
            <p className="t-ex">
              {t.href ? (
                <a className="t-ex-link" href={t.href}>
                  <span className="t-ex-k">Example</span>
                  <span className="t-ex-text">{t.example}</span>
                  <span className="t-ex-arrow" aria-hidden="true">→</span>
                </a>
              ) : (
                "Example in progress"
              )}
            </p>
          </li>
        ))}
      </ul>
    </main>
  )
}
