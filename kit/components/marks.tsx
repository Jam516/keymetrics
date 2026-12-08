import { HUB_HREF, HUB_NAME } from "@/kit/project/series"
import { formatDate } from "@/kit/story/format"

/** The globe from the site favicon. */
export function Globe({ className = "k-globe" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <ellipse cx="8" cy="8" rx="2.8" ry="6.5" />
      <path d="M1.5 8h13M2.6 4.6h10.8M2.6 11.4h10.8" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <a className="k-wordmark" href="https://keymetrics.world">
      <Globe />
      keymetrics.world
    </a>
  )
}

/**
 * The row above every trend page's header, as /writing/<slug> has "← Writing"
 * and the date: "← Trends · 6 December 2026", back to the hub, then the
 * trend's date (project.json `published`), and "Draft" at the right while it
 * is one. Trends are not numbered. A plain link: no client navigation code.
 */
export function BackRow({ date, status }: { date?: string; status?: string }) {
  return (
    <div className="k-back">
      <span className="k-back-trail">
        <a href={HUB_HREF}>← {HUB_NAME}</a>
        {date ? (
          <>
            <span aria-hidden="true"> · </span>
            <time dateTime={date}>{formatDate(date)}</time>
          </>
        ) : null}
      </span>
      {status ? <span className="k-back-meta">{status}</span> : null}
    </div>
  )
}
