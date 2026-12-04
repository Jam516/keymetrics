import { formatDate, formatMinutes } from "@/kit/story/format"

import "./story.css"

/**
 * A ship-gate override, from cost.json `overrides` (written by
 * `pnpm ship --override "<reason>"`, Kofi's call only).
 */
export type ShipOverride = {
  reason: string
  /** YYYY-MM-DD */
  date: string
  /** The gate checks that failed and were skipped. */
  failed: string[]
}

export type BuildCost = {
  /** Wall-clock time from first commit to publish. */
  minutes: number
  /** Model tokens used, if an AI agent did part of the build. */
  tokens?: number
  /** What those tokens cost, in US dollars. */
  usd?: number
  /** Times the ship gate was overridden. Shown plainly: it's an honesty line. */
  overrides?: ShipOverride[]
}

const compact = (n: number) =>
  new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n)
const dollars = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "USD" }).format(n)

/**
 * Footer that shows the working: tools, time taken, a link to the code, an
 * optional cost line (tokens and dollars) when they are known, and every
 * ship-gate override (date, reason, the checks it skipped), stated plainly.
 * Always rendered: without cost data (`build` omitted, no cost.json, or the
 * scaffold's zeros not yet filled in) it shows Tools and Code only, never an
 * invented time or cost.
 */
export function HowIBuiltThis({
  tools,
  build,
  code,
}: {
  tools: { name: string; url?: string }[]
  /** From cost.json; omit when there is none and the Time and Cost rows are left out. */
  build?: BuildCost
  /** Link to the code for this story. */
  code: { href: string; label?: string }
}) {
  const cost = [
    build?.tokens ? `${compact(build.tokens)} tokens` : null,
    build?.usd ? dollars(build.usd) : null,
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
                {/* one tool never breaks across lines ("Claude / Code") */}
                <span className="k-story-built-tool">{t.url ? <a href={t.url}>{t.name}</a> : t.name}</span>
              </span>
            ))}
          </dd>
        </div>
        {build?.minutes ? (
          <div>
            <dt>Time</dt>
            <dd className="k-num">{formatMinutes(build.minutes)}</dd>
          </div>
        ) : null}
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
      {build?.overrides?.length ? (
        <div className="k-story-built-override">
          <h3 className="k-story-built-override-h">Shipped without passing every check</h3>
          <ul>
            {build.overrides.map((o, i) => (
              <li key={i}>
                <p>
                  On <time dateTime={o.date}>{formatDate(o.date)}</time> I overrode the ship
                  gate: {o.reason}
                  {/[.!?]$/.test(o.reason) ? null : "."}
                </p>
                {o.failed.length ? (
                  <p className="k-story-built-override-skipped">
                    Skipped: {o.failed.join("; ")}.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </footer>
  )
}
