import { MapStep, MapStory } from "@/kit/maps/map-story"
import { NightLights } from "@/kit/maps/night-lights/night-lights"
import type { NightOutage } from "@/kit/maps/night-lights/types"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

import outagesJson from "./data/public/outages.json"
import seriesJson from "./data/public/series.json"
import summaryJson from "./data/public/summary.json"

/*
 * accra-after-dark: the West African coast at night, every month since 2012,
 * from NASA's Black Marble (VNP46A3 C2), with Ghana's load-shedding periods
 * on the timeline. One map (kit/maps/night-lights), six steps.
 * Every number comes from data/public (build.py) via summary.json.
 * The page leads with model-free numbers (year on year, the daily dark-pixel
 * share); the model's expected line and its range live on the timeline and
 * in the Methodology dialog (CREW.md).
 */

type Summary = { id: string; value: number | null }
type Outage = { country: string; start: string; end: string; overnight: string; title: string; inAccra?: boolean }
type City = { index: (number | null)[]; expected?: (number | null)[] }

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

/** Ghana's periods that reached Accra (national, or naming Accra). */
const outages: NightOutage[] = outageRows
  .filter((o) => o.country === "Ghana" && o.inAccra !== false)
  .map((o) => ({
    start: ym(o.start),
    end: ym(o.end || o.start),
    kind: o.overnight === "yes" ? "overnight" : o.overnight === "no" ? "evening" : "unknown",
    label: o.title,
  }))

export default function Story() {
  const yoy = val("accra_yoy_deepest")
  const dark = val("daily_dark_share_accra_2015-07")
  const district = val("district_most_dimmed")
  const rebound = val("accra_2016_vs_2015")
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
      source="NASA Black Marble (VNP46A3, VNP46A2, VNP46A4); GHSL Urban Centre Database; geoBoundaries; outage dates from Ghanaian news and official sources"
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
          alt={`Accra at night in July 2014 and July 2015. In July 2015, during Ghana's power cuts, the city was ${pct(yoy)} darker than a year before, its deepest year-on-year drop since 2012.`}
          series={[
            {
              view: "accra",
              label: "Accra's light",
              values: city("accra"),
              expected: series.cities.accra.expected,
              expectedLabel: "expected from its growth and seasons",
              note: { month: "2015-07", text: "Dumsor" },
            },
            { view: "abidjan", label: "Abidjan's light", values: city("abidjan") },
            { view: "lagos", label: "Lagos's light", values: city("lagos") },
            { view: "dakar", label: "Dakar's light", values: city("dakar") },
          ]}
          outages={outages}
          outagesLabel="Ghana's power cuts"
          regions={{
            url: `${BASE}accra-districts.geojson`,
            view: "accra",
            format: "pct",
            caption: "2015 vs the average of 2014 and 2016",
            label: "Change in light by district, 2015 against the average of 2014 and 2016",
          }}
        />
      }
    >
      <MapStep title="The coast at night" view="coast" month="2012-01">
        Every night, a NASA satellite photographs West Africa in the small hours. Each city frame here is a month of those photos, cloudy nights left out; the coast view is a year.
      </MapStep>
      <MapStep title="Dumsor" view="accra" month="2015-07">
        In July 2015, with whole neighbourhoods cut off for a day at a time, Accra was {pct(yoy)} darker than a year before, its deepest year-on-year drop since 2012. On clear nights that month, {pct(dark)}{" "}of its lit areas shone at less than half their usual brightness.
      </MapStep>
      <MapStep title="Who went dark" view="accra" month="2015-07" regions showLabel="Show 2015">
        Across 2015, Ga East dimmed more than any other mostly urban district in Greater Accra: {pct(district)}{" "}below the average of 2014 and 2016.
      </MapStep>
      <MapStep title="The lights come back" view="accra" month="2016-01">
        The government declared the cuts over on 30 December 2015. In 2016, Accra&apos;s light was {pct(rebound)}{" "}above 2015&apos;s: recovery and a year&apos;s growth together.
      </MapStep>
      <MapStep title="2024: out of sight" view="accra" month="2024-04">
        The cuts came back several times in 2023 and 2024, some without a published timetable. Where the hours were published, most fell in the evening or the daytime, before the satellite passes, so it barely sees them.
      </MapStep>
      <MapStep title="Growing anyway" view="coast" play="2012-01:2025-12">
        In 2025 Accra&apos;s light was {times(x.accra)} times as bright as in 2012, faster growth than Abidjan ({times(x.abidjan)}), Dakar ({times(x.dakar)}) or Lagos ({times(x.lagos)}).
      </MapStep>
    </MapStory>
  )
}

