import { nightFrameDataUrl } from "@/kit/maps/night-lights/card-frame"
import type { CardVisualProps } from "@/kit/project/story"
import { ink } from "@/kit/share/card-fit"

import seriesJson from "./data/public/series.json"
import summaryJson from "./data/public/summary.json"

/*
 * The social cards' visual (kit/project/story.ts CardModule):
 * - Accra from space in July 2015, the deepest month of dumsor
 *   (public/trends-data/accra-after-dark/v1/, NASA Black Marble VNP46A3),
 *   coloured with the kit's night ramp;
 * - beside it (below it on the portrait), Accra's monthly night light
 *   2012–2018 on a log scale (data/public/series.json, 2012 = 100) in the accent,
 *   the expected line for 2012–2018 dashed in grey, and the shortfall
 *   shaded in the accent: the 2015 dip, labelled with Accra's deepest
 *   year-on-year drop (summary.json accra_yoy_deepest) and its month. No axes;
 *   gap months break the line. card.alt describes both.
 */

const BASE = "/trends-data/accra-after-dark/v1/"
const MONTH = "2015-07"
const AR = 214 / 156

type City = { index: (number | null)[]; expected?: (number | null)[] }
const data = seriesJson as unknown as { months: string[]; cities: Record<string, City> }
const accra = data.cities.accra
// The window where the expected line exists (build.py: 2012–2018), so the dip reads.
const keep = data.months.map((m, i) => (accra.expected?.[i] != null || (m >= "2012-01" && m <= "2018-12") ? i : -1)).filter((i) => i >= 0)
const first = keep[0]
const last = keep[keep.length - 1]
const actual = accra.index.slice(first, last + 1)
const expected = (accra.expected ?? []).slice(first, last + 1)

// The label on the dip: the deepest year-on-year drop and the month it fell in.
const deepest = (summaryJson as { id: string; value: number | null; period?: string }[]).find((r) => r.id === "accra_yoy_deepest")
if (!deepest || deepest.value == null || !deepest.period) throw new Error("accra-after-dark card: summary.json has no accra_yoy_deepest")
const dipIndex = data.months.indexOf(deepest.period) - first
const [dipYear, dipMonth] = deepest.period.split("-").map(Number)
const dipLabel = {
  value: `${deepest.value < 0 ? "−" : "+"}${Math.round(Math.abs(deepest.value))}%`,
  // the comparison is the same month a year before, not the dashed expected line
  month: `${new Date(Date.UTC(dipYear, dipMonth - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" })} ${dipYear} vs ${dipYear - 1}`,
}

function scales(width: number, height: number, stroke: number) {
  const pad = stroke * 3
  const all = [...actual, ...expected].filter((v): v is number => v != null && v > 0)
  const lo = Math.log(Math.min(...all))
  const hi = Math.log(Math.max(...all))
  const n = actual.length
  const x = (i: number) => pad + (i / (n - 1)) * (width - 2 * pad)
  const y = (v: number) => height - pad - ((Math.log(v) - lo) / (hi - lo)) * (height - 2 * pad)
  return { x, y }
}

function Line({ width, height, stroke }: { width: number; height: number; stroke: number }) {
  const { x, y } = scales(width, height, stroke)
  const path = (vs: (number | null)[]) => {
    let d = ""
    let pen = false
    vs.forEach((v, i) => {
      if (v == null || v <= 0) {
        pen = false
        return
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }
  // Shortfall polygons: runs of months where both exist and actual < expected.
  const shade: string[] = []
  let run: number[] = []
  const flush = () => {
    if (run.length > 1) {
      const top = run.map((i) => `${x(i).toFixed(1)} ${y(expected[i]!).toFixed(1)}`)
      const bottom = [...run].reverse().map((i) => `${x(i).toFixed(1)} ${y(actual[i]!).toFixed(1)}`)
      shade.push(`M${top.join(" L")} L${bottom.join(" L")} Z`)
    }
    run = []
  }
  actual.forEach((a, i) => {
    const e = expected[i]
    if (a != null && e != null && a < e) run.push(i)
    else flush()
  })
  flush()
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {shade.map((d, i) => (
        <path key={i} d={d} fill={ink.accent} fillOpacity={0.3} />
      ))}
      <path d={path(expected)} fill="none" stroke={ink.ink2} strokeWidth={stroke * 0.7} strokeDasharray={`${stroke * 1.6} ${stroke * 1.6}`} />
      <path d={path(actual)} fill="none" stroke={ink.accent} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function AccraCard({ width, height }: CardVisualProps) {
  const gap = Math.round(Math.min(width, height) * 0.04)
  const portrait = height > width
  const stroke = Math.max(1.5, Math.min(width * 0.005, height * 0.01, 4))
  const src = nightFrameDataUrl(BASE, "accra", MONTH, 3)
  // Landscape: frame on the left at full height, line fills the rest.
  // Portrait: frame on top at full width, line below.
  const fw = portrait ? width : Math.min(height * AR, width * 0.5)
  const fh = fw / AR
  const lw = portrait ? width : width - fw - gap
  const lh = portrait ? Math.max(0, height - fh - gap) : height
  const chartH = Math.min(lh, portrait ? lh : fh)
  const dipV = actual[dipIndex]
  const { x, y } = scales(lw, chartH, stroke)
  const fs = Math.round(Math.max(28, Math.min(60, lw * 0.075, chartH * 0.14)))
  // Just right of the dip's lowest point, its baseline on the chart's bottom edge.
  const labelH = fs * 1.85
  const lx = dipV != null ? x(dipIndex) + stroke * 4 : 0
  const ly = dipV != null ? Math.min(chartH - labelH, y(dipV) - labelH / 2) : 0
  return (
    <div style={{ display: "flex", flexDirection: portrait ? "column" : "row", width, height, gap }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={fw} height={fh} style={{ borderRadius: Math.round(gap / 3) }} alt="" />
      ) : null}
      <div style={{ display: "flex", alignItems: "center", width: lw, height: lh }}>
        <div style={{ display: "flex", position: "relative", width: lw, height: chartH }}>
          <Line width={lw} height={chartH} stroke={stroke} />
          {dipV != null ? (
            <div style={{ position: "absolute", left: lx, top: ly, display: "flex", flexDirection: "column", padding: `0 ${Math.round(fs * 0.2)}px`, backgroundColor: ink.paper, fontFamily: "Inter", lineHeight: 1.1 }}>
              <div style={{ display: "flex", fontSize: fs, fontWeight: 600, color: ink.accentInk }}>{dipLabel.value}</div>
              <div style={{ display: "flex", fontSize: Math.round(fs * 0.7), color: ink.ink2 }}>{dipLabel.month}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
