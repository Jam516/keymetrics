import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"

import { Card, CardHeader } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type CardShellProps = {
  label: string
  href: string
  className?: string
  children: ReactNode
}

/** Site-relative hrefs (e.g. `/writing/<slug>`) stay in the same tab. */
export function isInternalHref(href: string) {
  return href.startsWith("/")
}

export function CardLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string
  className?: string
  children: ReactNode
  "aria-label"?: string
}) {
  return isInternalHref(href) ? (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  ) : (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={className}
      {...rest}
    >
      {children}
    </a>
  )
}

export function CardShell({
  label,
  href,
  className,
  children,
}: CardShellProps) {
  const internal = isInternalHref(href)

  return (
    <Card
      className={cn(
        "group h-full w-full gap-0 overflow-hidden rounded-lg bg-neutral-50 py-0 text-base ring-0 transition-colors focus-within:bg-neutral-100 hover:bg-neutral-100",
        className
      )}
    >
      <CardHeader className="relative z-10 flex shrink-0 items-center justify-between pl-4 pr-2 pt-2 text-sm tracking-tight text-neutral-400">
        <span>{label}</span>
        <CardLink
          href={href}
          aria-label={internal ? `Open ${label}` : `Open ${label} in a new tab`}
          className="flex size-8 items-center justify-center rounded-full transition-colors group-hover:bg-white group-hover:text-neutral-900 group-hover:shadow-skeuo group-focus-within:bg-white group-focus-within:text-neutral-900 group-focus-within:shadow-skeuo focus-visible:ring-4 focus-visible:ring-blue-200"
        >
          {internal ? <ArrowRight /> : <ArrowUpRight />}
        </CardLink>
      </CardHeader>
      <div className="min-h-0 flex-1">{children}</div>
    </Card>
  )
}
