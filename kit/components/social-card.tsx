import type { CSSProperties } from "react"

import { DayMark, Globe } from "@/kit/components/marks"
import { ogCardFit, skinOgAccent } from "@/kit/share/card-fit"
import { noWidow } from "@/kit/share/no-widow"
import type { SkinId } from "@/kit/skins"

export type CardBar = {
  /** Short name under the bar, e.g. "K&C". */
  label: string
  value: number
  /** Formatted value above the bar, e.g. "£2,578". */
  display: string
  hi?: boolean
}

/**
 * HTML preview of the 1200×630 social card: one sentence built around one
 * big number, with the two values it compares drawn as bars on the right, the
 * Day bar and the wordmark, so it makes its point on a phone in about a
 * second. The PNG is rendered from the same fields with next/og (pnpm assets).
 * A skin's card treatment comes from its slots in kit/kit.css (--k-card-bar,
 * --k-card-band, --k-card-tag), never from a branch here.
 * Pass `skin` (the skin it renders in) and the sentence and number take the
 * PNG's fitted sizes (kit/share/card-fit.ts), so a long sentence wraps and
 * shrinks as on the PNG instead of running into the credit line. Without it
 * the sizes are the CSS defaults (the short sample sentence on /kit).
 */
export function SocialCard({
  day,
  before,
  big,
  suffix,
  after,
  bars,
  source,
  alt,
  skin,
}: {
  day: number
  before: string
  /** The number, e.g. "2.1". Set in the skin's display face, as on the PNG. */
  big: string
  suffix?: string
  after: string
  /** Two (at most three) values the number compares. */
  bars?: CardBar[]
  source: string
  alt: string
  /** The skin the card renders in: size the text as the PNG does. */
  skin?: SkinId
}) {
  const top = bars ? Math.max(...bars.map((b) => b.value)) : 0
  const fit = skin ? ogCardFit({ before, after, big, suffix, bars }, skinOgAccent[skin]) : null
  const cq = (px: number) => `${(px / 12).toFixed(3)}cqw`
  // tallest bar: the PNG's before a band's 40 px (the CSS takes that off)
  const barTop = fit ? (fit.long ? 200 : 228) / 12 : 19
  return (
    <div className="k-og-wrap">
      {/* data-long: a sentence that wraps to three lines takes a smaller number, as on the PNG */}
      <div
        className="k-og"
        role="img"
        aria-label={alt}
        data-long={before.length > 38 ? "" : undefined}
        style={
          fit
            ? ({ "--og-line": cq(fit.lineSize), "--og-big": cq(fit.bigSize), "--og-gap": cq(fit.gap) } as CSSProperties)
            : undefined
        }
      >
        <div className="k-og-top">
          <DayMark day={day} />
          <span className="k-og-mark">
            <Globe />
            keymetrics.world
          </span>
        </div>
        <div className="k-og-body">
          <div className="k-og-text">
            {/* glued like the PNG's lines, so both wrap the same way */}
            <p className="k-og-line">{noWidow(before)}</p>
            {/* a flex row, so a skin's price tag (--k-card-tag) can put its hole beside the number */}
            <p className="k-og-big" data-sep={/[.,]/.test(big) ? "" : undefined}>
              <span>
                {big}
                {suffix ? <span className="k-og-x">{suffix}</span> : null}
              </span>
            </p>
            <p className="k-og-line">{noWidow(after)}</p>
          </div>
          {bars ? (
            <div className="k-og-bars">
              {bars.map((b) => (
                <div
                  key={b.label}
                  className="k-og-bar"
                  data-hi={b.hi ? "" : undefined}
                >
                  <b>{b.display}</b>
                  <i
                    style={
                      { "--h": `${((barTop * b.value) / top).toFixed(2)}cqw` } as CSSProperties
                    }
                  />
                  <span>{b.label}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div className="k-og-bot">
          <span>{source}</span>
          <span>@0xKofi</span>
        </div>
      </div>
    </div>
  )
}
