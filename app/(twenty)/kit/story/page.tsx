import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { RankedBars } from "@/kit/components/ranked-bars"
import { BackRow } from "@/kit/components/marks"
import { ChartFrame, Figures } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { CopyLink } from "@/kit/share/copy-link"
import { DownloadPng } from "@/kit/share/download-png"
import { rentCard } from "@/kit/share/rent-share"
import { ShareResult } from "@/kit/share/share-result"
import { formatDate, formatPeriod } from "@/kit/story/format"
import { MethodsButton, MethodsDialog } from "@/kit/story/methods-dialog"
import type { Source } from "@/kit/story/sources-drawer"

import "../kit-docs.css"
import "./story-docs.css"

export const metadata: Metadata = {
  title: "Story parts and sharing · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 one-thing page (back row, headline, description, the one chart, Methodology dialog) and sharing (copy link, share a result, download a chart).",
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

const cheapest = ["Bexley", "Croydon", "Havering"]

/** The one-thing page, composed by hand: on /20 pages StoryShell does this from project.json. */
function OneThing() {
  return (
    <div className="d-specimen">
      <article className="d-story">
        <BackRow day={1} date="2026-11-29" />
        <header className="k-os-head">
          <p className="k-kicker">Housing</p>
          {/* An h2 here (the docs page has its h1); StoryShell's headline is the page's h1. */}
          <h2 className="k-headline">
            <Figures>{`A one-bed in Kensington and Chelsea costs ${ratio}× the rent in London's cheapest boroughs`}</Figures>
          </h2>
          <p className="k-os-desc">
            I looked at the rents Londoners actually agreed for a one-bed in
            the year to March 2026. Kensington and Chelsea&rsquo;s median is{" "}
            {gbp(top.value)} a month; Bexley, Croydon and Havering&rsquo;s is{" "}
            {gbp(low.value)}.
          </p>
        </header>
        <div className="k-os-thing">
          <ChartFrame
            subtitle={`Median monthly rent, one-bedroom homes, by borough, ${period}`}
            alt={`Ranked bar chart of median one-bed rent in London's 33 boroughs. Kensington and Chelsea is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low.value)} paid in Bexley, Croydon and Havering.`}
          >
            <RankedBars
              id="story-one-thing"
              data={rent}
              highlight={[top.name]}
              compare={cheapest}
              noun="boroughs"
              format={gbp}
              reference={{ value: londonRent.londonMedian, label: `London median ${gbp(londonRent.londonMedian)}` }}
            />
          </ChartFrame>
        </div>
        <div className="k-os-foot">
          <MethodsButton />
          <p className="k-os-credit">Source: ONS · Apr 2025–Mar 2026</p>
        </div>
        <MethodsDialog
          method={
            <>
              <p>
                Each borough&rsquo;s figure is the median rent agreed for a
                one-bedroom home over the twelve months. Valuation Office Agency
                rent officers collect these rents from letting agents and
                landlords: what tenants pay, not asking prices.
              </p>
              <p>
                The London line is the median of all London records, not the
                middle of the borough medians.
              </p>
            </>
          }
          caveats={
            <ul>
              <li>The ONS notes its sample isn&rsquo;t random: read small gaps between boroughs loosely.</li>
            </ul>
          }
          sources={sources}
          build={{
            tools: [
              { name: "Next.js 16", url: "https://nextjs.org" },
              { name: "Claude Code", url: "https://claude.com/claude-code" },
            ],
            cost: { minutes: buildMinutes },
            code: { href: "https://github.com/Jam516/keymetrics/tree/master/kit", label: "kit/ on GitHub" },
          }}
        />
      </article>

      <aside className="d-side">
        <Note name="<StoryShell>" props="project, methodology?, description? = project.hook, children">
          Every /20 page (kit/project/story-shell.tsx): back row, topic,
          headline (<code>title</code>), description (<code>hook</code>, 1–3
          plain sentences), the one viz or tool (<code>children</code>), the
          Methodology row and the dialog. Lookup uses its parts
          (<code>ShellBackRow</code>, <code>ShellHeader</code>,{" "}
          <code>ShellEnd</code>) in the template&rsquo;s <code>head</code> and{" "}
          <code>end</code> slots.
        </Note>
        <Note name="<BackRow>" props="day?, date?, status?">
          &ldquo;← 20 Days&rdquo;, then the quiet Day N of 20 mark and the
          date (or the status before there is one). The page&rsquo;s only Day
          mark.
        </Note>
        <Note name="<ChartFrame> (the one chart)" props="subtitle, alt, note?, children (no title, source or day)">
          The headline already states the finding, the credit row carries
          the source and the back row the Day mark.
        </Note>
        <Note name="<MethodsButton>" props="id? = 'methodology', label? = 'Methodology'">
          A tiny island. JS off: a link to <code>#methodology</code>. JS on:
          opens the dialog as a modal; Esc, Close and a click on the backdrop
          close it, and focus comes back to the button.
        </Note>
        <Note name="<MethodsDialog>" props="id?, method, caveats?, sources: Source[], build?: {tools, cost?, code}">
          Server-rendered open, as the page&rsquo;s last section, so JS-off
          readers, the fact-check scan and screenshots see it; the island
          closes it on load. Projects give <code>method</code> and{" "}
          <code>caveats</code> from story.tsx <code>methodology()</code>. One
          dialog id per page. Sources and &ldquo;How I built this&rdquo; sit
          inside it.
        </Note>
      </aside>
    </div>
  )
}

/** Sharing, and a chart that is not the page's one thing (so it keeps its title and source). */
function Sharing() {
  const chartId = "story-rent"
  const share = rentCard("hackney")!
  return (
    <div className="d-specimen">
      <article className="d-story">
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
          title={`The priciest borough costs ${ratio}× the cheapest`}
          subtitle={`Median monthly rent, one-bedroom homes, by borough, ${period}`}
          source={`${londonRent.source}. Agreed rents, not asking prices.`}
          alt={`Ranked bar chart of median one-bed rent in London's 33 boroughs. Kensington and Chelsea is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low.value)} paid in Bexley, Croydon and Havering.`}
        >
          <RankedBars
            id={chartId}
            data={rent}
            highlight={[top.name]}
            compare={cheapest}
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
      </article>

      <aside className="d-side">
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
        <Note name="Not used on /20 pages" props="Byline, Caveat, SourcesDrawer, PrevNext, StoryHeader">
          Still in kit/story for older pages and the templates&rsquo; non-/20
          fallbacks, but a one-thing page has no byline, reading time, caveat
          box, sources drawer or prev/next: caveats and sources go in the
          Methodology dialog.
        </Note>
      </aside>
    </div>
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
          Every /20 page is a one-thing page: the back row, a headline, a
          description of one to three plain sentences, the one chart or tool,
          and a Methodology dialog that holds the method, caveats, sources and
          how it was built. Then the ways to share a result. Server-rendered
          except the Methodology button and CopyLink. Demo data: ONS median
          one-bed rents by London borough.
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
              <span className="d-type-sample">{out}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="d-section" aria-labelledby="one-thing">
        <h2 id="one-thing" className="d-h2">
          The one-thing page
        </h2>
        <OneThing />
      </section>

      <section className="d-section" aria-labelledby="sharing">
        <h2 id="sharing" className="d-h2">
          Sharing
        </h2>
        <Sharing />
      </section>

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
