import type { ReactNode } from "react"

import { DayMark } from "@/kit/components/marks"

/**
 * Display text with every run of figures ("2.1", "£2,578" → "2,578") in a
 * .k-fig span, which sets no tracking: a display face's negative tracking
 * closes "2.1" up until it reads "21". StoryHeader and the live headline use
 * it; use it for any display-size text that carries a number.
 */
export function Figures({ children }: { children: string }) {
  return (
    <>
      {children.split(/(\d(?:[\d.,]*\d)?)/).map((part, i) =>
        i % 2 ? (
          <span key={i} className="k-fig">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  )
}

export function StoryHeader({
  topic,
  headline,
  dek,
  byline,
  children,
}: {
  topic: string
  /** States the finding, with its number where possible. */
  headline: string
  dek?: ReactNode
  /** Plain-text byline. Omit it when passing a <Byline> (kit/story/byline) as children. */
  byline?: string
  /** Rendered last in the header, e.g. <Byline>. */
  children?: ReactNode
}) {
  return (
    <header>
      <p className="k-kicker">{topic}</p>
      <h1 className="k-headline">
        <Figures>{headline}</Figures>
      </h1>
      {dek ? <p className="k-dek">{dek}</p> : null}
      {byline ? <p className="k-byline">{byline}</p> : null}
      {children}
    </header>
  )
}

/**
 * Every chart sits in this frame: an optional Day mark, a title that states
 * the finding, a subtitle with units and period, an optional note, and a
 * source line with the keymetrics.world / @0xKofi credit so a screenshot
 * still credits it.
 *
 * On a one-thing page (kit/project/story-shell.tsx) the page headline states
 * the finding and the shell's row under the chart carries the source and
 * the back row the Day mark, so the page's one chart omits `title`, `source`
 * and `day`: it keeps its subtitle, note and `alt` (its accessible name).
 */
export function ChartFrame({
  day,
  title,
  subtitle,
  note,
  source,
  alt,
  children,
}: {
  /** A Day N/20 mark: only where the page has no other (not on /20 pages, whose back row has it). */
  day?: number
  /** States the finding. Omit it when the page headline above already does. */
  title?: string
  subtitle: string
  note?: ReactNode
  /** The source line and credit. Omit it when the one-thing shell's credit row sits under the chart. */
  source?: ReactNode
  /** Text alternative that states the finding, for screen readers. */
  alt: string
  children: ReactNode
}) {
  return (
    <figure className="k-chart" aria-label={alt}>
      <figcaption>
        {day ? <DayMark day={day} /> : null}
        {title ? <p className="k-chart-title">{title}</p> : null}
        <p className="k-chart-sub">{subtitle}</p>
      </figcaption>
      {children}
      {note ? <p className="k-chart-note">{note}</p> : null}
      {source ? (
        <footer className="k-chart-foot">
          <span>Source: {source}</span>
          <span className="k-wordmark" aria-label="keymetrics.world, @0xKofi">
            keymetrics.world · @0xKofi
          </span>
        </footer>
      ) : null}
    </figure>
  )
}
