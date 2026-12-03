import { formatMinutes } from "@/kit/story/format"

import "./story.css"

export type BuildCost = {
  /** Wall-clock time from first commit to publish. */
  minutes: number
  /** Model tokens used, if an AI agent did part of the build. */
  tokens?: number
  /** What those tokens cost, in US dollars. */
  usd?: number
}

const compact = (n: number) =>
  new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n)
const dollars = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "USD" }).format(n)

/**
 * Footer that shows the working: tools, time taken, a link to the code, and
 * an optional cost line (tokens and dollars) when they are known.
 */
export function HowIBuiltThis({
  tools,
  build,
  code,
}: {
  tools: { name: string; url?: string }[]
  build: BuildCost
  /** Link to the code for this story. */
  code: { href: string; label?: string }
}) {
  const cost = [
    build.tokens !== undefined ? `${compact(build.tokens)} tokens` : null,
    build.usd !== undefined ? dollars(build.usd) : null,
  ].filter(Boolean)
  return (
    <footer className="k-story-built">
      <h2 className="k-story-h">How I built this</h2>
      <dl className="k-story-built-grid">
        <div>
          <dt>Tools</dt>
          <dd>
            {tools.map((t, i) => (
              <span key={t.name}>
                {i ? ", " : null}
                {t.url ? <a href={t.url}>{t.name}</a> : t.name}
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd className="k-num">{formatMinutes(build.minutes)}</dd>
        </div>
        {cost.length ? (
          <div>
            <dt>Cost</dt>
            <dd className="k-num">{cost.join(" · ")}</dd>
          </div>
        ) : null}
        <div>
          <dt>Code</dt>
          <dd>
            <a href={code.href}>{code.label ?? "View the code on GitHub"}</a>
          </dd>
        </div>
      </dl>
    </footer>
  )
}
