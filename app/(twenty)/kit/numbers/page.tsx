import type { Metadata } from "next"

import { SkinScope } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { treasuryHolders } from "@/kit/demo/treasury-holders"
import { usInterest } from "@/kit/demo/us-interest"
import { BarChartRace, type RaceFrame } from "@/kit/numbers/bar-chart-race"
import { BigStat } from "@/kit/numbers/big-stat"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import { quarterLabel } from "@/kit/numbers/format"
import { LiveCounter } from "@/kit/numbers/live-counter"
import { houseSkinIds, skinDay, skins, type SkinId } from "@/kit/skins"

import "../kit-docs.css"

export const metadata: Metadata = {
  title: "Numbers and motion · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for the /20 kit: big numbers, count-ups, deltas, live counters and the bar chart race.",
  robots: { index: false },
}

const skinIds = [...houseSkinIds]

// ---- derived from the demo data (no hand-typed figures)
const frames = treasuryHolders.frames as unknown as RaceFrame[]
const first = frames[0]
const latest = frames[frames.length - 1]
const val = (f: RaceFrame, name: string) => f.rows.find((r) => r.name === name)?.value
const rankOf = (f: RaceFrame, name: string) =>
  [...f.rows].sort((a, b) => b.value - a.value).findIndex((r) => r.name === name) + 1
const pct = (a: number, b: number) => (a / b - 1) * 100

const tether = val(latest, "Tether")!
const tetherFirst = val(frames.find((f) => f.label === treasuryHolders.tetherFrom)!, "Tether")!
const tetherRank = rankOf(latest, "Tether")
const latestRanked = [...latest.rows].sort((a, b) => b.value - a.value)
const justAbove = latestRanked[tetherRank - 2]
const china = { now: val(latest, "China")!, then: val(first, "China")! }
const japan = { now: val(latest, "Japan")!, then: val(first, "Japan")! }

const interest = usInterest.fy2026
const interestChange = pct(usInterest.fy2026, usInterest.fy2025)
const tn = (v: number) => v / 1e12

const raceLabels = {
  "United Kingdom": "UK",
  "Cayman Islands": "Cayman Is.",
  "United Arab Emirates": "UAE",
}

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

function Pair({
  children,
  ids = skinIds,
}: {
  children: (skin: SkinId) => React.ReactNode
  ids?: SkinId[]
}) {
  return (
    <div className="d-skin-cols" style={{ marginTop: "var(--k-6)" }}>
      {ids.map((id) => (
        <SkinScope key={id} skin={id}>
          <p className="d-label" style={{ marginTop: 0 }}>
            Skin: {skins[id].name}
          </p>
          {children(id)}
        </SkinScope>
      ))}
    </div>
  )
}

function Props({ items }: { items: [string, string][] }) {
  return (
    <ul className="d-note" style={{ paddingLeft: "1.1em" }}>
      {items.map(([k, v]) => (
        <li key={k}>
          <code>{k}</code> {v}
        </li>
      ))}
    </ul>
  )
}

// ---- the second race: the same data at its quarter ends (every period in
// the demo ends a quarter: December, then Sep 2026), with a comparison entry
// and one annotation, both derived from the data
const monthNo: Record<string, string> = { Mar: "03", Jun: "06", Sep: "09", Dec: "12" }
const toQuarter = (label: string) => {
  const [mon, year] = label.split(" ")
  return quarterLabel(`${year}-${monthNo[mon]}`)
}
const qFrames: RaceFrame[] = frames.map((f) => ({ ...f, label: toQuarter(f.label) }))
const cmp = "Saudi Arabia"
const cmpRank = rankOf(latest, cmp)
// the first period the UK holds more than China, and stays ahead
const ukAhead = (f: RaceFrame) => val(f, "United Kingdom")! > val(f, "China")!
const ukFrom = frames.findIndex((f, i) => frames.slice(i).every(ukAhead))
const ukPass = qFrames[ukFrom].label
const ukLabel = frames[ukFrom].label

const tic = "US Treasury, TIC Major Foreign Holders"
const raceSource = (
  <>
    {tic} ({treasuryHolders.frames[0].label}–{treasuryHolders.latest}); Tether
    attestation reports (BDO), as published by Tether. Retrieved{" "}
    {treasuryHolders.retrieved}.
  </>
)

