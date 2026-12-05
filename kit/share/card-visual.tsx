import type { CardVisualProps } from "@/kit/project/story"
import { ink } from "@/kit/share/card-fit"

/*
 * The kit's default card visual (kit/project/story.ts CardModule), for a
 * project without its own card.tsx and in the one `pnpm new` scaffolds: the
 * values in project.json `card.bars` as tall columns, the one marked `hi` in
 * the accent and the rest grey, no labels; with no bars, `card.big` (and its
 * suffix) set large in Fraunces light, in the accent. Both are claims
 * already (pnpm check scans the card), so nothing here is a new number.
 * Satori drawing: flexbox and inline SVG only.
 */
export function DefaultCardVisual({ project, width, height, format }: CardVisualProps) {
  const card = project.card
  const bars = card.bars ?? []
  if (bars.length) {
    const top = Math.max(...bars.map((b) => b.value), 1)
    const n = bars.length
    const gap = Math.max(4, Math.round(width * 0.04))
    // Columns at most a third of the width each, centred.
    const colW = Math.min(Math.floor((width - gap * (n - 1)) / n), Math.round(width / 3))
    const used = colW * n + gap * (n - 1)
    const x0 = Math.round((width - used) / 2)
    const r = Math.min(Math.round(colW * 0.06), 12)
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {bars.map((b, i) => {
          const h = Math.max(2, Math.round((height * b.value) / top))
          return (
            <rect
              key={b.label}
              x={x0 + i * (colW + gap)}
              y={height - h}
              width={colW}
              height={h + r}
              rx={r}
              fill={b.hi ? ink.accent : ink.grey}
            />
          )
        })}
      </svg>
    )
  }
  const size = Math.round(Math.min(height * 0.9, (width / Math.max(card.big.length + (card.suffix?.length ?? 0), 2)) * 1.6))
  return (
    <div
      style={{
        display: "flex",
        width,
        height,
        alignItems: "center",
        justifyContent: format === "tile" ? "center" : "flex-start",
        fontFamily: "Fraunces",
        fontWeight: 300,
        fontSize: size,
        lineHeight: 1,
        color: ink.accent,
      }}
    >
      {card.big}
      {card.suffix ?? ""}
    </div>
  )
}
