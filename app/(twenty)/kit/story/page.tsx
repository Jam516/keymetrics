import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { SkinScope } from "@/kit/components/marks"
import { RankedBars } from "@/kit/components/ranked-bars"
import { ChartFrame, StoryHeader } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { CopyLink } from "@/kit/share/copy-link"
import { DownloadPng } from "@/kit/share/download-png"
import { rentCard } from "@/kit/share/rent-share"
import { ShareResult } from "@/kit/share/share-result"
import { Byline } from "@/kit/story/byline"
import { Caveat } from "@/kit/story/caveat"
import { formatDate, formatPeriod } from "@/kit/story/format"
import { HowIBuiltThis } from "@/kit/story/how-i-built-this"
import { PrevNext } from "@/kit/story/prev-next"
import { SourcesDrawer, type Source } from "@/kit/story/sources-drawer"
import { houseSkinIds, skinDay, skins, type SkinId } from "@/kit/skins"

import "../kit-docs.css"
import "./story-docs.css"

export const metadata: Metadata = {
  title: "Story parts and sharing · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 story parts (byline, sources, caveat, how I built this, prev/next) and sharing (copy link, share a result, download a chart).",
  robots: { index: false },
}

const SITE = "https://keymetrics.world"
const rent = londonRent.rows
const top = rent.find((r) => r.name === "Kensington and Chelsea")!
const low = rent.find((r) => r.name === "Bexley")!
const ratio = (top.value / low.value).toFixed(1)
const period = formatPeriod("2025-04", "2026-03")

const sources: Source[] = [
  {
    name: "ONS, Private rental market in London: April 2025 to March 2026",
    url: "https://www.ons.gov.uk/economy/inflationandpriceindices/adhocs/3389privaterentalmarketinlondonapril2025tomarch2026",
    period,
    retrieved: "2026-11-29",
    licence: londonRent.licence,
    note: `Published ${formatDate("2026-04-27")}. Median of agreed one-bedroom rents by borough.`,
  },
]

const methods =
  "These are agreed rents that Valuation Office Agency rent officers collected from letting agents and landlords, not asking prices from listing sites. Housing Benefit tenancies are left out and counts are rounded to the nearest 10. Each borough's figure is the median one-bedroom rent for the twelve months; the London figure is the median across all of London's records, not the middle of the 33 borough medians."

/** The one published day this kit can point to with real data. */
const rentDay = {
  day: 1,
  title: "What a one-bed costs in London",
  hook: `Kensington and Chelsea's median one-bed rent is ${ratio}× Bexley's: ${gbp(top.value)} against ${gbp(low.value)}.`,
  href: "/writing/london-one-bed-rent",
}


/** Wall-clock time this kit area took, worktree to final build (17:12–17:30 UTC, 3 Dec 2026). Tokens not metered. */
const buildMinutes = 18

function Note({ name, props, children }: { name: string; props: string; children: React.ReactNode }) {
  return (
    <div className="d-propnote">
      <p className="d-label">
        <b>{name}</b>
      </p>
      <code className="d-props">{props}</code>
      <p className="d-note">{children}</p>
    </div>
  )
}

