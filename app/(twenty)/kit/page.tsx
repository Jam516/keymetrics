import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { DayMark, SkinScope } from "@/kit/components/marks"
import { RankedBars } from "@/kit/components/ranked-bars"
import { SocialCard } from "@/kit/components/social-card"
import { ChartFrame, StoryHeader } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { categorical, diverging, sequential } from "@/kit/palettes"
import { houseSkinIds, skinDay, skins, type SkinId } from "@/kit/skins"

import "./kit-docs.css"

export const metadata: Metadata = {
  title: "Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the keymetrics.world /20 design system: tokens, chart grammar, components and skins.",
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
  ["/kit/share", "Share cards", "The social card in every skin at 1200×630, 1600×900 and 1080×1350."],
  ["/kit/skins", "Skins", "The same sample story in all five skins."],
  ["/kit/templates", "Templates", "The five story templates a project can name, with live examples."],
  ["/kit/templates/scrolly", "Scrolly", "A sticky chart that changes step by step as the reader scrolls."],
  ["/kit/templates/lookup", "Lookup", "Find your own row, with a shareable page and card per result."],
] as const

const neutrals = [
  ["--k-paper", "Paper"],
  ["--k-surface", "Surface"],
  ["--k-rule", "Rule"],
  ["--k-grey", "Context grey"],
  ["--k-muted", "Muted text"],
  ["--k-ink-2", "Ink 2"],
  ["--k-ink", "Ink"],
] as const

/** Skeleton change colours: used only when a component is told which direction is better. */
const changeTokens = [
  ["--k-good", "Good change"],
  ["--k-bad", "Bad change"],
] as const

const skinTokens = [
  ["--k-accent", "Accent (marks)"],
  ["--k-accent-ink", "Accent (text)"],
  ["--k-accent-soft", "Accent (tint)"],
] as const

const typeScale = [
  ["--k-text-hero", "Hero headline", "display"],
  ["--k-text-2xl", "Section", "display"],
  ["--k-text-xl", "Lead", "text"],
  ["--k-text-lg", "Dek", "text"],
  ["--k-text-base", "Body", "text"],
  ["--k-text-sm", "Meta, kicker", "mono"],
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

function Specimen({ skin, day }: { skin: SkinId; day: number }) {
  const chartId = `rent-${skin}`
  return (
    <SkinScope skin={skin} className="d-specimen">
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
          path="keymetrics.world/20/rent"
        />
        <ChartFrame
          day={day}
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
        <p className="d-label">Social card, 1200×630</p>
        <SocialCard
          day={day}
          before="A one-bed in Kensington & Chelsea costs"
          big={ratio}
          suffix="×"
          after="London's cheapest rent"
          bars={[
            { label: "K&C", value: top.value, display: gbp(top.value), hi: true },
            { label: `${cheapest.length} cheapest`, value: low.value, display: gbp(low.value) },
          ]}
          source="ONS · Apr 2025–Mar 2026"
          alt={`A one-bed in Kensington and Chelsea costs ${ratio} times the rent in Bexley, Croydon or Havering: ${gbp(top.value)} against ${gbp(low.value)} a month.`}
        />
      </aside>
    </SkinScope>
  )
}

export default function KitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · design system</p>
        <h1 className="d-title">The kit</h1>
        <p className="d-lede">
          One skeleton, many skins. The skeleton (grid, type scale, chart
          grammar, byline, source block and the Day N/20 mark) is fixed for
          the whole series. A skin changes only the accent, the display face
          and the motif. Every demo uses real data: ONS median one-bed rents
          by London borough.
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
        <h3 className="d-h3">Skin colours</h3>
        <div className="d-skin-cols">
          {houseSkinIds.map((id) => (
            <SkinScope key={id} skin={id}>
              <p className="d-skin-name">
                {skins[id].name}{" "}
                <span>
                  {skins[id].display} · {skins[id].accent}
                </span>
              </p>
              <ul className="d-swatches">
                {skinTokens.map(([t, l]) => (
                  <Swatch key={t} token={t} label={l} />
                ))}
              </ul>
            </SkinScope>
          ))}
        </div>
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
          Geist for text and UI, Geist Mono for data. Every number uses tabular
          figures. Display face is a skin slot. Reading column:{" "}
          <code>--k-measure</code> (about 65 characters). Motion: 180 ms
          ease-out, off under <code>prefers-reduced-motion</code>.
        </p>
      </section>

      <section className="d-section" aria-labelledby="palettes">
        <h2 id="palettes" className="d-h2">
          Chart palettes
        </h2>
        <p className="d-note">
          Validated against paper with the dataviz palette checker: lightness
          band, chroma floor, colour-blind separation on all pairs, and contrast.
          Default chart: one highlight against grey. Categorical stops at four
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
          Twenty segments, one filled per day. It sits on every chart and
          every social card, so a screenshot is recognisable before the handle
          is read.
        </p>
        <div className="d-marks">
          {[1, 5, 12, 20].map((d) => (
            <DayMark key={d} day={d} />
          ))}
        </div>
      </section>

      {houseSkinIds.map((id) => (
        <section
          key={id}
          className="d-section"
          aria-labelledby={`skin-${id}`}
        >
          <h2 id={`skin-${id}`} className="d-h2">
            Skin: {skins[id].name}
          </h2>
          <p className="d-note">{skins[id].spirit}</p>
          <Specimen skin={id} day={skinDay[id]} />
        </section>
      ))}
    </main>
  )
}
