import { formatDate } from "@/kit/story/format"

/**
 * Byline: author, the updated date (as <time>) and reading time. The
 * publish date is the page's back row's (<BackRow>, as on /writing/<slug>),
 * so it isn't repeated here. Dates go through formatDate (en-GB, UTC).
 */
export function Byline({
  published,
  updated,
  readingMinutes,
  author = "Kofi Kufuor",
  handle = "0xKofi",
}: {
  /** ISO date, YYYY-MM-DD. */
  published: string
  /** ISO date, YYYY-MM-DD. Shown only when it differs from `published`. */
  updated?: string
  readingMinutes: number
  author?: string
  /** X handle without the @. */
  handle?: string
}) {
  return (
    <div className="k-story-byline">
      <p className="k-story-byline-meta">
        <span>
          By <b>{author}</b>{" "}
          <a href={`https://x.com/${handle}`} rel="author">
            @{handle}
          </a>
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