function Specimen({ skin }: { skin: SkinId }) {
  const day = skinDay[skin]
  const chartId = `story-rent-${skin}`
  const share = rentCard("hackney")!
  return (
    <SkinScope skin={skin} className="d-specimen">
      <article className="d-story">
        <StoryHeader
          topic="Housing"
          headline={`A one-bed in Kensington and Chelsea costs ${ratio}× what it does in Bexley, Croydon or Havering`}
          dek={`Across London's 33 boroughs, the median agreed rent runs from ${gbp(low.value)} a month to ${gbp(top.value)}.`}
        >
          <Byline day={day} published="2026-11-29" updated="2026-12-03" readingMinutes={4} />
        </StoryHeader>

        <Caveat>
          The ONS notes the sample isn&rsquo;t random, so read small gaps
          between boroughs loosely. A {gbp(25)} difference is not a finding.
        </Caveat>

        <Lookup
          chartId={chartId}
          items={rent}
          param="b"
          label="How does your borough compare?"
          placeholder="Your borough"
          hint="Start typing: Hackney, Croydon, Camden…"
          unit="/month"
          median={{ value: londonRent.londonMedian, label: "London's median" }}
          numberFormat={{ style: "currency", currency: "GBP", maximumFractionDigits: 0 }}
          path="keymetrics.world/kit/story"
        />
        <div className="d-row">
          <CopyLink canonical={`${SITE}/kit/story`} />
        </div>

        <ChartFrame
          day={day}
          title={`The priciest borough costs ${ratio}× the cheapest`}
          subtitle={`Median monthly rent, one-bedroom homes, by borough, ${period}`}
          source={`${londonRent.source}. Agreed rents, not asking prices.`}
          alt={`Ranked bar chart of median one-bed rent in London's 33 boroughs. Kensington and Chelsea is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low.value)} paid in Bexley, Croydon and Havering.`}
        >
          <RankedBars
            id={chartId}
            data={rent}
            highlight={[top.name]}
            compare={["Bexley", "Croydon", "Havering"]}
            noun="boroughs"
            format={gbp}
            reference={{
              value: londonRent.londonMedian,
              label: `London median ${gbp(londonRent.londonMedian)}`,
            }}
            bracket={{
              from: low.value,
              to: top.value,
              label: (
                <>
                  <b>{ratio}×</b> +{gbp(top.value - low.value)} a month
                </>
              ),
              note: `${ratio}× the cheapest`,
            }}
          />
        </ChartFrame>
        <div className="d-row">
          <DownloadPng href="/kit/share/rent-chart" filename="london-one-bed-rent-keymetrics.png" />
        </div>

        <h2 className="d-label">Share a result</h2>
        <ShareResult
          text={share.post}
          url={`${SITE}/kit/story?b=hackney`}
          image={{ src: "/kit/share/rent/hackney", alt: share.alt }}
        />

        <SourcesDrawer sources={sources} methods={methods} open={skin === "terminal"} />

        <HowIBuiltThis
          tools={[
            { name: "Next.js 16", url: "https://nextjs.org" },
            { name: "next/og" },
            { name: "Claude Code", url: "https://claude.com/claude-code" },
          ]}
          build={{ minutes: buildMinutes }}
          code={{ href: "https://github.com/Jam516/keymetrics/tree/master/kit", label: "kit/ on GitHub" }}
        />

        {/* Day 1 has no previous day and no published next one: PrevNext renders nothing. */}
        <PrevNext prev={skin === "terminal" ? rentDay : undefined} />
      </article>

      <aside className="d-side">
        <Note
          name="<Byline>"
          props="day, published, updated?, readingMinutes, author?, handle?"
        >
          Day mark, author and X handle, dates as &lt;time&gt; via{" "}
          <code>formatDate()</code>. Updated shows only if it differs. Pass it as
          children of <code>&lt;StoryHeader&gt;</code> and drop its{" "}
          <code>byline</code> string.
        </Note>
        <Note name="<Caveat>" props="label? = 'Caveat', children">
          One style: icon plus label, ink rule. Never colour alone.
        </Note>
        <Note name="<CopyLink>" props="canonical, label?">
          Island. Copies <code>canonical</code> plus the live query, so a
          lookup (<code>?b=hackney</code>) travels with it. JS off or no
          clipboard: a read-only input to select.
        </Note>
        <Note name="<DownloadPng>" props="href, filename, label?, size?">
          A <code>download</code> link to a route handler that renders the
          chart with next/og at 1600×900, credit included.
        </Note>
        <Note name="<ShareResult>" props="text, url, image: {src, alt}, label?">
          X intent (<code>x.com/intent/post?text=&amp;url=</code>) plus the
          result&rsquo;s own card from <code>/kit/share/rent/[borough]</code>{" "}
          (33 PNGs, prerendered). Use the same image as the result page&rsquo;s
          og:image.
        </Note>
        <Note name="<SourcesDrawer>" props="sources: {name, url, period, retrieved, licence, note?}[], methods, summary?, open?">
          Native &lt;details&gt;: no JS. Format <code>period</code> with{" "}
          <code>formatPeriod()</code>.
        </Note>
        <Note name="<HowIBuiltThis>" props="tools: {name, url?}[], build: {minutes, tokens?, usd?}, code: {href, label?}">
          The cost line appears only when tokens or usd are given. Time here is
          this kit area&rsquo;s real build time; tokens were not metered.
        </Note>
        <Note name="<PrevNext>" props="prev?: DayEntry, next?: DayEntry">
          <code>DayEntry = {"{day, title, hook, href}"}</code>. Either side may
          be missing; renders nothing if both are. Only Day 1 has a real entry
          so far, so the Terminal specimen shows a lone “previous”.
        </Note>
      </aside>
    </SkinScope>
  )
}

const dateExamples: [string, string][] = [
  ['formatDate("2026-04-27")', formatDate("2026-04-27")],
  ['formatDate("2026-04-27", "short")', formatDate("2026-04-27", "short")],
  ['formatPeriod("2025-04", "2026-03")', formatPeriod("2025-04", "2026-03")],
  ['formatPeriod("2026-01", "2026-03")', formatPeriod("2026-01", "2026-03")],
  ['formatPeriod("2026-11-29", "2026-12-03")', formatPeriod("2026-11-29", "2026-12-03")],
]

export default function StoryKitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit / story</p>
        <h1 className="d-title">Story parts and sharing</h1>
        <p className="d-lede">
          The pieces around every chart: byline, caveat, sources, how it was
          built, the way to the next day, and the ways to share a result. All
          server-rendered except CopyLink. Demo data: ONS median one-bed rents
          by London borough.
        </p>
      </header>

      <section className="d-section" aria-labelledby="dates">
        <h2 id="dates" className="d-h2">
          Dates
        </h2>
        <p className="d-note">
          One formatter, <code>kit/story/format.ts</code>: en-GB, UTC, en dash
          in ranges, shared parts collapsed.
        </p>
        <ul className="d-type d-dates">
          {dateExamples.map(([call, out]) => (
            <li key={call} className="d-type-row">
              <code>{call}</code>
              <span className="d-type-sample d-type-mono">{out}</span>
            </li>
          ))}
        </ul>
      </section>

      {houseSkinIds.map((id) => (
        <section key={id} className="d-section" aria-labelledby={`story-${id}`}>
          <h2 id={`story-${id}`} className="d-h2">
            Skin: {skins[id].name}
          </h2>
          <p className="d-note">{skins[id].spirit}</p>
          <Specimen skin={id} />
        </section>
      ))}

      <section className="d-section" aria-labelledby="pngs">
        <h2 id="pngs" className="d-h2">
          PNG routes
        </h2>
        <p className="d-note">
          <code>/kit/share/rent/[borough]</code>: 1200×630 card per borough
          against London&rsquo;s cheapest (joint cheapest boroughs compare
          with the median). <code>/kit/share/rent-chart</code>: the ranked
          chart at 1600×900. Both prerendered at build time.
        </p>
        <div className="d-cards">
          {["kensington-and-chelsea", "bexley", "hammersmith-and-fulham"].map((slug) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={slug}
              src={`/kit/share/rent/${slug}`}
              alt={rentCard(slug)!.alt}
              width={1200}
              height={630}
              loading="lazy"
            />
          ))}
        </div>
      </section>
    </main>
  )
}
