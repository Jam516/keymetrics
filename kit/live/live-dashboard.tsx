"use client"

import type { ReactNode } from "react"

import { DayMark } from "@/kit/components/marks"
import { ChartFrame, Figures } from "@/kit/components/story"
import { clockTime, DEFAULT_TZ, fullTime } from "@/kit/live/format"
import { HistoryLine } from "@/kit/live/history-line"
import { LivePulse, StaleBanner } from "@/kit/live/status"
import { Ticker } from "@/kit/live/ticker"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import type { LiveSnapshot } from "@/kit/live/types"
import { useSnapshot } from "@/kit/live/use-snapshot"

import "./live.css"

const one = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 })

/**
 * Live page template. Server-renders the snapshot baked in at build time
 * (works with JS off, no loading state), then polls `url` and re-renders
 * every part from the newest snapshot: header pulse, hero, ticker, chart,
 * stamp and the stale fallback.
 */
export function LiveDashboard({
  url,
  initial,
  day,
  topic,
  headline,
  dek,
  interval,
  staleAfter,
  retryBase,
  timeZone = DEFAULT_TZ,
  cadence,
  headingLevel = 1,
}: {
  /** Snapshot URL to poll (public/ now, R2 later). */
  url: string
  /** The same snapshot, imported at build time. */
  initial: LiveSnapshot
  /** Omit on /20 pages: the one-thing shell's back row carries the Day mark. */
  day?: number
  /** Omit on /20 pages: the shell prints the topic. */
  topic?: string
  /** Static question or framing; the live finding is in the hero and chart title. Omit on /20 pages, whose shell prints the headline. */
  headline?: string
  dek?: ReactNode
  interval?: number
  staleAfter?: number
  retryBase?: number
  timeZone?: string
  /** How often the job writes the file, for the stamp, e.g. "every 30 minutes". */
  cadence: string
  /** 1 on a story page; 2 when embedded (e.g. docs). */
  headingLevel?: 1 | 2
}) {
  const { data, generatedAt, status } = useSnapshot(url, {
    initial,
    interval,
    staleAfter,
    retryBase,
  })
  const { current, mix, history } = data
  const hhmm = (iso: string) => clockTime(iso, timeZone).split(" ")[0]
  const period = `${hhmm(current.from)}–${clockTime(current.to, timeZone)}`
  const values = history.map((p) => p.v)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  // "gCO₂/kWh" → "g" for compact labels
  const shortUnit = current.unit.split("/")[0].replace("CO₂", "") || current.unit

  const items = mix.items
    .filter((m) => m.value > 0 || (m.prev ?? 0) > 0)
    .map((m) => {
      const d = m.prev === null ? undefined : Math.round((m.value - m.prev) * 10) / 10
      return {
        label: m.label,
        value: `${one.format(m.value)}${mix.unit}`,
        delta: d,
        better: m.better,
      }
    })
  const delta = current.prev === null ? null : current.value - current.prev

  return (
    <article className="k-live" data-status={status}>
      <header className="k-live-head">
        {day ? <DayMark day={day} /> : null}
        <LivePulse generatedAt={generatedAt} status={status} timeZone={timeZone} />
      </header>
      {topic ? <p className="k-live-topic">{topic}</p> : null}
      {!headline ? null : headingLevel === 1 ? (
        <h1 className="k-live-headline">
          <Figures>{headline}</Figures>
        </h1>
      ) : (
        <h2 className="k-live-headline">
          <Figures>{headline}</Figures>
        </h2>
      )}
      {dek ? <p className="k-dek">{dek}</p> : null}

      <StaleBanner generatedAt={generatedAt} status={status} timeZone={timeZone} />

      <section className="k-live-hero" aria-label={`${current.label} now`}>
        <p className="k-live-hero-label">
          {current.label}, {data.region}, {period}
        </p>
        <p className="k-live-hero-num">
          {whole.format(current.value)}
          <small>{current.unit}</small>
        </p>
        <p className="k-live-hero-meta">
          {current.index ? (
            <span className="k-live-band">{current.index}</span>
          ) : null}
          {delta !== null ? (
            <span>
              <DeltaBadge
                value={delta}
                decimals={0}
                suffix={shortUnit}
                better={current.better}
              />{" "}
              vs the previous half-hour
            </span>
          ) : null}
          {current.estimate ? (
            <span className="k-live-est">Forecast; actual published after the half-hour</span>
          ) : null}
        </p>
      </section>

      <Ticker
        items={items}
        label={`Generation mix, ${period}`}
        since="since the previous half-hour"
      />
      <p className="k-live-ticker-note">
        Share of generation, {period}. Arrows: change in percentage points since
        the previous half-hour.
      </p>

      <ChartFrame
        day={day}
        title={`Now ${whole.format(current.value)}${shortUnit}, within a 24-hour range of ${whole.format(lo)}–${whole.format(hi)}${shortUnit}`}
        subtitle={`${current.label} of ${data.region}'s electricity, ${current.unit}, half-hourly, last 24 hours`}
        note={`24-hour average ${whole.format(avg)}${shortUnit}. Dashed: forecast for the current half-hour.`}
        source={
          <>
            {data.source.name}, {data.licence.name}
          </>
        }
        alt={`Line chart of ${data.region}'s grid carbon intensity over the last 24 hours, ranging from ${whole.format(lo)} to ${whole.format(hi)} ${current.unit}; it is ${whole.format(current.value)} now.`}
      >
        <HistoryLine points={history} unit={shortUnit} timeZone={timeZone} />
      </ChartFrame>

      <footer className="k-live-foot">
        <p>
          Last updated{" "}
          <time dateTime={generatedAt} className="k-num">
            {fullTime(generatedAt, timeZone)}
          </time>
          . A scheduled job writes a new snapshot {cadence}; this page checks
          for it while it&apos;s open.
        </p>
        <p>
          Source:{" "}
          <a href={data.source.url} rel="noopener">
            {data.source.name}
          </a>
          {data.source.note ? `. ${data.source.note}` : ""} Licence:{" "}
          <a href={data.licence.url} rel="noopener license">
            {data.licence.name}
          </a>
          .
        </p>
      </footer>
    </article>
  )
}
