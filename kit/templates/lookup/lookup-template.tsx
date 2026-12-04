import type { ReactNode } from "react"

import { SkinScope, Wordmark } from "@/kit/components/marks"
import { RankedBars, type BarDatum } from "@/kit/components/ranked-bars"
import { ChartFrame } from "@/kit/components/story"
import { formatNum } from "@/kit/numbers/format"
import type { SkinId } from "@/kit/skins"
import { HowIBuiltThis, type BuildCost } from "@/kit/story/how-i-built-this"
import { SourcesDrawer, type Source } from "@/kit/story/sources-drawer"

import { LookupIsland } from "./lookup-island"
import type { LookupIslandProps } from "./types"

import "./lookup-template.css"

export type LookupTemplateProps = LookupIslandProps & {
  day: number
  topic: string
  skin?: SkinId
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
  /** Above the kicker: the "← 20 Days, 20 Data Stories" link on /20 pages. */
  series?: ReactNode
}

/**
 * The Lookup app template (Days 1, 2, 4, 9, 16, 17). The page's one Day N/20
 * mark is the context chart frame's (as on chart-story pages), never above
 * the question. Order, top to bottom:
 * the question and a big input (above the fold at 375px), the reader's
 * result card with its share links, the context chart with their row
 * marked, the story, sources and how it was built.
 *
 * Pages: /<base> (no result) and /<base>/<key> (generateStaticParams and its
 * own generateMetadata), /<base>/<key>/card (the result's 1200×630 social
 * card, a prerendered route handler set as og:image), and /<base>/find (a
 * route handler, lookupFindHandler in ./server) for the JS-off form.
 */
export function LookupTemplate({
  day,
  topic,
  skin = "instrument",
  chart,
  sources,
  methods,
  build,
  children,
  footer,
  series,
  ...island
}: LookupTemplateProps) {
  const format = (v: number) => formatNum(v, island.format)
  return (
    <SkinScope skin={skin} className="k-lt">
      <main className="k-lt-page">
        {series}
        <p className="k-kicker k-lt-kicker">
          <Wordmark />
          <span>{topic}</span>
        </p>
        <LookupIsland {...island} />
        <section className="k-lt-context" aria-label="How every result compares">
          <ChartFrame
            day={day}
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
        <div className="k-lt-end">
          <SourcesDrawer sources={sources} methods={methods} />
          {build ? <HowIBuiltThis tools={build.tools} build={build.cost} code={build.code} /> : null}
          {footer}
        </div>
      </main>
    </SkinScope>
  )
}
