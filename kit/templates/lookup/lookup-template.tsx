import type { ReactNode } from "react"

import { RankedBars, type BarDatum } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import { formatNum } from "@/kit/numbers/format"
import { HowIBuiltThis, type BuildCost } from "@/kit/story/how-i-built-this"
import { SourcesDrawer, type Source } from "@/kit/story/sources-drawer"

import { LookupIsland } from "./lookup-island"
import type { LookupIslandProps } from "./types"

export type LookupTemplateProps = LookupIslandProps & {
  day: number
  topic: string
  /** The context chart: every row ranked, the reader's row marked. */
  chart: {
    title: string
    subtitle: string
    source: ReactNode
    alt: string
    note?: ReactNode
    /** Rows with `key` set, so the island can mark the reader's row. */
    rows: BarDatum[]
    /** The one row in the accent. */
    highlight?: string[]
    /** Comparison rows, in dark ink (e.g. the cheapest). */
    compare?: string[]
    reference?: { value: number; label: string }
    bracket?: { from: number; to: number; label: ReactNode; fromLabel?: ReactNode; toLabel?: ReactNode; note?: ReactNode }
    /** Plural noun for the phone "Show all N …" toggle. Default: the lookup's noun + "s". */
    noun?: string
  }
  sources: Source[]
  methods: ReactNode
  /** "How I built this"; `cost` is omitted when the project has no cost.json yet (Tools and Code still show). */
  build?: { tools: { name: string; url?: string }[]; cost?: BuildCost; code: { href: string; label?: string } }
  /** The story under the chart. */
  children?: ReactNode
  /** Anything after "How I built this", e.g. <PrevNext>. */
  footer?: ReactNode
  /** Above the kicker: the back row ("← 20 Days" and the date) on /20 pages. */
  series?: ReactNode
  /**
   * The page's top: on /20 pages the one-thing shell's back row and header
   * (kit/project/story-shell.tsx). Replaces `series` and the topic kicker.
   */
  head?: ReactNode
  /** The page's end: on /20 pages the shell's Methodology row and dialog. Replaces the drawer, build and footer. */
  end?: ReactNode
}

/**
 * The Lookup app template (Days 1, 2, 4, 9, 16, 17). On /20 pages it is a
 * one-thing page whose one thing is the tool: `head` (the shell's back row,
 * with the page's one Day N/20 mark, and on the landing page the headline
 * and description), the question and a big input, the reader's result card
 * with its share links, the context chart with their row marked, anything
 * under the tool (landing page only), then `end` (the Methodology row and
 * dialog). Without `head`/`end` (older demos) the context chart carries the
 * Day mark and the page ends with the sources drawer and how it was built.
 *
 * Pages: /<base> (no result) and /<base>/<key> (generateStaticParams and its
 * own generateMetadata), /<base>/<key>/card (the result's 1200×630 social
 * card, a prerendered route handler set as og:image), and /<base>/find (a
 * route handler, lookupFindHandler in ./server) for the JS-off form.
 */
export function LookupTemplate({
  day,
  topic,
  chart,
  sources,
  methods,
  build,
  children,
  footer,
  series,
  head,
  end,
  ...island
}: LookupTemplateProps) {
  const format = (v: number) => formatNum(v, island.format)
  return (
    <main className="k-lt-page">
        {head ?? (
          <>
            {series}
            <p className="k-kicker k-lt-kicker">{topic}</p>
          </>
        )}
        <LookupIsland {...island} />
        <section className="k-lt-context" aria-label="How every result compares">
          <ChartFrame
            day={head ? undefined : day}
            title={chart.title}
            subtitle={chart.subtitle}
            note={chart.note}
            source={chart.source}
            alt={chart.alt}
          >
            <RankedBars
              id={island.chartId}
              data={chart.rows}
              highlight={chart.highlight}
              compare={chart.compare}
              format={format}
              reference={chart.reference}
              bracket={chart.bracket}
              you={island.initial?.key}
              noun={chart.noun ?? `${island.noun}s`}
            />
          </ChartFrame>
        </section>
        {children ? <div className="k-lt-story">{children}</div> : null}
        {end ?? (
          <div className="k-lt-end">
            <SourcesDrawer sources={sources} methods={methods} />
            {build ? <HowIBuiltThis tools={build.tools} build={build.cost} code={build.code} /> : null}
            {footer}
          </div>
        )}
    </main>
  )
}
