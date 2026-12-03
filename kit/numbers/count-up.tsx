"use client"

import { useEffect, useRef } from "react"

import { formatNum, type NumFormat } from "@/kit/numbers/format"

import "@/kit/numbers/numbers.css"

/*
 * CountUp island. The server HTML is the final value, so it reads correctly
 * with JS off and in screenshots. A hidden copy of the final value reserves
 * the width, so nothing shifts while it counts. It counts once, the first time
 * it scrolls into view; if it is already on screen when the page loads, or
 * the reader prefers reduced motion, it stays still.
 */

const ease = (t: number) => 1 - Math.pow(1 - t, 3) // ease-out cubic

export function CountUp({
  value,
  from = 0,
  duration = 800,
  ...format
}: NumFormat & {
  value: number
  /** Starting value. Default 0. */
  from?: number
  /** Milliseconds, clamped to 600–900. */
  duration?: number
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const final = formatNum(value, format)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const ms = Math.min(900, Math.max(600, duration))
    let raf = 0
    let first = true
    const io = new IntersectionObserver(
      ([entry]) => {
        if (first) {
          first = false
          if (entry.isIntersecting) return io.disconnect() // already read: stay still
          el.textContent = formatNum(from, format)
          return
        }
        if (!entry.isIntersecting) return
        io.disconnect()
        const t0 = performance.now()
        const tick = (now: number) => {
          const t = Math.min(1, (now - t0) / ms)
          el.textContent = t < 1 ? formatNum(from + (value - from) * ease(t), format) : final
          if (t < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      },
      { threshold: 0.6 }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
      el.textContent = final
    }
    // format is spread from props; its parts are the real dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, from, duration, final, format.prefix, format.suffix, format.decimals])

  return (
    <span className="k-numbers-count">
      <span className="k-numbers-count-size" aria-hidden="true">
        {final}
      </span>
      <span ref={ref} className="k-numbers-count-live" aria-hidden="true">
        {final}
      </span>
      <span className="k-sr">{final}</span>
    </span>
  )
}
