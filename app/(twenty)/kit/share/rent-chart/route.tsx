import { ImageResponse } from "next/og"

import { gbp, londonRent } from "@/kit/demo/london-rent"
import { ogFonts, RankedChartImage } from "@/kit/share/og"

// The /kit London rent chart as a 1600×900 PNG with the credit baked in.
// Built once at build time.
export const dynamic = "force-static"

export async function GET() {
  const rows = londonRent.rows
  const top = rows.reduce((a, b) => (b.value > a.value ? b : a))
  const min = Math.min(...rows.map((r) => r.value))
  const cheapest = rows.filter((r) => r.value === min).map((r) => r.name)
  const ratio = (top.value / min).toFixed(1)
  return new ImageResponse(
    (
      <RankedChartImage
        day={1}
        title={`The priciest borough costs ${ratio}× the cheapest`}
        subtitle="Median monthly rent, one-bedroom homes, by London borough, Apr 2025–Mar 2026"
        callout={`${ratio}×`}
        calloutNote={`+${gbp(top.value - min)} a month: ${top.name} ${gbp(top.value)}, against ${gbp(min)} in ${cheapest.join(", ").replace(/, ([^,]*)$/, " and $1")}.`}
        source={`${londonRent.source}. Agreed rents, not asking prices. ${londonRent.licence}.`}
        rows={rows}
        highlight={[top.name, ...cheapest]}
        format={gbp}
        reference={{
          value: londonRent.londonMedian,
          label: `London median ${gbp(londonRent.londonMedian)}`,
        }}
      />
    ),
    {
      width: 1600,
      height: 900,
      fonts: await ogFonts(),
    }
  )
}
