import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { BackRow } from "@/kit/components/marks"
import { RankedBars } from "@/kit/components/ranked-bars"
import { SocialCard } from "@/kit/components/social-card"
import { ChartFrame, StoryHeader } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { categorical, diverging, sequential } from "@/kit/palettes"

import "./kit-docs.css"

export const metadata: Metadata = {
  title: "Kit · 0xTrends",
  description:
    "Living documentation for the keymetrics.world /trends design system: tokens, chart grammar and components.",
  robots: { index: false },
}

const rent = londonRent.rows
const top = rent.find((r) => r.name === "Kensington and Chelsea")!
const cheapest = ["Bexley", "Croydon", "Havering"]
const low = rent.find((r) => r.name === "Bexley")!
const ratio = (top.value / low.value).toFixed(1)


/** The area docs pages, linked from the top of /kit. */
const areas = [
  ["/kit/charts", "Charts", "Line, column, dumbbell, scatter, waterfall and small multiples, server-rendered with zero client JS."],
  ["/kit/numbers", "Numbers", "Big stats, count-ups, delta badges, live counters and a bar-chart race."],
  ["/kit/story", "Story", "The parts around every chart: byline, caveat, sources, how it was built, prev/next and sharing."],
  ["/kit/table", "Table", "A sortable, searchable data table with windowing and sparklines."],
  ["/kit/live", "Live", "Snapshot-fed ticker, status banner, history line and the LiveDashboard template."],
  ["/kit/maps", "Maps", "A static Choropleth and the full-bleed MapLibre MapStory template."],
  ["/kit/share", "Share cards", "The social card at 1200×630, 1600×900 and 1080×1350."],
  ["/kit/templates", "Templates", "The five story templates a project can name, with live examples."],
  ["/kit/templates/scrolly", "Scrolly", "A sticky chart that changes step by step as the reader scrolls."],
  ["/kit/templates/lookup", "Lookup", "Find your own row, with a shareable page and card per result."],
] as const

const neutrals = [
  ["--k-paper", "Paper"],
  ["--k-panel", "Panel (cards)"],
  ["--k-rule", "Rule"],
  ["--k-grey", "Context grey"],
  ["--k-muted", "Muted text"],
  ["--k-ink-2", "Ink 2"],
  ["--k-ink", "Ink"],
] as const

/** Change colours: used only when a component is told which direction is better. */
const changeTokens = [
  ["--k-good", "Good change"],
  ["--k-bad", "Bad change"],
] as const

const accentTokens = [
  ["--k-accent", "Accent (marks)"],
  ["--k-accent-ink", "Accent (text)"],
  ["--k-accent-soft", "Accent (tint)"],
] as const

const typeScale = [
  ["--k-text-hero", "Headline", "display"],
  ["--k-text-2xl", "Big number", "display"],
  ["--k-text-xl", "Lead", "text"],
  ["--k-text-lg", "Dek", "text"],
  ["--k-text-base", "Body", "text"],
  ["--k-text-sm", "Meta, kicker", "text"],
  ["--k-text-xs", "Source line", "text"],
] as const

function Swatch({ token, label }: { token: string; label: string }) {
  return (
    <li className="d-swatch">
      <span className="d-chip" style={{ background: `var(${token})` }} />
      <span className="d-swatch-name">{label}</span>
      <code>{token}</code>
    </li>
  )
}

function Specimen() {
  const chartId = "rent-specimen"
  return (
    <div className="d-specimen">
      <article className="d-story">
        <StoryHeader
          topic="Housing"
          headline="A one-bed in Kensington and Chelsea costs twice what it does in Bexley, Croydon or Havering"
          dek={`Across London's 33 boroughs, the median agreed rent runs from ${gbp(low.value)} a month to ${gbp(top.value)}. The middle borough pays ${gbp(londonRent.londonMedian)}.`}
          byline="By Kofi Kufuor · Data: Apr 2025–Mar 2026"
        />
        <Lookup
          chartId={chartId}
          items={rent}
          param="b"
          label="How does your borough compare?"
          placeholder="Your borough"
          hint="Start typing: Hackney, Croydon, Camden…"
          unit="/month"
          median={{ value: londonRent.londonMedian, label: "London's median" }}
          numberFormat={{
            style: "currency",
            currency: "GBP",
            maximumFractionDigits: 0,
          }}
          path="keymetrics.world/trends/rent"
        />
        <ChartFrame
          title={`The priciest borough costs ${ratio}× the cheapest`}
          subtitle="Median monthly rent, one-bedroom homes, by borough, Apr 2025–Mar 2026"
          note={`Bexley, Croydon and Havering are joint cheapest at ${gbp(low.value)}.`}
          source={`${londonRent.source}. Agreed rents, not asking prices.`}
          alt={`Ranked bar chart of median one-bed rent in London's 33 boroughs. Kensington and Chelsea is highest at ${gbp(top.value)} a month, ${ratio} times the ${gbp(low.value)} paid in the joint cheapest boroughs, Bexley, Croydon and Havering. The London median is ${gbp(londonRent.londonMedian)}.`}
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
      </article>
      <aside className="d-side">
        {/* Story cards are the kit's frame around the project's own visual (/kit/share);
            a lookup's result pages keep this number card. */}
        <p className="d-label">Lookup result card, 1200×630</p>
        <SocialCard
          date="2026-12-06"
          before="A one-bed in Kensington & Chelsea costs"
          big={ratio}
          suffix="×"
          after="London’s cheapest rent"
          bars={[
            { label: "K&C", value: top.value, display: gbp(top.value), hi: true },
            { label: `${cheapest.length} cheapest`, value: low.value, display: gbp(low.value) },
          ]}
          source="ONS · Apr 2025–Mar 2026"
          alt={`A one-bed in Kensington and Chelsea costs ${ratio} times the rent in Bexley, Croydon or Havering: ${gbp(top.value)} against ${gbp(low.value)} a month.`}
        />
      </aside>
    </div>
  )
}

