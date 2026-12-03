"use client"

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react"

import { formatNum } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/*
 * LiveCounter island: "X paid since you opened this page", accruing at the
 * constant rate implied by a real annual (or daily) total. The server HTML
 * shows the rate per second, which is true with JS off. Updates run on
 * requestAnimationFrame, at most 10 times a second (once a second under
 * prefers-reduced-motion). The digits change; nothing moves.
 */

const noop = () => () => {}

export function LiveCounter({
  perYear,
  perDay,
  days = 365,
  prefix = "",
  label,
  rateLabel,
  basis,
  source,
}: {
  /** Annual total in units (e.g. dollars). Give this or perDay. */
  perYear?: number
  perDay?: number
  /** Days in the year the total covers. Default 365. */
  days?: number
  prefix?: string
  /** Line under the running total, e.g. "paid in interest since you opened this page". */
  label: string
  /** Line under the rate (server render), e.g. "paid in interest every second". */
  rateLabel: string
  /** The figure the rate comes from, e.g. "$1.07tn in FY2026". */
  basis: string
  source: ReactNode
}) {
  const perSecond = perDay != null ? perDay / 86400 : (perYear ?? 0) / (days * 86400)
  const live = useSyncExternalStore(noop, () => true, () => false)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const step = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1000 : 100
    // Start the clock on the first frame's own timestamp: a rAF timestamp is
    // the frame's start, which can precede a performance.now() taken here, and
    // a negative elapsed time rendered as "−$478" on the first frame.
    let t0: number | null = null
    let last = -Infinity
    let raf = 0
    const tick = (now: number) => {
      t0 ??= now
      if (now - last >= step) {
        last = now
        el.textContent = formatNum((Math.max(0, now - t0) / 1000) * perSecond, { prefix })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [live, perSecond, prefix])

  const rate = formatNum(perSecond, { prefix })
  return (
    <div className="k-numbers-live">
      <p className="k-numbers-live-num">
        {live ? (
          <span ref={ref} aria-hidden="true">
            {formatNum(0, { prefix })}
          </span>
        ) : (
          <>
            {rate}
            <small> a second</small>
          </>
        )}
      </p>
      <p className="k-numbers-live-label">{live ? label : rateLabel}</p>
      <p className="k-numbers-live-basis">
        {live ? `At ${rate} a second, the rate implied by ${basis}.` : `That is ${basis}.`}
        <span className="k-sr">
          {live ? ` The total grows by ${rate} every second.` : ""}
        </span>
      </p>
      <p className="k-numbers-live-source">Source: {source}</p>
    </div>
  )
}
