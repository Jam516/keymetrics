import type { CardVisualProps } from "@/kit/project/story"
import { ink } from "@/kit/share/card-fit"

import ranksJson from "./data/public/district-ranks.json"
import leaderboard from "./data/public/leaderboard.json"

/*
 * The social cards' visual (kit/project/story.ts CardModule): E5 pulling
 * away from TS1, in front of every house district in England and Wales.
 *
 * - Blue: E5's repeat-sales house price index, 1995 = 100, to January–April
 *   2026; ink-2: TS1's (leaderboard.json districts.series.houses best/worst).
 * - Faint grey: each of the 2,136 ranked house districts as its annualised
 *   rate compounded over the same span (district-ranks.json houses, in basis
 *   points): the constant-rate path from 100 that ends where that rate ends.
 *   The span is the one E5's own figures imply, ln(1 + total return) /
 *   ln(1 + annualised rate), so E5's line and its path end together.
 * Linear scale, no axes, no numbers; the only words are the two districts.
 */

type Entry = { district: string; index: number[] }
type Board = { annualised: number; total_return: number }
const series = leaderboard.districts.series.houses as { best: Entry; worst: Entry }
const e5 = series.best
const ts1 = series.worst
const e5Board = (leaderboard.districts.national.houses.best as Board[])[0]
const SPAN = Math.log(1 + e5Board.total_return) / Math.log(1 + e5Board.annualised)
const rates = Object.values(ranksJson.houses as Record<string, number[]>).map((v) => v[0] / 10000)

// Periods 0..n-2 are whole years at their centres; the last is the partial
// year, placed at the span's end.
const n = e5.index.length
const tOf = (i: number) => (i < n - 1 ? i : SPAN)
const top = Math.max(...e5.index, ...rates.map((r) => 100 * (1 + r) ** SPAN))
const bottom = Math.min(...ts1.index, 100)

export default function StreetTickerCard({ width, height, format }: CardVisualProps) {
  const tile = format === "tile"
  const font = tile ? 0 : Math.round(Math.max(18, Math.min(height * 0.085, 34)))
  const labelW = tile ? 0 : font * 2.6
  const stroke = Math.max(1.5, Math.min(width * 0.006, height * 0.012, 5))
  const pad = stroke * 3
  const plotW = width - labelW - pad
  const x = (t: number) => pad + (t / SPAN) * (plotW - pad)
  const y = (v: number) => pad + (1 - (v - bottom) / (top - bottom)) * (height - 2 * pad)
  const steps = 24
  const ray = (r: number) =>
    Array.from({ length: steps + 1 }, (_, k) => {
      const t = (k / steps) * SPAN
      return `${x(t).toFixed(1)},${y(100 * (1 + r) ** t).toFixed(1)}`
    }).join(" ")
  const line = (s: number[]) => s.map((v, i) => `${x(tOf(i)).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
  const endY = (s: number[]) => y(s[s.length - 1])
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {rates.map((r, i) => (
          <polyline key={i} points={ray(r)} fill="none" stroke={ink.grey} strokeOpacity={0.35} strokeWidth={Math.max(1, stroke * 0.5)} />
        ))}
        <polyline points={line(ts1.index)} fill="none" stroke={ink.paper} strokeWidth={stroke * 3.6} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line(ts1.index)} fill="none" stroke={ink.ink2} strokeWidth={stroke * 1.6} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line(e5.index)} fill="none" stroke={ink.paper} strokeWidth={stroke * 4.4} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line(e5.index)} fill="none" stroke={ink.accent} strokeWidth={stroke * 2.4} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {tile ? null : <Label text={e5.district} color={ink.accentInk} left={plotW + font * 0.4} top={endY(e5.index)} size={font} />}
      {tile ? null : <Label text={ts1.district} color={ink.ink2} left={plotW + font * 0.4} top={endY(ts1.index)} size={font} />}
    </div>
  )
}

function Label({ text, color, left, top, size }: { text: string; color: string; left: number; top: number; size: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top: top - size * 0.62,
        display: "flex",
        fontFamily: "Inter",
        fontWeight: 600,
        fontSize: size,
        lineHeight: 1.2,
        color,
      }}
    >
      {text}
    </div>
  )
}
