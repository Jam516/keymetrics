import type { ReactNode } from "react"

import { DayMark, Wordmark } from "@/kit/components/marks"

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
      <p className="k-kicker">
        <Wordmark />
        <span>{topic}</span>
      </p>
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
 * Every chart sits in this frame: Day mark, a title that states the finding,
 * a subtitle with units and period, an optional note, and a source line with
 * the keymetrics.world / @0xKofi credit so a screenshot still credits it.
 * A page carries one Day mark: pass `day` to the page's first chart and omit
 * it on the others (their source line still credits keymetrics.world).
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
  /** The page's Day N/20 mark: on the page's first chart only. */
  day?: number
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
        {day ? <DayMark day={day} /> : null}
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
