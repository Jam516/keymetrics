import { nightFrameDataUrl } from "@/kit/maps/night-lights/card-frame"
import type { CardVisualProps } from "@/kit/project/story"

/*
 * The social cards' visual (kit/project/story.ts CardModule): Accra from
 * space at night, July 2014 beside July 2015, the deepest month of dumsor
 * (public/trends-data/accra-after-dark/v1/, NASA Black Marble VNP46A3),
 * coloured with the kit's night ramp. No labels: card.alt and the thread
 * name the months.
 */

const BASE = "/trends-data/accra-after-dark/v1/"
const MONTHS = ["2014-07", "2015-07"]
const AR = 214 / 156

export default function AccraCard({ width, height }: CardVisualProps) {
  const gap = Math.round(Math.min(width, height) * 0.03)
  const portrait = height > width
  const n = MONTHS.length
  const fw = portrait ? Math.min(width, (height - gap) / n * AR) : Math.min((width - gap) / n, height * AR)
  const fh = fw / AR
  const frames = MONTHS.map((m) => nightFrameDataUrl(BASE, "accra", m, 3))
  return (
    <div
      style={{
        display: "flex",
        flexDirection: portrait ? "column" : "row",
        width,
        height,
        alignItems: "center",
        justifyContent: "center",
        gap,
      }}
    >
      {frames.map((src, i) =>
        src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={MONTHS[i]} src={src} width={fw} height={fh} style={{ borderRadius: Math.round(gap / 2) }} alt="" />
        ) : null
      )}
    </div>
  )
}
