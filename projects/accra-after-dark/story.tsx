import { MapStep, MapStory } from "@/kit/maps/map-story"
import { NightLights } from "@/kit/maps/night-lights/night-lights"
import type { NightOutage } from "@/kit/maps/night-lights/types"
import type { StoryProps } from "@/kit/project/story"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import outagesJson from "./data/public/outages.json"
import seriesJson from "./data/public/series.json"
import summaryJson from "./data/public/summary.json"

/*
 * accra-after-dark: the West African coast at night, every month since 2012,
 * from NASA's Black Marble (VNP46A3 C2), with Ghana's load-shedding periods
 * on the timeline. One map (kit/maps/night-lights), five steps.
 * Every number comes from data/public (build.py) via summary.json.
 */

type Summary = { id: string; value: number | null; unit?: string; period?: string }
type Outage = { id: string; country: string; start: string; end: string; overnight: string; title: string }
type City = { name: string; index: (number | null)[] }

const summary = summaryJson as Summary[]
const outageRows = outagesJson as Outage[]
const series = seriesJson as unknown as { months: string[]; cities: Record<string, City> }

function val(id: string): number {
  const row = summary.find((s) => s.id === id)
  if (!row || row.value == null) throw new Error(`accra-after-dark: summary.json has no value for ${id}`)
  return row.value
}

const pct = (v: number) => `${Math.round(Math.abs(v))}%`
const times = (v: number) => v.toFixed(1)

const BASE = "/trends-data/accra-after-dark/v1/"
const ym = (d: string) => d.slice(0, 7)

/** Ghana's periods only (the comparison cities' episodes stay in the dialog's source table). */
const outages: NightOutage[] = outageRows
  .filter((o) => o.country === "Ghana")
  .map((o) => ({
    start: ym(o.start),
    end: ym(o.end || o.start),
    kind: o.overnight === "yes" ? "overnight" : o.overnight === "no" ? "evening" : "unknown",
    label: o.title,
  }))

export default function Story() {
  const deepest = val("accra_deepest_gap")
  const mean2015 = val("accra_2015_mean_gap")
  const x = {
    accra: val("accra_light_x_2012_2025"),
    abidjan: val("abidjan_light_x_2012_2025"),
    dakar: val("dakar_light_x_2012_2025"),
    lagos: val("lagos_light_x_2012_2025"),
  }
  const city = (k: string) => series.cities[k].index

  return (
    <MapStory
      id="accra-after-dark"
      label="Map of the West African coast at night, month by month since 2012, with Ghana's power cuts on a timeline"
      source="NASA Black Marble (VNP46A3, VNP46A4); GHSL Urban Centre Database; outage dates from Ghanaian news and official sources"
      stage={
        <NightLights
          id="accra-after-dark"
          base={BASE}
          places={[
            { id: "coast", label: "Coast", mapLabel: false },
            { id: "dakar", label: "Dakar" },
            { id: "abidjan", label: "Abidjan" },
            { id: "accra", label: "Accra" },
            { id: "lagos", label: "Lagos" },
          ]}
          start={{ view: "accra", month: "2015-07" }}
          poster={{ view: "accra", months: ["2014-07", "2015-07"] }}
          alt={`Accra at night in July 2014 and July 2015. In July 2015, during Ghana's power cuts, the city was ${pct(deepest)} darker than other West African cities suggested it should be.`}
          series={[
            { view: "accra", label: "Accra's light", values: city("accra") },
            { view: "abidjan", label: "Abidjan's light", values: city("abidjan") },
            { view: "lagos", label: "Lagos's light", values: city("lagos") },
            { view: "dakar", label: "Dakar's light", values: city("dakar") },
          ]}
          outages={outages}
          outagesLabel="Ghana's power cuts"
        />
      }
    >
      <MapStep title="The coast at night" view="coast" month="2012-01">
        Every night, a NASA satellite photographs West Africa in the small hours. Each frame here is a month of those photos, cloud and haze removed.
      </MapStep>
      <MapStep title="Dumsor" view="accra" month="2015-07">
        In July 2015, with whole neighbourhoods cut off for a day at a time, Accra was {pct(deepest)} darker than other West African cities suggested it should be. Across the year it ran {pct(mean2015)} short.
      </MapStep>
      <MapStep title="The lights come back" view="accra" month="2016-01">
        The government declared the cuts over on 30 December 2015. By January the city was back where the other cities said it should be.
      </MapStep>
      <MapStep title="2024: too cloudy to tell" view="accra" month="2024-04">
        The cuts returned in 2024, without a published timetable. The monthly pictures dip, but clouds hid almost every clear view, and the clear nights show no drop, so I can&apos;t call it.
      </MapStep>
      <MapStep title="Growing anyway" view="coast" month="2025-12">
        Since 2012 Accra&apos;s light has grown {times(x.accra)} times, faster than Abidjan ({times(x.abidjan)}), Dakar ({times(x.dakar)}) or Lagos ({times(x.lagos)}).
      </MapStep>
    </MapStory>
  )
}

/** The Methodology dialog: how it was measured and what it leaves out, in plain words. */
export function methodology(): MethodologyParts {
  const good = val("accra_mean_good_share")
  const yoy = val("accra_yoy_deepest")
  const noaa = val("noaa20_r")
  const placebo = val("placebo_space_rank_2015")
  return {
    method: (
      <>
        <p>
          The pictures are NASA&apos;s Black Marble monthly night-light composites (VNP46A3) from the VIIRS instrument on the Suomi NPP satellite, which passes over West Africa at about half past one in the morning. Each pixel is about half a kilometre across. I use the near-nadir composite (the clearest views), drop every pixel NASA flags as gap-filled (an older value carried forward, which hides outages), and treat a month where under half of a city has a fresh view as a gap.
        </p>
        <p>
          A city&apos;s light is the sum of the radiance inside its urban-centre outline from the EU&apos;s Global Human Settlement Layer (2025 extent). To ask what Accra would have looked like without the cuts, I built a synthetic Accra: a weighted mix of nine West African cities that Ghana&apos;s grid does not supply, plus a trend and the seasons, fitted on the months around each test period with no reported cuts. The gap between the real and the synthetic Accra is the dimming. Lomé, Cotonou, Ouagadougou and Niamey are left out because they bought power from Ghana or its neighbours during the crisis.
        </p>
        <p>
          The timeline&apos;s bands are every load-shedding period I could date from Ghanaian news and official sources. A solid band means the published hours covered the satellite&apos;s pass; an outlined one means they did not; a hatched one means the hours were never published. The coast view uses NASA&apos;s annual composite (VNP46A4), so it changes once a year.
        </p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          Year on year, without the synthetic Accra, July 2015 was {pct(yoy)} below July 2014.
        </li>
        <li>
          When I run the same test on each of the comparison cities, two of them show even bigger gaps in 2015, so Accra ranks {placebo === 3 ? "third" : placebo}{" "}of ten: the dip is clear against Accra&apos;s own history, less so against every other city&apos;s.
        </li>
        <li>
          This part of the world is cloudy: only {pct(good)}{" "}of Accra&apos;s pixel-months are flagged good quality; the rest are usable but noisier. Using good-quality pixels alone leaves too few to measure.
        </li>
        <li>
          A second satellite, NOAA&apos;s newer one, agrees with Suomi NPP month to month over Accra since 2018 (correlation {noaa.toFixed(2)}).
        </li>
        <li>Night light measures streetlights, homes and generators together. A city running on generators can stay lit during a grid cut.</li>
      </ul>
    ),
  }
}
