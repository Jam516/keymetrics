import type { Metadata } from "next"

import { DayMark } from "@/kit/components/marks"
import { getProjects, projectHref, SERIES_DAYS } from "@/kit/project/load"
import { formatDate } from "@/kit/story/format"

import "./hub.css"

const DESCRIPTION =
  "One data story a day for 20 days: a chart, a finding and the sources behind it, by Kofi Kufuor."

const HUB_CARD_ALT =
  "The 20 days as twenty tiles, each published story's own picture in its day's tile, the rest still empty."

export const metadata: Metadata = {
  title: "20 Days, 20 Data Stories · keymetrics.world",
  description: DESCRIPTION,
  alternates: { canonical: "https://keymetrics.world/20" },
  openGraph: {
    type: "website",
    url: "https://keymetrics.world/20",
    title: "20 Days, 20 Data Stories",
    description: DESCRIPTION,
    siteName: "keymetrics.world",
    images: [{ url: "/20/card", width: 1200, height: 630, alt: HUB_CARD_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@0xKofi",
    images: [{ url: "/20/card", alt: HUB_CARD_ALT }],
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
 * The hub, as /writing: a Fraunces heading and a muted line, then one card
 * per story in the writing page's grid and card style (components/blog-card.tsx),
 * newest day first. Server-rendered, no client JS. Day 0 (the kit's
 * examples) is not listed.
 */
export default function HubPage() {
  const stories = getProjects()
    .filter((p) => p.day >= 1)
    .sort((a, b) => b.day - a.day)
  const live = stories.filter((p) => p.status === "live").length

  return (
    <main className="k-hub">
      <div className="k-hub-head">
        <h1 className="k-hub-title">20 days.</h1>
        <p className="k-hub-lede">
          20 Days, 20 Data Stories: one story a day, each built on public data,
          with the sources and code behind it. {live} of {SERIES_DAYS} live.
        </p>
      </div>

      <ul className="k-hub-grid" aria-label="The stories">
        {stories.map((p) => {
          const href = projectHref(p)
          return (
            <li key={p.slug} className="k-hub-cell">
              <article className="k-hub-card">
                <div className="k-hub-card-head">
                  <DayMark day={p.day} />
                  <a className="k-hub-arrow" href={href} aria-label={`Open Day ${p.day}`} tabIndex={-1}>
                    <ArrowRight />
                  </a>
                </div>
                <a className="k-hub-card-link" href={href}>
                  <h2 className="k-hub-card-title">{p.title}</h2>
                  <span className="k-hub-card-date">
                    {p.published ? (
                      <time dateTime={p.published}>{formatDate(p.published)}</time>
                    ) : p.status === "draft" ? (
                      "Draft"
                    ) : (
                      "Not yet published"
                    )}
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
