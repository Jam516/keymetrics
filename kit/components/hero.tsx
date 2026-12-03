import type { ComponentProps } from "react"

import { StoryHeader } from "@/kit/components/story"

export type HeroStat = {
  /** What the number is, e.g. "One-bed, Kensington and Chelsea". */
  label: string
  /** The formatted number, e.g. "£2,578". */
  value: string
  /** Unit after the number, e.g. "/month". */
  unit?: string
  /** The value it is compared with. The skin decides the prefix ("vs", "RRP") and whether it is struck through. */
  compare?: { value: string; label: string }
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
            <p className="k-hero-stat-now">
              {stat.value}
              {stat.unit ? <small>{stat.unit}</small> : null}
            </p>
            {stat.compare ? (
              <p className="k-hero-stat-was">
                <span>{stat.compare.value}</span> {stat.compare.label}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
