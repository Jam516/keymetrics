"use client"

import { useEffect, useRef, type ReactNode } from "react"

import { formatNum } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/*
 * LiveCounter island. The hero is always the rate per second implied by a
 * real annual (or daily) total ("$33,881 a second"): true with JS off, in
 * screenshots and before hydration. Once JS runs, a running total ("$1.2m
 * paid since you opened this page") appears under it, but only from its
 * first non-zero tick, so the page never states "$0" as a fact. Updates run
 * on requestAnimationFrame, at most 10 times a second (once a second under
 * prefers-reduced-motion). The digits change; nothing moves.
 */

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
  /** Text after the running total, e.g. "paid since you opened this page". */
  label: string
  /** Line under the rate, e.g. "paid in interest on US public debt every second". */
  rateLabel: string
  /** The figure the rate comes from, e.g. "$1.07tn in FY2026". */
  basis: string
  source: ReactNode
}) {
  const perSecond = perDay != null ? perDay / 86400 : (perYear ?? 0) / (days * 86400)
  const runRef = useRef<HTMLParagraphElement>(null)
  const numRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const run = runRef.current
    const num = numRef.current
    if (!run || !num) return
    const step = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1000 : 100
    // Start the clock on the first frame's own timestamp: a rAF timestamp is
    // the frame's start, which can precede a performance.now() taken here.
    let t0: number | null = null
    let last = -Infinity
    let raf = 0
    const tick = (now: number) => {
      t0 ??= now
      const total = (Math.max(0, now - t0) / 1000) * perSecond
      if (now - last >= step && total >= 1) {
        last = now
        num.textContent = formatNum(total, { prefix })
        run.hidden = false
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [perSecond, prefix])

  const rate = formatNum(perSecond, { prefix })
  return (
    <div className="k-numbers-live">
      <p className="k-numbers-live-num">
        {rate}
        <small> a second</small>
      </p>
      <p className="k-numbers-live-label">{rateLabel}</p>
      {/* hidden in the server HTML; shown by the first non-zero tick */}
      <p ref={runRef} className="k-numbers-live-run" hidden aria-hidden="true">
        <b ref={numRef} className="k-num" /> {label}
      </p>
      <p className="k-numbers-live-basis">That is {basis}.</p>
      <p className="k-numbers-live-source">Source: {source}</p>
    </div>
  )
}
