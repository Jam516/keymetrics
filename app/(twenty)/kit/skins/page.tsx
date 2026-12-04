import type { Metadata } from "next"

import { StoryHero } from "@/kit/components/hero"
import { SkinScope } from "@/kit/components/marks"
import { Lookup } from "@/kit/components/lookup"
import { RankedBars } from "@/kit/components/ranked-bars"
import { SocialCard } from "@/kit/components/social-card"
import { ChartFrame } from "@/kit/components/story"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { condensed, serif } from "@/kit/fonts"
import { skinDay, skins, type SkinId } from "@/kit/skins"

import "./skins-docs.css"

export const metadata: Metadata = {
  title: "Skins · Kit · 20 Days, 20 Data Stories",
  description:
    "One sample story in every /20 skin: the skeleton stays fixed while the accent, display face, motif and hero change.",
  robots: { index: false },
}

const rent = londonRent.rows
const top = rent.find((r) => r.name === "Kensington and Chelsea")!
const cheapest = ["Bexley", "Croydon", "Havering"]
const low = rent.find((r) => r.name === "Bexley")!
const ratio = (top.value / low.value).toFixed(1)

const ids = Object.keys(skins) as SkinId[]

function Sample({ id }: { id: SkinId }) {
  const chartId = `skins-rent-${id}`
  const d = skinDay[id]
  return (
    <SkinScope skin={id} className="s-sample">
      <StoryHero
        topic="Housing"
        headline="A one-bed in Kensington and Chelsea costs twice what it does in Bexley, Croydon or Havering"
        dek={`Across London's 33 boroughs, the median agreed rent runs from ${gbp(low.value)} a month to ${gbp(top.value)}. The middle borough pays ${gbp(londonRent.londonMedian)}.`}
        byline="By Kofi Kufuor · Data: Apr 2025–Mar 2026"
        stat={{
          label: "One-bed, Kensington & Chelsea",
          value: gbp(top.value),
          unit: "/month",
          compare: {
            value: gbp(londonRent.londonMedian),
            label: "London median",
          },
          change: `+${Math.round((top.value / londonRent.londonMedian - 1) * 100)}%`,
        }}
      />
      <div className="s-specimen">
        <article className="s-story">
          <Lookup
            chartId={chartId}
            items={rent}
            param={`b-${id}`}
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
            day={d}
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
        <aside className="s-side">
          <p className="s-label">Social card, 1200×630</p>
          <SocialCard
            day={d}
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
      </div>
    </SkinScope>
  )
}

export default function SkinsPage() {
  return (
    // The story skins' display faces are scoped to this page via their CSS variables.
    <main className={`s-page ${condensed.variable} ${serif.variable}`}>
      <header className="s-intro">
        <p className="s-eyebrow">keymetrics.world /20 · design system</p>
        <h1 className="s-title">Skins</h1>
        <p className="s-lede">
          The same sample story in every skin, one after another. The skeleton
          (grid, type scale, chart grammar, byline, source block and the Day
          N/20 mark) never moves. A skin changes the accent, the display face,
          one motif and the hero band. Only the hero may go dark; the body,
          charts and cards stay on paper. Data: ONS median one-bed rents by
          London borough. Day marks are illustrative.
        </p>
        <nav className="s-toc" aria-label="Skins on this page">
          {ids.map((id) => (
            <a key={id} href={`#skin-${id}`}>
              {skins[id].name}
            </a>
          ))}
        </nav>
      </header>

      {ids.map((id) => {
        const s = skins[id]
        return (
          <section
            key={id}
            className="s-section s-skin"
            aria-labelledby={`skin-${id}`}
          >
            <h2 id={`skin-${id}`} className="s-h2">
              {s.name}
            </h2>
            <p className="s-note">{s.spirit}</p>
            <dl className="s-facts">
              <div>
                <dt>Display</dt>
                <dd>{s.display}</dd>
              </div>
              <div>
                <dt>Accent</dt>
                <dd>{s.accent}</dd>
              </div>
              <div>
                <dt>Motif</dt>
                <dd>{s.motif}</dd>
              </div>
              <div>
                <dt>Hero</dt>
                <dd>{s.hero}</dd>
              </div>
            </dl>
            <Sample id={id} />
          </section>
        )
      })}
    </main>
  )
}
