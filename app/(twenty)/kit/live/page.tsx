import type { Metadata } from "next"

import { SkinScope } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { LiveStatusDemo } from "@/kit/demo/live-status-demo"
import { fullTime } from "@/kit/live/format"
import { HistoryLine } from "@/kit/live/history-line"
import { LiveDashboard } from "@/kit/live/live-dashboard"
import { Ticker, type TickerItem } from "@/kit/live/ticker"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import type { LiveSnapshot } from "@/kit/live/types"
import { houseSkinIds, skinDay, skins } from "@/kit/skins"
import carbonJson from "@/public/kit-data/live/carbon.json"

import "../kit-docs.css"
import "./live-docs.css"

export const metadata: Metadata = {
  title: "Live · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 live-data components: snapshot polling, live pulse, stale banner, ticker and the live dashboard template.",
  robots: { index: false },
}

/** Baked in at build time; the client polls the same file in public/. */
const carbon = carbonJson as LiveSnapshot
const SNAP_URL = "/kit-data/live/carbon.json"
const MIN = 60_000
const skinIds = [...houseSkinIds]

const one = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })
const mixItems: TickerItem[] = carbon.mix.items
  .filter((m) => m.value > 0)
  .map((m) => {
    const d = m.prev === null ? undefined : Math.round((m.value - m.prev) * 10) / 10
    return {
      label: m.label,
      value: `${one.format(m.value)}%`,
      delta: d,
      better: m.better,
    }
  })

