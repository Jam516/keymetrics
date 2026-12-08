"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useLayoutEffect, useRef, useState } from "react"

const navItems = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Writing" },
  { href: "/trends", label: "Trends" },
] as const

/**
 * Class names for each part of the nav. The default is the portfolio's
 * Tailwind classes; /trends pages, which don't load Tailwind, pass the plain-CSS
 * equivalents in kit/site.css (kitNavClasses in kit/components/site-frame.tsx).
 */
export type SiteNavClasses = {
  header: string
  nav: string
  highlight: string
  link: string
  linkActive: string
  linkIdle: string
  social: string
  socialLink: string
}

const tailwindClasses: SiteNavClasses = {
  header:
    "pointer-events-none sticky top-0 isolate z-10 flex items-center justify-center py-4 px-1 md:justify-between",
  nav: "pointer-events-auto relative flex rounded-lg border border-neutral-200 bg-white/70 p-1 shadow-md backdrop-blur-md",
  highlight:
    "absolute left-0 -z-10 h-7 rounded bg-neutral-200 transition-[width,transform,opacity]",
  link: "rounded py-1 px-2 text-sm tracking-tight transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200",
  linkActive: "text-neutral-900",
  linkIdle: "text-neutral-400",
  social: "pointer-events-auto hidden gap-4 md:flex",
  socialLink:
    "cursor-alias rounded text-sm tracking-tight text-neutral-400 transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200",
}

function isActiveRoute(pathname: string, href: string) {
  return href === "/"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`)
}

export function SiteNav({
  classes: c = tailwindClasses,
}: {
  classes?: SiteNavClasses
} = {}) {
  const pathname = usePathname()
  const itemRefs = useRef(new Map<string, HTMLAnchorElement>())
  const [hoveredHref, setHoveredHref] = useState<string | null>(null)
  const [highlight, setHighlight] = useState({
    opacity: 0,
    offsetLeft: 0,
    width: 0,
  })
  const [prevPathname, setPrevPathname] = useState(pathname)
  const activeHref =
    navItems.find(({ href }) => isActiveRoute(pathname, href))?.href ?? null

  // Reset hover on route change during render (avoids a cascading setState-in-effect).
  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setHoveredHref(null)
  }

  useLayoutEffect(() => {
    const targetHref = hoveredHref ?? activeHref
    const target = targetHref ? itemRefs.current.get(targetHref) : null

    if (!target) {
      setHighlight((current) => ({ ...current, opacity: 0 }))
      return
    }

    setHighlight({
      opacity: 1,
      offsetLeft: target.offsetLeft,
      width: target.offsetWidth,
    })
  }, [activeHref, hoveredHref, pathname])

  return (
    <header className={c.header}>
      {/* Plain nav avoids NavigationMenu's always-mounted popup portal and conflicting link styles. */}
      <nav
        aria-label="Primary navigation"
        className={c.nav}
        onMouseLeave={() => setHoveredHref(null)}
      >
        <div
          aria-hidden="true"
          className={c.highlight}
          style={{
            opacity: highlight.opacity,
            transform: `translateX(${highlight.offsetLeft}px)`,
            width: `${highlight.width}px`,
          }}
        />
        {navItems.map(({ href, label }) => {
          const active = isActiveRoute(pathname, href)

          return (
            <Link
              key={href}
              ref={(element) => {
                if (element) {
                  itemRefs.current.set(href, element)
                } else {
                  itemRefs.current.delete(href)
                }
              }}
              href={href}
              className={`${c.link} ${active ? c.linkActive : c.linkIdle}`}
              aria-current={active ? "page" : undefined}
              onMouseEnter={() => setHoveredHref(href)}
            >
              {label}
            </Link>
          )
        })}
      </nav>

      <div className={c.social}>
        <a
          href="https://github.com/Jam516"
          target="_blank"
          rel="noreferrer"
          className={c.socialLink}
        >
          GitHub
        </a>
        <a
          href="https://x.com/0xKofi"
          target="_blank"
          rel="noreferrer"
          className={c.socialLink}
        >
          Twitter
        </a>
      </div>
    </header>
  )
}