export default function NumbersPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit · numbers</p>
        <h1 className="d-title">Numbers and motion</h1>
        <p className="d-lede">
          Big numbers, count-ups, deltas, a live counter and a bar chart race.
          Every server render is the true, final value: motion only adds to a
          page that already reads correctly with JavaScript off, and nothing
          moves under <code>prefers-reduced-motion</code>. Data: US Treasury
          TIC holdings, Treasury interest expense, and Tether&rsquo;s own
          attestation figures.
        </p>
      </header>

      <section className="d-section" aria-labelledby="bigstat">
        <h2 id="bigstat" className="d-h2">
          BigStat
        </h2>
        <p className="d-note">
          One number, one line of context, an optional delta. Server component.
          The numeral is Geist 800 in every skin, never mono (mono puts the
          decimal point in a full-width cell, so &ldquo;2.1&rdquo; reads as
          &ldquo;21&rdquo;), with tabular figures.
        </p>
        <Props
          items={[
            ["value", "number to show"],
            ["prefix / suffix / decimals", "format, e.g. $ … tn, 2"],
            ["context", "one line that says what it is"],
            ["delta?", "{ value, period } rendered as a DeltaBadge"],
            ["source?", "short source line"],
            ["countUp?", "wrap the numeral in the CountUp island"],
            ["size?", '"lg" (default) or "md"'],
          ]}
        />
        <Pair>
          {() => (
            <div style={{ display: "grid", gap: "var(--k-6)" }}>
              <BigStat
                value={tn(interest)}
                prefix="$"
                suffix="tn"
                decimals={2}
                context="US federal interest on debt held by the public, fiscal 2026 (Oct 2025–Sep 2026)"
                delta={{ value: interestChange, period: "on fiscal 2025" }}
                source={`${usInterest.source}.`}
              />
              <BigStat
                size="md"
                value={japan.now}
                prefix="$"
                suffix="bn"
                decimals={1}
                context={`Japan, still the largest foreign holder of US Treasuries, ${treasuryHolders.latest}`}
                delta={{ value: pct(japan.now, japan.then), period: `since ${first.label}` }}
                source={`${tic}.`}
              />
            </div>
          )}
        </Pair>
      </section>

      <section className="d-section" aria-labelledby="countup">
        <h2 id="countup" className="d-h2">
          CountUp
        </h2>
        <p className="d-note">
          Island. Counts up once, 600–900 ms ease-out, the first time it
          scrolls into view. The server HTML is the final value, and a hidden
          copy reserves its width, so there is no layout shift. If it is
          already on screen at load, or the reader prefers reduced motion, it
          stays still. Use it through <code>BigStat countUp</code> or on its
          own.
        </p>
        <Props
          items={[
            ["value", "final value (the server render)"],
            ["from?", "start, default 0"],
            ["duration?", "ms, clamped to 600–900, default 800"],
            ["prefix / suffix / decimals", "format"],
          ]}
        />
        <Pair>
          {() => (
            <BigStat
              countUp
              value={tether}
              prefix="$"
              suffix="bn"
              decimals={1}
              context={`Tether's direct and indirect US Treasury exposure, ${treasuryHolders.latest}: more than all but ${tetherRank - 1} countries hold`}
              delta={{
                value: pct(tether, tetherFirst),
                period: `since ${treasuryHolders.tetherFrom}`,
              }}
              source="Tether Q3 2026 attestation (BDO), as published by Tether; not a TIC figure."
            />
          )}
        </Pair>
      </section>

      <section className="d-section" aria-labelledby="delta">
        <h2 id="delta" className="d-h2">
          DeltaBadge
        </h2>
        <p className="d-note">
          Server component, shared with the live Ticker. Arrow, value and
          period. Colour means good or bad, never direction: only when you
          say which way is better does a move take <code>--k-good</code> or{" "}
          <code>--k-bad</code>; otherwise the arrow and text stay ink.
          Screen readers hear the words: &ldquo;up 9.7% on fiscal 2025&rdquo;.
        </p>
        <Props
          items={[
            ["value", "signed change"],
            ["period?", 'what it is measured against, shown after the value, e.g. "year on year"'],
            ["better?", '"up" where a rise is good, "down" where a fall is good; omit for neutral ink (the default)'],
            ["context?", 'screen-reader-only context, e.g. "since the previous half-hour"'],
            ["suffix? / decimals? / prefix?", 'default "%" and 1'],
          ]}
        />
        <Pair>
          {() => (
            <ul
              style={{ display: "grid", gap: "var(--k-3)", padding: 0, listStyle: "none" }}
            >
              <li>
                US interest on public debt (better: down){" "}
                <DeltaBadge value={interestChange} period="on fiscal 2025" better="down" />
              </li>
              <li>
                China&rsquo;s Treasury holdings (neutral){" "}
                <DeltaBadge
                  value={pct(china.now, china.then)}
                  period={`since ${first.label}`}
                />
              </li>
              <li>
                Tether&rsquo;s Treasury exposure (neutral){" "}
                <DeltaBadge
                  value={pct(tether, tetherFirst)}
                  period={`since ${treasuryHolders.tetherFrom}`}
                />
              </li>
            </ul>
          )}
        </Pair>
      </section>

      <section className="d-section" aria-labelledby="live">
        <h2 id="live" className="d-h2">
          LiveCounter
        </h2>
        <p className="d-note">
          Island. Accrues a real annual total at a constant rate from the
          moment the page opens, on requestAnimationFrame at most ten times a
          second (once a second under reduced motion). The rate per second is
          always the hero, so the server render (and JS off) states a true
          figure; the running total appears under it only once JS runs, from
          its first non-zero tick, so the page never shows &ldquo;$0&rdquo;.
        </p>
        <Props
          items={[
            ["perYear | perDay", "the real total the rate comes from"],
            ["days?", "days the annual total covers, default 365"],
            ["prefix?", 'e.g. "$"'],
            ["label", "text after the running total (client only)"],
            ["rateLabel", "line under the rate, the hero"],
            ["basis", 'the figure, e.g. "$1.07tn in fiscal 2026"'],
            ["source", "citation"],
          ]}
        />
        <Pair>
          {() => (
            <LiveCounter
              perYear={interest}
              days={usInterest.fy2026Days}
              prefix="$"
              label="paid since you opened this page"
              rateLabel="paid in interest on US public debt"
              basis={`$${tn(interest).toFixed(2)}tn of interest in fiscal 2026 (Oct 2025–Sep 2026)`}
              source={`${usInterest.source}, ${usInterest.measure.toLowerCase()}, FY2026. Retrieved ${usInterest.retrieved}.`}
            />
          )}
        </Pair>
      </section>

      <section className="d-section" aria-labelledby="race">
        <h2 id="race" className="d-h2">
          BarChartRace
        </h2>
        <p className="d-note">
          Island for Day 5. Ranked bars per period, reordering with 200 ms
          transform-only glides. Play/pause, a scrubber, the period label large,
          one highlight in the accent and the rest grey, direct labels and
          values. If the highlight ranks below the cut it gets a pinned row
          with its true rank, under a dashed gap marker and the row ranked
          directly above it, so a &ldquo;just behind&rdquo; title names a
          row the reader can see. The server render is the final period as a static
          ranked chart. Under reduced motion it never autoplays.
        </p>
        <Props
          items={[
            ["frames", "[{ label, rows: [{ name, value }] }], oldest first"],
            ["highlight", "the one entity in the accent"],
            ["top?", "rows shown, default 10"],
            ["labels?", "short display names"],
            ["compare?", "one comparison entity in ink-2 with an ink label (never a second accent); pinned with its rank when below the cut"],
            ["compareRank?", "false when the comparison is outside the ranked set: no rank shown, and rows below it keep their own ranks (default true)"],
            ["missingNote?", "pinned-row text when the highlight has no value (same as missing[highlight])"],
            ["missing?", "{ [entity]: note } for periods with no value, e.g. before its first data point; without a note the entity shows nothing, never zero"],
            ["annotations?", "[{ at, until?, name?, text }]: one note tied to a period label (shown from at to until, default the end), with a † on the named row"],
            ["initial?", "label of the period the server renders (and JS-off readers see); default the last"],
            ["holdMs?", "ms per period while playing, default 1100"],
            ["scale?", "\"frame\": each period's leader fills the track (default); \"all\": one scale for every period, so growth shows"],
            ["prefix / suffix / decimals", "value format"],
          ]}
        />
        <p className="d-note">
          Quarter-end frames: label them with <code>quarterLabel(&quot;2026-09-30&quot;)</code>{" "}
          (kit/numbers/format.ts) → &ldquo;Q3 2026&rdquo;. Recording:{" "}
          <code>pnpm assets</code> (kit/cli/record/chart-story.mjs) calls{" "}
          <code>ctx.holdRace()</code>, scrolls to the race, then{" "}
          <code>ctx.playRace()</code>, which dispatches{" "}
          <code>k-race:play</code> on <code>.k-numbers-race</code> and waits for{" "}
          <code>data-race-state=&quot;done&quot;</code>: the whole race, from its
          first period, every time. Budget frames × holdMs + about 3 s inside
          the 20 s cap (27 × 600 ms fits). In a browser,{" "}
          <code>?race=start</code> makes every race wait at its first period
          and play when it scrolls into view, even if it is on screen at load.
        </p>
        <Pair>
          {() => (
            <ChartFrame
              day={5}
              title={`Tether's Treasury pile would rank ${ordinal(tetherRank)} among foreign holders, just behind ${justAbove.name}`}
              subtitle={`US Treasury securities held, US$ billion, top 10 holders plus Tether and the holder just above it, ${first.label}–${treasuryHolders.latest}`}
              note={`Country figures are TIC custody data, which attribute holdings to the custodian's country. Tether's is its own reported direct and indirect exposure (T-bills plus reverse repos), shown from ${treasuryHolders.tetherFrom}, the first year-end with a comparable figure; it is not part of TIC.`}
              source={raceSource}
              alt={`Bar chart race of the largest foreign holders of US Treasury securities from ${first.label} to ${treasuryHolders.latest}. China led in ${first.label} with $${china.then.toLocaleString("en-GB")}bn; by ${treasuryHolders.latest} Japan leads with $${japan.now.toLocaleString("en-GB")}bn and China has fallen to $${china.now.toLocaleString("en-GB")}bn. Tether's reported exposure of $${tether}bn would rank ${ordinal(tetherRank)}.`}
            >
              <BarChartRace
                frames={frames}
                highlight="Tether"
                labels={raceLabels}
                missingNote={`Tether: no comparable figure before ${treasuryHolders.tetherFrom}`}
              />
            </ChartFrame>
          )}
        </Pair>

        <h3 className="d-h3" id="race-compare">
          With a comparison, an annotation and quarter labels
        </h3>
        <p className="d-note">
          The same TIC data at its quarter ends. {cmp} is the comparison:
          dark ink, never in the top 10, so it is always pinned with its rank.
          Tether shows its note until its first figure. One annotation, tied
          to {ukPass}, marks the row it names. Shown in Instrument and in
          Treasury Paper, whose highlight is an engraving ink.
        </p>
        <Pair ids={["instrument", "treasury"]}>
          {(id) => (
            <ChartFrame
              day={skinDay[id]}
              title={`Tether would rank ${ordinal(tetherRank)}, just behind ${justAbove.name}; ${cmp} is ${ordinal(cmpRank)}`}
              subtitle={`US Treasury securities held, US$ billion, top 10 plus Tether and ${cmp}, at quarter ends, ${qFrames[0].label}–${qFrames[qFrames.length - 1].label}`}
              note={`Q4 periods are December holdings; ${qFrames[qFrames.length - 1].label} is September 2026. Tether's figure is its own reported direct and indirect exposure (T-bills plus reverse repos), not part of TIC.`}
              source={raceSource}
              alt={`Bar chart race of the largest foreign holders of US Treasury securities, ${qFrames[0].label} to ${qFrames[qFrames.length - 1].label}, with Tether highlighted and ${cmp} as the comparison. The United Kingdom holds more than China from ${ukLabel} on. In ${treasuryHolders.latest} Tether's reported exposure of $${tether}bn would rank ${ordinal(tetherRank)} and ${cmp}, at $${val(latest, cmp)}bn, ${ordinal(cmpRank)}.`}
            >
              <BarChartRace
                frames={qFrames}
                highlight="Tether"
                compare={cmp}
                labels={raceLabels}
                missing={{
                  Tether: `Tether: no comparable figure before ${toQuarter(treasuryHolders.tetherFrom)}`,
                }}
                annotations={[
                  {
                    at: ukPass,
                    name: "United Kingdom",
                    text: `UK custody holdings pass China's in ${ukPass} and stay ahead`,
                  },
                ]}
              />
            </ChartFrame>
          )}
        </Pair>
      </section>
    </main>
  )
}
