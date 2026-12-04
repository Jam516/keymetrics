import { DayMark } from "@/kit/components/marks"
import { formatDate } from "@/kit/story/format"

import "./story.css"

/**
 * Byline: the Day N/20 mark, author, published and updated dates (as <time>),
 * and reading time. Dates go through formatDate (en-GB, UTC). `mark={false}`
 * leaves the Day mark out when the page's hero chart carries it.
 */
export function Byline({
  day,
  published,
  updated,
  readingMinutes,
  author = "Kofi Kufuor",
  handle = "0xKofi",
  mark = true,
}: {
  day: number
  /** ISO date, YYYY-MM-DD. */
  published: string
  /** ISO date, YYYY-MM-DD. Shown only when it differs from `published`. */
  updated?: string
  readingMinutes: number
  author?: string
  /** X handle without the @. */
  handle?: string
  /** Show the Day N/20 mark. Default true. */
  mark?: boolean
}) {
  return (
    <div className="k-story-byline">
      {mark ? <DayMark day={day} /> : null}
      <p className="k-story-byline-meta">
        <span>
          By <b>{author}</b>{" "}
          <a href={`https://x.com/${handle}`} rel="author">
            @{handle}
          </a>
        </span>
        <span>
          Published <time dateTime={published}>{formatDate(published)}</time>
        </span>
        {updated && updated !== published ? (
          <span>
            Updated <time dateTime={updated}>{formatDate(updated)}</time>
          </span>
        ) : null}
        <span>{readingMinutes} min read</span>
      </p>
    </div>
  )
}
