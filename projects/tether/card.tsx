import type { CardVisualProps } from "@/kit/project/story"
import { ink } from "@/kit/share/card-fit"

import raceJson from "./data/public/race_bills.json"

/*
 * The social cards' visual (kit/project/story.ts CardModule): the climb.
 * A bump chart of rank by quarter, from Tether's first T-bill figure (June
 * 2021) to the latest quarter, every rank from the race's frames
 * (data/public/race_bills.json, ranks over all countries plus Tether and
 * Circle). Grey: the 13 countries that held more bills than Tether in June
 * 2021. Blue: Tether, from 14th to 2nd, crossing all but one of them. No
 * axes and no labels; rank 1 at the top, and a line that falls below 14th
 * leaves the picture at the bottom.
 */

type Row = { name: string; value: number; kind: string; rank: number }
const frames = (raceJson.frames as { label: string; rows: Row[] }[]).filter((f) =>
  f.rows.some((r) => r.kind === "tether")
)
const tetherAt = (f: (typeof frames)[number]) => f.rows.find((r) => r.kind === "tether")!.rank
const first = frames[0]
const rivals = first.rows.filter((r) => r.kind === "country" && r.rank < tetherAt(first)).map((r) => r.name)
const BOTTOM = tetherAt(first)

/** Ranks per quarter for one name; null where it is not in the frame. */
const ranks = (pick: (f: (typeof frames)[number]) => number | undefined) => frames.map((f) => pick(f) ?? null)

export default function TetherCard({ width, height }: CardVisualProps) {
  const stroke = Math.max(1.5, Math.min(width * 0.008, height * 0.016, 6))
  const hi = stroke * 2.4
  const pad = hi * 1.6
  const x = (i: number) => pad + (i / (frames.length - 1)) * (width - 2 * pad)
  // Rank 1 at the top, Tether's starting rank at the bottom; lower ranks run off the edge.
  const y = (r: number) => pad + ((r - 1) / (BOTTOM - 1)) * (height - 2 * pad)
  // Smooth bump-chart segments: horizontal tangents at each quarter.
  const path = (rs: (number | null)[]) => {
    let d = ""
    let prev: [number, number] | null = null
    rs.forEach((r, i) => {
      if (r == null) {
        prev = null
        return
      }
      const pt: [number, number] = [x(i), y(r)]
      if (!prev) d += `M${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`
      else {
        const mx = (prev[0] + pt[0]) / 2
        d += `C${mx.toFixed(1)} ${prev[1].toFixed(1)} ${mx.toFixed(1)} ${pt[1].toFixed(1)} ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`
      }
      prev = pt
    })
    return d
  }
  const tether = ranks(tetherAt)
  const last = tether.length - 1
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {rivals.map((name) => (
        <path
          key={name}
          d={path(ranks((f) => f.rows.find((r) => r.name === name)?.rank))}
          fill="none"
          stroke={ink.grey}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <path d={path(tether)} fill="none" stroke={ink.paper} strokeWidth={hi + stroke * 1.6} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path(tether)} fill="none" stroke={ink.accent} strokeWidth={hi} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last)} cy={y(tether[last]!)} r={hi * 1.25} fill={ink.accent} stroke={ink.paper} strokeWidth={stroke} />
    </svg>
  )
}