function Props({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="d-props">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>
            <code>{k}</code>
          </dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function KitLivePage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit · live</p>
        <h1 className="d-title">Live data</h1>
        <p className="d-lede">
          No servers to babysit. A scheduled job fetches the source and writes
          one small snapshot JSON to static storage; the page bakes in the last
          snapshot at build time, so it never shows a loading state, and polls
          the file while it&apos;s open. If the job or the network fails,
          readers keep the last data and a banner says how old it is.
        </p>
        <p className="d-note">
          Demo data: Great Britain&apos;s grid carbon intensity and generation
          mix from the {carbon.source.name} ({carbon.licence.name}), snapshot
          written {fullTime(carbon.generatedAt)} by{" "}
          <code>kit/demo/scripts/snapshot-carbon.mjs</code>.
        </p>
      </header>

      <section className="d-section" aria-labelledby="pipeline">
        <h2 id="pipeline" className="d-h2">
          The pipeline
        </h2>
        <ol className="d-steps">
          <li>
            <b>Job.</b> <code>node kit/demo/scripts/snapshot-carbon.mjs</code>{" "}
            fetches the API and writes{" "}
            <code>public/kit-data/live/carbon.json</code> (written to a temp
            file, then renamed, so a poll never reads half a file). Shape:{" "}
            <code>{"{generatedAt, source, licence, region, current, mix, history}"}</code>,
            typed as <code>LiveSnapshot</code> in <code>kit/live/types.ts</code>.
          </li>
          <li>
            <b>Later: cron to R2.</b> A Vercel Cron or GitHub Actions{" "}
            <code>schedule:</code> workflow runs the same script every 30
            minutes (a few minutes after :00 and :30), then uploads the file to
            R2 with <code>Cache-Control: public, max-age=60</code>. Point{" "}
            <code>url</code> at the R2 object (CORS allowing GET from
            keymetrics.world). Nothing else changes.
          </li>
          <li>
            <b>Build.</b> The page imports the committed snapshot, so its HTML
            always carries real figures, with JS off too.
          </li>
          <li>
            <b>Read.</b> <code>useSnapshot</code> polls the file and re-renders
            only when <code>generatedAt</code> moves on.
          </li>
        </ol>
      </section>

      {skinIds.map((id) => (
        <section key={id} className="d-section" aria-labelledby={`tpl-${id}`}>
          <h2 id={`tpl-${id}`} className="d-h2">
            Template: LiveDashboard · {skins[id].name}
          </h2>
          <p className="d-note">
            Header with the Day mark and LivePulse, hero figure, ticker, a
            24-hour line, the last-updated stamp, sources and the stale
            fallback. Polling every minute; stale after 2 hours.
          </p>
          <SkinScope skin={id} className="d-live-frame">
            <LiveDashboard
              url={SNAP_URL}
              initial={carbon}
              day={skinDay[id]}
              topic="Energy · live"
              headline="How much carbon is Britain's electricity emitting right now?"
              dek="Grams of CO₂ for every kilowatt-hour on the grid, re-estimated each half-hour as the generation mix shifts between gas, wind, nuclear and imports."
              interval={MIN}
              staleAfter={120 * MIN}
              cadence="every 30 minutes"
              headingLevel={2}
            />
          </SkinScope>
        </section>
      ))}

      <section className="d-section" aria-labelledby="usage">
        <h2 id="usage" className="d-h2">
          Template props
        </h2>
        <Props
          rows={[
            ["url", "Snapshot to poll: /kit-data/live/<name>.json now, the R2 URL later."],
            ["initial", "The same snapshot, imported at build time (LiveSnapshot)."],
            ["day, topic, headline, dek", "Story framing. The headline is static; the live finding sits in the hero and chart title."],
            ["interval / staleAfter / retryBase", "Poll period (default 60 s), stale threshold (default 15 min), first retry (default 5 s)."],
            ["cadence", "How often the job writes, for the stamp: \"every 30 minutes\"."],
            ["timeZone", "Zone for every absolute time (default Europe/London, always printed)."],
            ["headingLevel", "1 on a story page, 2 when embedded."],
          ]}
        />
      </section>

      <section className="d-section" aria-labelledby="hook">
        <h2 id="hook" className="d-h2">
          useSnapshot
        </h2>
        <p className="d-note">
          <code>
            useSnapshot(url, {"{initial, interval, staleAfter, retryBase, maxBackoff}"})
          </code>{" "}
          → <code>{"{data, generatedAt, status, failures, now}"}</code>
        </p>
        <Props
          rows={[
            ["status", "\"live\" (fresh, polls succeeding), \"stale\" (older than staleAfter), \"offline\" (last poll failed)."],
            ["polling", "Every interval ±10% jitter. Paused while the tab is hidden; resumes on return or when the browser comes back online."],
            ["backoff", "On failure: retryBase × 2ⁿ, half of it random, capped at maxBackoff (default 5 min). A hidden tab never skips a pending backoff."],
            ["no-op polls", "Sends If-None-Match with the last ETag (a 304 changes nothing) and ignores any file whose generatedAt isn't newer."],
            ["now", "Minute-rounded clock shared by all live parts; null on the server, so static HTML never depends on the build clock."],
          ]}
        />
      </section>

      <section className="d-section" aria-labelledby="status">
        <h2 id="status" className="d-h2">
          LivePulse and StaleBanner
        </h2>
        <p className="d-note">
          <code>{"<LivePulse generatedAt status timeZone? />"}</code>: a dot
          that pulses while live (and holds still under reduced motion), “Live · 4 min
          ago” or “Updated 3 h ago”, refreshed each minute; the full time is in
          the <code>&lt;time&gt;</code> title. Server HTML shows the clock time.{" "}
          <code>{"<StaleBanner generatedAt status timeZone? />"}</code>: an
          inline notice, never an overlay, naming the moment on screen. Each
          demo below is a real polling instance.
        </p>
        <div className="d-live-grid">
          <SkinScope skin="instrument" className="d-live-card">
            <p className="d-label">Instrument · carbon.json, stale after 2 h</p>
            <LiveStatusDemo url={SNAP_URL} initial={carbon} staleAfter={120 * MIN} />
          </SkinScope>
          <SkinScope skin="terminal" className="d-live-card">
            <p className="d-label">Terminal · same feed, stale after 2 h</p>
            <LiveStatusDemo url={SNAP_URL} initial={carbon} staleAfter={120 * MIN} />
          </SkinScope>
          <SkinScope skin="instrument" className="d-live-card d-live-demo-card">
            <p className="d-label">
              Demo of the stale state: same file, threshold set to 1 minute,
              which the baked snapshot always exceeds
            </p>
            <LiveStatusDemo url={SNAP_URL} initial={carbon} staleAfter={MIN} />
          </SkinScope>
          <SkinScope skin="terminal" className="d-live-card d-live-demo-card">
            <p className="d-label">
              Demo of the offline state: polls a file that doesn&apos;t exist
              (404), retrying with backoff from 2 s, capped at 1 min
            </p>
            <LiveStatusDemo
              url="/kit-data/live/missing.json"
              initial={carbon}
              interval={10_000}
              retryBase={2_000}
              maxBackoff={MIN}
              staleAfter={120 * MIN}
            />
          </SkinScope>
        </div>
      </section>

      <section className="d-section" aria-labelledby="ticker">
        <h2 id="ticker" className="d-h2">
          Ticker and DeltaBadge
        </h2>
        <p className="d-note">
          <code>{"<Ticker items label since? />"}</code> with{" "}
          <code>{"items: {label, value, delta?, deltaSuffix?, deltaDecimals?, better?}[]"}</code>.
          Server-safe, laid out as an even grid. Changes use the shared numbers{" "}
          <code>{"<DeltaBadge value better? period? context? suffix? decimals? />"}</code>{" "}
          (<code>@/kit/numbers/delta-badge</code>):
          ▲/▼ plus the change as text. Colour means good or bad, never
          direction: <code>--k-good</code> for a move in the{" "}
          <code>better</code> direction (<code>&quot;up&quot;</code> or{" "}
          <code>&quot;down&quot;</code>), <code>--k-bad</code> against it, and
          ink when <code>better</code> is omitted or null. Here: gas and coal
          (down is better), wind, solar and hydro (up is better); imports,
          nuclear, biomass and other stay ink.
        </p>
        {skinIds.map((id) => (
          <SkinScope key={id} skin={id} className="d-live-part">
            <p className="d-label">{skins[id].name}</p>
            <Ticker
              items={mixItems}
              label="Generation mix"
              since="since the previous half-hour"
            />
            <p className="d-live-badges">
              <DeltaBadge value={-6} decimals={0} suffix="g" better="down" /> fall, down is
              better · <DeltaBadge value={6} decimals={0} suffix="g" better="down" /> rise,
              down is better · <DeltaBadge value={0.4} suffix=" pts" />{" "}
              neutral · <DeltaBadge value={0} decimals={0} suffix="g" />
            </p>
          </SkinScope>
        ))}
      </section>

      <section className="d-section" aria-labelledby="line">
        <h2 id="line" className="d-h2">
          HistoryLine
        </h2>
        <p className="d-note">
          <code>{"<HistoryLine points unit format? timeZone? />"}</code> with{" "}
          <code>{"points: {t, v, e?}[]"}</code>. One line, no d3, server-safe.
          The SVG stretches; ticks, dots and callouts are HTML, so text stays
          12 px or more at 375 px. Calls out the 24-hour high, the low and “now”;
          dashed where values are forecasts (<code>e: true</code>).
        </p>
        <div className="d-live-grid">
          {skinIds.map((id) => (
            <SkinScope key={id} skin={id} className="d-live-part">
              <ChartFrame
                day={skinDay[id]}
                title="Carbon intensity over the last 24 hours"
                subtitle={`${carbon.region}, ${carbon.current.unit}, half-hourly`}
                source={`${carbon.source.name}, ${carbon.licence.name}`}
                alt="Line chart of Great Britain's grid carbon intensity over the last 24 hours."
              >
                <HistoryLine points={carbon.history} unit="g" />
              </ChartFrame>
            </SkinScope>
          ))}
        </div>
      </section>
    </main>
  )
}
