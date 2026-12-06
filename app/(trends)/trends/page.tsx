import type { Metadata } from "next"

import { getTrends, projectHref } from "@/kit/project/load"
import { HUB_HREF, SERIES, SERIES_TAGLINE as TAGLINE } from "@/kit/project/series"
import { formatDate } from "@/kit/story/format"

import "./hub.css"

const HUB_CARD_ALT =
  "0xTrends: each trend's own picture in a tile, newest first, above the line “Insights into underrated global trends, built on public data”."

export const metadata: Metadata = {
  title: `${SERIES} · keymetrics.world`,
  description: TAGLINE,
  alternates: { canonical: `https://keymetrics.world${HUB_HREF}` },
  openGraph: {
    type: "website",
    url: `https://keymetrics.world${HUB_HREF}`,
    title: SERIES,
    description: TAGLINE,
    siteName: "keymetrics.world",
    images: [{ url: `${HUB_HREF}/card`, width: 1200, height: 630, alt: HUB_CARD_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@0xKofi",
    images: [{ url: `${HUB_HREF}/card`, alt: HUB_CARD_ALT }],
  },
}

/** lucide's arrow-right, as the site's cards draw it (components/card-shell.tsx). */
function ArrowRight() {
  return (
    <svg
      className="k-hub-arrow-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  )
}

/**
 * The hub, as /writing: a Fraunces heading and the tagline, then one card per
 * trend in the writing page's grid and card style (components/blog-card.tsx):
 * topic, short title, date, and the finding (the hook). Newest first; trends
 * are not numbered and not a fixed set. Server-rendered, no client JS. The
 * kit's examples (project.json `example`) are not listed.
 */
export default function HubPage() {
  const trends = getTrends()

  return (
    <main className="k-hub">
      <div className="k-hub-head">
        <h1 className="k-hub-title">
          <span className="k-hub-zero">0</span>
          {SERIES.slice(1)}
        </h1>
        <p className="k-hub-lede">{TAGLINE}</p>
      </div>

      <ul className="k-hub-grid" aria-label="The trends">
        {trends.map((p) => {
          const href = projectHref(p)
          return (
            <li key={p.slug} className="k-hub-cell">
              <article className="k-hub-card">
                <div className="k-hub-card-head">
                  <span className="k-mark">{p.topic}</span>
                  <a className="k-hub-arrow" href={href} aria-label={`Open ${p.title}`} tabIndex={-1}>
                    <ArrowRight />
                  </a>
                </div>
                <a className="k-hub-card-link" href={href}>
                  <h2 className="k-hub-card-title">{p.title}</h2>
                  <span className="k-hub-card-date">
                    <time dateTime={p.published}>{formatDate(p.published)}</time>
                    {p.status === "draft" ? " · Draft" : null}
                  </span>
                  <p className="k-hub-card-hook">{p.hook}</p>
                </a>
              </article>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
