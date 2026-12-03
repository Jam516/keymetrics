import type { ReactNode } from "react"

import "./story.css"

/**
 * Caveat callout. One style for the whole series: an icon and a text label
 * carry the meaning, so it never relies on colour alone.
 */
export function Caveat({
  label = "Caveat",
  children,
}: {
  label?: string
  children: ReactNode
}) {
  return (
    <aside className="k-story-caveat" aria-label={label}>
      <p className="k-story-caveat-label">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5 15 14H1Z" />
          <path d="M8 6v4" />
          <circle cx="8" cy="12" r="0.4" />
        </svg>
        {label}
      </p>
      <div className="k-story-caveat-body">{children}</div>
    </aside>
  )
}
