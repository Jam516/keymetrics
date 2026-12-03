"use client"

import { useEffect, useRef } from "react"

/*
 * The only client code in the scrolly template. It renders the polite live
 * caption and, on mount, watches the steps with one IntersectionObserver (no
 * scroll listeners). A thin band across the viewport (the middle for the
 * side variant on desktop, 70% down when the graphic sits on top) decides the active step; the
 * matching pre-rendered state gets data-active and CSS crossfades it in.
 */

const MOBILE = "(max-width: 759px)"

export function ScrollyLive() {
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const live = ref.current
    const root = live?.closest<HTMLElement>(".k-scrolly")
    if (!live || !root) return
    const stage = root.querySelector<HTMLElement>(".k-scrolly-stage")
    const steps = Array.from(root.querySelectorAll<HTMLElement>(".k-scrolly-step"))
    const states = Array.from(
      root.querySelectorAll<HTMLElement>(".k-scrolly-stage .k-scrolly-state")
    )
    // The server marks step 1 and state 1 active; start from there.
    let current = 0

    const activate = (i: number) => {
      if (i < 0 || i === current) return
      const before = current >= 0 ? steps[current].dataset.state : undefined
      current = i
      const id = steps[i].dataset.state
      steps.forEach((s, k) => s.toggleAttribute("data-active", k === i))
      states.forEach((g) => g.toggleAttribute("data-active", g.dataset.state === id))
      // Announce changes only, and only when the sticky stage is in use.
      if (before !== undefined && before !== id && stage && stage.getClientRects().length > 0)
        live.textContent = states.find((g) => g.dataset.state === id)?.dataset.alt ?? ""
    }

    const mq = window.matchMedia(MOBILE)
    let io: IntersectionObserver | undefined
    let above: IntersectionObserver | undefined
    const observe = () => {
      io?.disconnect()
      // Graphic on top (mobile, or the "behind" variant): read under it.
      const line = mq.matches || root.dataset.variant === "behind" ? 70 : 50
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const i = steps.indexOf(e.target as HTMLElement)
            if (e.isIntersecting) activate(i)
            // Scrolled back above the first step: state 1 again.
            else if (i === 0 && e.boundingClientRect.top > (window.innerHeight * line) / 100)
              activate(0)
          }
        },
        // root: document makes rootMargin apply inside iframes too
        { root: document, rootMargin: `-${line}% 0px -${99 - line}% 0px` }
      )
      steps.forEach((s) => io!.observe(s))
      // Back above the first step: a jump (Home, a link, a restored scroll
      // position) skips the band, so watch "step 1 reaches below the band"
      // on its own and return the graphic to state 1 when it does.
      above?.disconnect()
      above = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting && e.boundingClientRect.top > (window.innerHeight * line) / 100)
            activate(0)
        },
        { root: document, rootMargin: `-${line}% 0px 100000px 0px` }
      )
      if (steps[0]) above.observe(steps[0])
    }
    observe()
    mq.addEventListener("change", observe)

    // Keyboard: focusing something inside a step activates it.
    const onFocus = (e: FocusEvent) => {
      const s = (e.target as Element).closest<HTMLElement>(".k-scrolly-step")
      if (s) activate(steps.indexOf(s))
    }
    root.addEventListener("focusin", onFocus)

    return () => {
      io?.disconnect()
      above?.disconnect()
      mq.removeEventListener("change", observe)
      root.removeEventListener("focusin", onFocus)
    }
  }, [])

  return <p ref={ref} className="k-sr" aria-live="polite" aria-atomic="true" />
}
