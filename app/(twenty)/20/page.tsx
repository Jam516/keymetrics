import type { Metadata } from "next"

import { SkinScope, Wordmark } from "@/kit/components/marks"
import { SocialCard } from "@/kit/components/social-card"
import { getProjects, projectHref, SERIES_DAYS } from "@/kit/project/load"

import "./hub.css"

const DESCRIPTION =
  "One data story a day for 20 days: a chart, a finding and the sources behind it, by Kofi Kufuor."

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
  },
  twitter: { card: "summary", creator: "@0xKofi" },
}

/** The hub: all 20 days in order. Server-rendered, no client JS. Day 0 (the kit example) is not listed. */
export default function HubPage() {
  const byDay = new Map(getProjects().filter((p) => p.day >= 1).map((p) => [p.day, p]))
  const live = [...byDay.values()].filter((p) => p.status === "live").length
  const days = Array.from({ length: SERIES_DAYS }, (_, i) => i + 1)

  return (
    <main className="k-hub">
      <header className="k-hub-strip">
        <p className="k-kicker">
          <Wordmark />
          <span>Series</span>
        </p>
        {/* Non-breaking spaces hold "20 Days," and "20 Data Stories" together:
            at 375 px it breaks after the comma, never inside either half. */}
        <h1 className="k-hub-title">{"20\u00a0Days, 20\u00a0Data\u00a0Stories"}</h1>
        <p className="k-hub-lede">
          One story a day for twenty days, each built on public data: a chart,
          the finding, and the sources and code behind it.
        </p>
        <div className="k-hub-meta">
          <p className="k-hub-by">
            By <b>Kofi Kufuor</b>. Each day&apos;s story is posted on X as it
            goes live:{" "}
            <a className="k-hub-follow" href="https://x.com/0xKofi" rel="author">
              Follow @0xKofi on X <span aria-hidden="true">→</span>
            </a>
          </p>
          {/* The Day mark's segments, counting stories that are live. Neutral
              (ink, not the accent) until the first one is. */}
          <p
            className="k-day k-hub-progress"
            data-none={live === 0 ? "" : undefined}
            role="img"
            aria-label={`${live} of ${SERIES_DAYS} stories live`}
          >
            <span className="k-day-segs" aria-hidden="true">
              {days.map((d) => (
                <i key={d} data-on={d <= live ? "" : undefined} />
              ))}
            </span>
            <span aria-hidden="true">
              {live} of {SERIES_DAYS} live
            </span>
          </p>
        </div>
      </header>

      <ol className="k-hub-grid" aria-label="The 20 days">
        {days.map((d) => {
          const p = byDay.get(d)
          if (!p)
            return (
              <li key={d} className="k-hub-slot" data-empty="">
                <span className="k-hub-tile">
                  {/* One label per tile: the big numeral, read as "Day N". */}
                  <span className="k-hub-num">
                    <span className="k-hub-vh">Day </span>
                    {String(d).padStart(2, "0")}
                  </span>
                  <span className="k-hub-status">Coming</span>
                </span>
              </li>
            )
          const isLive = p.status === "live"
          return (
            <li key={d} className="k-hub-slot">
              <a className="k-hub-card" href={projectHref(p)}>
                {/* The card in HTML (the same CardSpec and skin slots as the
                    PNG at /20/<slug>/card), not the PNG: text paints with the
                    page, so no image download is the hub's LCP. As an image,
                    a lazy 1200x630 PNG was the LCP element at 2.6 s. */}
                <SkinScope skin={p.skin} className="k-hub-og">
                  <SocialCard day={p.day} {...p.card} skin={p.skin} />
                </SkinScope>
                <span className="k-hub-row">
                  <span className="k-hub-day">Day {d}</span>
                  <span className="k-hub-status" data-live={isLive ? "" : undefined}>
                    {isLive ? "Live" : "In progress"}
                  </span>
                </span>
                <span className="k-hub-card-title">{p.title}</span>
                <span className="k-hub-hook">{p.hook}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </main>
  )
}
