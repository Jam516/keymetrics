import type { ReactNode } from "react"

import { formatDate } from "@/kit/story/format"

export type Source = {
  name: string
  url: string
  /** Period the data covers, already formatted, e.g. formatPeriod("2025-04", "2026-03"). */
  period: string
  /** ISO date the data was retrieved, YYYY-MM-DD. */
  retrieved: string
  licence: string
  note?: ReactNode
}

/**
 * Methods and sources drawer. A native <details>, so it opens and closes with
 * no JavaScript, is keyboard operable, and its content is found by
 * find-in-page in Chrome.
 */
export function SourcesDrawer({
  sources,
  methods,
  summary = "Methods and sources",
  open = false,
}: {
  sources: Source[]
  /** One paragraph: what was measured, how, and what it leaves out. */
  methods: ReactNode
  summary?: string
  open?: boolean
}) {
  return (
    <details className="k-story-drawer" open={open}>
      <summary>
        <span>{summary}</span>
        <span className="k-story-drawer-count">
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </span>
      </summary>
      <div className="k-story-drawer-body">
        <h3 className="k-story-h">Methods</h3>
        <p className="k-story-methods">{methods}</p>
        <h3 className="k-story-h">Sources</h3>
        <SourcesList sources={sources} />
      </div>
    </details>
  )
}

/** The numbered sources list: name (linked), period, retrieval date, licence and note. */
export function SourcesList({ sources }: { sources: Source[] }) {
  return (
    <ol className="k-story-sources">
      {sources.map((s) => (
        <li key={s.url}>
          <a href={s.url}>{s.name}</a>
          <dl>
            <div>
              <dt>Period</dt>
              <dd>{s.period}</dd>
            </div>
            <div>
              <dt>Retrieved</dt>
              <dd>
                <time dateTime={s.retrieved}>{formatDate(s.retrieved, "short")}</time>
              </dd>
            </div>
            <div>
              <dt>Licence</dt>
              <dd>{s.licence}</dd>
            </div>
          </dl>
          {s.note ? <p className="k-story-source-note">{s.note}</p> : null}
        </li>
      ))}
    </ol>
  )
}
