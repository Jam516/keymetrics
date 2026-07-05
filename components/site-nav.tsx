"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useLayoutEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

const navItems = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Writing" },
] as const

function isActiveRoute(pathname: string, href: string) {
  return href === "/"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`)
}

export function SiteNav() {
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
    <header className="pointer-events-none sticky top-0 isolate z-10 flex items-center justify-center py-4 px-1 md:justify-between">
      {/* Plain nav avoids NavigationMenu's always-mounted popup portal and conflicting link styles. */}
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto relative flex rounded-lg border border-neutral-200 bg-white/70 p-1 shadow-md backdrop-blur-md"
        onMouseLeave={() => setHoveredHref(null)}
      >
        <div
          aria-hidden="true"
          className="absolute left-0 -z-10 h-7 rounded bg-neutral-200 transition-[width,transform,opacity]"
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
              className={cn(
                "rounded py-1 px-2 text-sm tracking-tight transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200",
                active ? "text-neutral-900" : "text-neutral-400"
              )}
              aria-current={active ? "page" : undefined}
              onMouseEnter={() => setHoveredHref(href)}
            >
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="pointer-events-auto hidden gap-4 md:flex">
        <a
          href="https://github.com/Jam516"
          target="_blank"
          rel="noreferrer"
          className="cursor-alias rounded text-sm tracking-tight text-neutral-400 transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200"
        >
          GitHub
        </a>
        <a
          href="https://x.com/0xKofi"
          target="_blank"
          rel="noreferrer"
          className="cursor-alias rounded text-sm tracking-tight text-neutral-400 transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200"
        >
          Twitter
        </a>
      </div>
    </header>
  )
}