export default function KitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /trends · design system</p>
        <h1 className="d-title">The kit</h1>
        <p className="d-lede">
          One look for every trend, and it is keymetrics.world&apos;s: the
          site&apos;s header and footer, Inter for text, Fraunces for display
          headings and big numbers, and the writing reports&apos; blue for data.
          Grid, type scale, chart grammar, byline, source block and the
          &ldquo;← 0xTrends&rdquo; back row are fixed for the whole series; a
          project never restyles them. Every demo uses real data: ONS median
          one-bed rents by London borough.
        </p>
        <nav className="d-areas" aria-label="Kit areas">
          <h2 className="d-h3">Areas</h2>
          <ul>
            {areas.map(([href, name, desc]) => (
              <li key={href}>
                <a href={href}>{name}</a>
                <span>{desc}</span>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <section className="d-section" aria-labelledby="foundations">
        <h2 id="foundations" className="d-h2">
          Foundations
        </h2>
        <h3 className="d-h3">Neutrals</h3>
        <ul className="d-swatches">
          {neutrals.map(([t, l]) => (
            <Swatch key={t} token={t} label={l} />
          ))}
        </ul>
        <h3 className="d-h3">Change (only with <code>better</code>)</h3>
        <ul className="d-swatches">
          {changeTokens.map(([t, l]) => (
            <Swatch key={t} token={t} label={l} />
          ))}
        </ul>
        <h3 className="d-h3">Data accent</h3>
        <ul className="d-swatches">
          {accentTokens.map(([t, l]) => (
            <Swatch key={t} token={t} label={l} />
          ))}
        </ul>
        <h3 className="d-h3">Type</h3>
        <ul className="d-type">
          {typeScale.map(([t, l, f]) => (
            <li key={t} className="d-type-row">
              <code>{t}</code>
              <span
                className={`d-type-sample d-type-${f}`}
                style={{ fontSize: `var(${t})` }}
              >
                {l}: £2,578 in 2026
              </span>
            </li>
          ))}
        </ul>
        <p className="d-note">
          Inter for text, UI and data; Fraunces light for headlines and big
          numbers, as on keymetrics.world and its writing pages. Every number
          uses tabular figures. Reading column: <code>--k-column</code>{" "}
          (760 px, the writing pages&apos;). Motion: 180 ms ease-out, off
          under <code>prefers-reduced-motion</code>.
        </p>
      </section>

      <section className="d-section" aria-labelledby="palettes">
        <h2 id="palettes" className="d-h2">
          Chart palettes
        </h2>
        <p className="d-note">
          Validated against white with the dataviz palette checker: lightness
          band, chroma floor, colour-blind separation on all pairs, and contrast.
          Default chart: one highlight (the reports&apos; blue) against grey. Categorical stops at four
          hues; a fifth series folds into “Other” or small multiples.
        </p>
        <h3 className="d-h3">Categorical</h3>
        <ul className="d-ramp">
          {categorical.map((c) => (
            <li key={c}>
              <span style={{ background: c }} />
              <code>{c}</code>
            </li>
          ))}
        </ul>
        <h3 className="d-h3">Sequential</h3>
        <ul className="d-ramp">
          {sequential.map((c) => (
            <li key={c}>
              <span style={{ background: c }} />
              <code>{c}</code>
            </li>
          ))}
        </ul>
        <h3 className="d-h3">Diverging</h3>
        <ul className="d-ramp">
          {diverging.map((c) => (
            <li key={c}>
              <span style={{ background: c }} />
              <code>{c}</code>
            </li>
          ))}
        </ul>
      </section>

      <section className="d-section" aria-labelledby="mark">
        <h2 id="mark" className="d-h2">
          The series mark
        </h2>
        <p className="d-note">
          Trends are not numbered. Every page opens with the back row:
          &ldquo;← 0xTrends&rdquo; to the hub, then the trend&apos;s date
          (project.json <code>published</code>), and &ldquo;Draft&rdquo; at
          the right while it is one. The social cards carry the same series
          name and date at the top.
        </p>
        <div className="d-marks">
          <BackRow date="2026-12-06" />
          <BackRow date="2026-12-06" status="Draft" />
        </div>
      </section>

      <section className="d-section" aria-labelledby="specimen">
        <h2 id="specimen" className="d-h2">
          Specimen
        </h2>
        <p className="d-note">A story header, a lookup, a chart and its social card.</p>
        <Specimen />
      </section>
    </main>
  )
}
