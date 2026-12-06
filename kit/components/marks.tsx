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

/** The series mark: "Day N of 20", quiet muted text. The same on every day. */
export function DayMark({ day }: { day: number }) {
  return <span className="k-day">Day {day} of 20</span>
}

/**
 * The row above every /20 page's header, as /writing/<slug> has "← Writing"
 * and the date: "← 20 Days" back to the hub, then the quiet "Day N of 20"
 * mark (`day`) and the publish date (or the status, before there is one).
 * A plain link: no client navigation code.
 */
export function BackRow({ date, status, day }: { date?: string; status?: string; day?: number }) {
  return (
    <div className="k-back">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/20">← 20 Days</a>
      <span className="k-back-meta">
        {day ? <DayMark day={day} /> : null}
        {date ? <time dateTime={date}>{formatDate(date)}</time> : status ? <span>{status}</span> : null}
      </span>
    </div>
  )
}