/** The Methodology dialog: how it was measured and what it leaves out, in plain words. */
export function methodology(): MethodologyParts {
  const v = {
    gap: val("accra_deepest_gap"),
    mean: val("accra_2015_mean_gap"),
    noDonors: val("accra_gap_no_donors"),
    next: val("accra_yoy_next_deepest"),
    months: val("accra_yoy_valid_months"),
    darkAccra: val("daily_dark_share_accra_2015-07"),
    darkAbidjan: val("daily_dark_share_abidjan_2015-07"),
    darkDec: val("daily_dark_share_accra_2015-12"),
    darkJan: val("daily_dark_share_accra_2016-01"),
    lo: val("accra_gap_range_hi"),
    hi: val("accra_gap_range_lo"),
    meanLo: val("accra_mean2015_range_hi"),
    meanHi: val("accra_mean2015_range_lo"),
    noBamako: val("accra_gap_no_bamako"),
    withFM: val("accra_gap_with_freetown_monrovia"),
    windows: val("placebo_time_windows"),
    closest: val("placebo_time_closest"),
    good: val("accra_mean_good_share"),
    noaa: val("noaa20_growth_2018_2025"),
    snpp: val("snpp_growth_2018_2025"),
  }
  return {
    method: (
      <>
        <p>
          The pictures are NASA&apos;s Black Marble monthly night-light composites (VNP46A3) from the VIIRS instrument on the Suomi NPP satellite, which passes over West Africa at about half past one in the morning. Each pixel is about half a kilometre across. I use the near-nadir composite (the clearest views), drop every pixel NASA flags as gap-filled (an older value carried forward, which hides outages), and treat a month where under half of a city has a fresh view as a gap. A city&apos;s light is the sum of the radiance inside its urban-centre outline from the EU&apos;s Global Human Settlement Layer.
        </p>
        <p>
          The headline number needs no model: July 2015 against July 2014. Of the {v.months} months in Accra&apos;s record that can be compared with the same month a year earlier, it is the deepest drop; the next is {pct(v.next)}. NASA&apos;s daily pictures (VNP46A2) agree: on clear nights in July 2015, {pct(v.darkAccra)}{" "}of Accra&apos;s lit pixels were under half their usual July brightness (from the Julys of 2014, 2016 and 2017), against {pct(v.darkAbidjan)}{" "}in Abidjan on the same nights. In Accra the share fell from {pct(v.darkDec)}{" "}in December 2015 to {pct(v.darkJan)}{" "}in January 2016.
        </p>
        <p>
          The dashed line on the timeline is an expected Accra: its light fitted on the months around the crisis with no reported cuts (January to July 2012, and 2016 to 2018), allowing for its own growth, the seasons, and a weighted mix of nine cities in West and Central Africa that Ghana&apos;s grid does not supply. In July 2015 Accra was {pct(v.gap)}{" "}below it, and across 2015, {pct(v.mean)}{" "}below. Most of the expected line is Accra&apos;s own growth: with no comparison cities at all, July 2015 still comes out {pct(v.noDonors)}{" "}short. Because the fit includes 2016, the model assumes Accra had recovered by then; it can&apos;t date the recovery.
        </p>
        <p>
          The districts compare all of 2015 with the average of 2014 and 2016, so a fast-growing suburb isn&apos;t mistaken for a dimmed one. The timeline&apos;s bands are every load-shedding period that reached Accra that I could date from Ghanaian news and official sources: solid where the published hours covered the satellite&apos;s pass, outlined where they did not, hatched where they were never published. The coast view uses NASA&apos;s annual composite (VNP46A4), so it changes once a year.
        </p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          The model&apos;s size depends on its choices. Across every version I tried (other comparison cities, other &ldquo;normal&rdquo; years, other coverage rules, listed in the appendix), July 2015 comes out between {pct(v.lo)}{" "}and {pct(v.hi)}{" "}below expected, and 2015 as a whole between {pct(v.meanLo)}{" "}and {pct(v.meanHi)}. July 2015 is the deepest month in all but one. Keeping Freetown and Monrovia, which I left out for their Ebola epidemic, gives {pct(v.withFM)}.
        </li>
        <li>
          Run on twelve-month stretches since 2016 with no reported cuts, the same test finds nothing close: the nearest of {v.windows} is {pct(v.closest)}{" "}short. Run on each comparison city instead of Accra, two show bigger 2015 gaps, Bamako and Douala, so Accra ranks third of ten. Bamako carries most of the expected line&apos;s weight and stalled in 2014 and 2015 too, which makes Accra&apos;s gap look smaller: without it, July 2015 is {pct(v.noBamako)}{" "}below expected.
        </li>
        <li>
          NASA builds each month by averaging the clear nights after throwing out unusually bright or dark ones, so cuts that darken a place on only a few nights can vanish from the monthly picture. So the satellite is more likely to miss power cuts than to invent them, though cloud and noise can also darken a month. Cuts in the evening, like many in 2023 and 2024, happen before it passes.
        </li>
        <li>
          This part of the world is cloudy: only {pct(v.good)}{" "}of Accra&apos;s pixel-months are rated good quality; the rest are usable but noisier, and too few good ones are left in 2014 and 2015 to test them alone.
        </li>
        <li>
          A second satellite, NOAA-20, sees the same growth over Accra since 2018 ({v.noaa.toFixed(2)} times, against {v.snpp.toFixed(2)} from Suomi NPP), but the two often disagree about single months, so no one month is proof on its own.
        </li>
        <li>Night light counts streetlights, homes and generators together. A neighbourhood running on generators can stay lit through a grid cut.</li>
      </ul>
    ),
  }
}
