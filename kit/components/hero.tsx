import type { ComponentProps } from "react"

import { StoryHeader } from "@/kit/components/story"

export type HeroStat = {
  /** What the number is, e.g. "One-bed, Kensington and Chelsea". */
  label: string
  /** The formatted number, e.g. "£2,578". */
  value: string
  /** Unit after the number, e.g. "/month". */
  unit?: string
  /** The value it is compared with, e.g. { label: "London average", value: "£1,600" }. The skin decides the prefix and order (Storefront puts it above the price). */
  compare?: { value: string; label: string }
  /** The gap as a signed sticker, e.g. "+61%". Shown only by skins that set --k-sticker. */
  change?: string
}

/**
 * The story's opening band: <StoryHeader> (kicker, headline, dek, byline)
 * inside the skin's hero treatment. Reads only hero and motif slots
 * (--k-hero-*, --k-motif*, --k-stat-*); with the defaults it is a plain paper
 * header, identical to <StoryHeader> alone. `stat` is optional and shown
 * only by skins that set --k-hero-stat: flex.
 */
export function StoryHero({
  stat,
  ...header
}: ComponentProps<typeof StoryHeader> & { stat?: HeroStat }) {
  return (
    <div className="k-hero">
      <div className="k-hero-in">
        <div className="k-hero-head">
          <StoryHeader {...header} />
        </div>
        {stat ? (
          <div className="k-hero-stat">
            <p className="k-hero-stat-label">{stat.label}</p>
            <div className="k-hero-stat-row">
              <p className="k-hero-stat-now">
                {stat.value}
                {stat.unit ? <small>{stat.unit}</small> : null}
              </p>
              {stat.change ? (
                <p className="k-hero-stat-sticker">{stat.change}</p>
              ) : null}
            </div>
            {stat.compare ? (
              <p className="k-hero-stat-was">
                {stat.compare.label} <span>{stat.compare.value}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
