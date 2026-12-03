import type { ReactNode } from "react"

import { skinFontClass } from "@/kit/fonts"
import type { SkinId } from "@/kit/skins"

/** The globe from the site favicon, used as the series mark. */
export function Globe({ className = "k-globe" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <ellipse cx="8" cy="8" rx="2.8" ry="6.5" />
      <path d="M1.5 8h13M2.6 4.6h10.8M2.6 11.4h10.8" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <a className="k-wordmark" href="https://keymetrics.world">
      <Globe />
      keymetrics.world
    </a>
  )
}

/** The series mark: 20 segments, N filled, plus "Day N/20". Never changes per skin. */
export function DayMark({ day }: { day: number }) {
  return (
    <span className="k-day" role="img" aria-label={`Day ${day} of 20`}>
      <span className="k-day-segs" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} data-on={i < day ? "" : undefined} />
        ))}
      </span>
      <span aria-hidden="true">Day {day}/20</span>
    </span>
  )
}

/** Applies a skin to everything inside it, with the skin's display face (kit/fonts.ts, not preloaded). */
export function SkinScope({
  skin,
  children,
  className,
}: {
  skin: SkinId
  children: ReactNode
  className?: string
}) {
  return (
    <div
      data-skin={skin}
      className={[className, skinFontClass[skin]].filter(Boolean).join(" ") || undefined}
    >
      {children}
    </div>
  )
}
