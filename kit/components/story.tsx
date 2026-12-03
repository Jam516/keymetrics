import type { ReactNode } from "react"

import { DayMark, Wordmark } from "@/kit/components/marks"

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
      <p className="k-kicker">
        <Wordmark />
        <span>{topic}</span>
      </p>
      <h1 className="k-headline">{headline}</h1>
      {dek ? <p className="k-dek">{dek}</p> : null}
      {byline ? <p className="k-byline">{byline}</p> : null}
      {children}
    </header>
  )
}

/**
 * Every chart sits in this frame: Day mark, a title that states the finding,
 * a subtitle with units and period, an optional note, and a source line with
 * the keymetrics.world / @0xKofi credit so a screenshot still credits it.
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
  day: number
  title: string
  subtitle: string
  note?: ReactNode
  source: ReactNode
  /** Text alternative that states the finding, for screen readers. */
  alt: string
  children: ReactNode
}) {
  return (
    <figure className="k-chart" aria-label={alt}>
      <figcaption>
        <DayMark day={day} />
        <p className="k-chart-title">{title}</p>
        <p className="k-chart-sub">{subtitle}</p>
      </figcaption>
      {children}
      {note ? <p className="k-chart-note">{note}</p> : null}
      <footer className="k-chart-foot">
        <span>Source: {source}</span>
        <span className="k-wordmark" aria-label="keymetrics.world, @0xKofi">
          keymetrics.world · @0xKofi
        </span>
      </footer>
    </figure>
  )
}
