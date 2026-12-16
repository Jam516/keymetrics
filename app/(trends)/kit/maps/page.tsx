import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { ChartFrame } from "@/kit/components/story"
import { londonBoroughFeatures, londonBoroughs } from "@/kit/demo/london-boroughs"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { Choropleth, ChoroplethKey } from "@/kit/maps/choropleth"
import type { AreaLabel } from "@/kit/maps/geo"
import { MapStep, MapStory } from "@/kit/maps/map-story"
import { NightLights, nightRamp } from "@/kit/maps/night-lights/night-lights"
import type { NightManifest, NightOutage, NightPlace } from "@/kit/maps/night-lights/types"

import "../kit-docs.css"
import "./maps-docs.css"

export const metadata: Metadata = {
  title: "Maps · Kit · Trends",
  description:
    "Living documentation for /trends maps: a static choropleth and the MapStory template.",
  robots: { index: false },
}

const rent = londonRent.rows
const thresholds = [1400, 1600, 1800, 2000, 2500]
const top = rent.find((r) => r.name === "Kensington and Chelsea")!
const cheapest = ["Bexley", "Croydon", "Havering"]
const low = rent.find((r) => r.name === "Bexley")!
const highlight = [top.name, ...cheapest]
const labels: AreaLabel[] = [
  { name: top.name, dx: -40, dy: -110, align: "middle" },
  { name: "Croydon" },
  { name: "Havering" },
  { name: "Bexley" },
]
const atMedian = rent.filter((r) => r.value === londonRent.londonMedian).map((r) => r.name)
const priciest = rent.filter((r) => r.value >= 2500)
const short = (v: number) => `£${(v / 1000).toFixed(1)}k`

const geoCredit = `Boundaries: ${londonBoroughs.source} (${londonBoroughs.licence})`
const alt = `Map of London's 33 boroughs shaded by median one-bed rent. The dearest, Kensington and Chelsea (${gbp(top.value)}), Westminster and the City (£2,500 or more), sit in the centre. The joint cheapest, Bexley, Croydon and Havering (${gbp(low.value)}), are on the outer edge, with most of the outer ring under £1,400.`

const numberFormat = { style: "currency", currency: "GBP", maximumFractionDigits: 0 } as const

// Night lights: the real frames of accra-after-dark (NASA Black Marble VNP46A3)
// as its build.py writes them, and Ghana's dated outage periods from that
// project's sourced table. The places are whatever views frames.json holds.
const NL_BASE = "/trends-data/accra-after-dark/v1/"
const NL_DIR = join(process.cwd(), "projects", "accra-after-dark")
function nightDemo() {
  const file = join(process.cwd(), "public", NL_BASE, "frames.json")
  if (!existsSync(file)) return null
  const m = JSON.parse(readFileSync(file, "utf8")) as NightManifest
  const area = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1])
  const views = [...m.views].sort((a, b) => area(b.bbox) - area(a.bbox))
  if (!views.length) return null
  const places: NightPlace[] = views.map((v) => {
    const wide = v.bbox[2] - v.bbox[0] > 5
    return { id: v.id, label: wide ? "Coast" : v.label, mapLabel: !wide }
  })
  const start = views.find((v) => v.id === "accra") ?? views[views.length - 1]
  // open on the latest month with most of the view's land observed
  const ok = start.periods.filter((_, i) => (start.valid?.[i] ?? 1) >= 0.5)
  const latest = ok[ok.length - 1] ?? m.months[m.months.length - 1]
  const month = start.cadence === "annual" ? `${latest}-01` : latest
  return { m, places, start: { view: start.id, month } }
}
/** analysis/outages.csv: one band per Ghana row (start, end, overnight yes/no/unknown, title). */
function ghanaOutages(): NightOutage[] {
  const file = join(NL_DIR, "analysis", "outages.csv")
  if (!existsSync(file)) return []
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const text = readFileSync(file, "utf8").replace(/\r/g, "")
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ",") {
      row.push(cell)
      cell = ""
    } else if (c === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  if (cell || row.length) rows.push([...row, cell])
  const [head, ...body] = rows
  const col = (k: string) => head.indexOf(k)
  return body
    .filter((r) => r[col("country")] === "Ghana" && r[col("start")])
    .map((r) => ({
      start: r[col("start")].slice(0, 7),
      end: (r[col("end")] || r[col("start")]).slice(0, 7),
      kind: r[col("overnight")] === "yes" ? "overnight" : r[col("overnight")] === "no" ? "evening" : "unknown",
      label: r[col("title")],
    }))
}
const night = nightDemo()
const outages = ghanaOutages()

export default function MapsKitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /trends · kit · maps</p>
        <h1 className="d-title">Maps</h1>
        <p className="d-lede">
          Two pieces: a static <b>Choropleth</b> (server SVG, zero JS) for
          stories where a map is one chart among many, and the{" "}
          <b>MapStory</b> template, a full-bleed MapLibre map with the story
          beside it. No tile servers, no paid APIs and no third-party basemap:
          geometry is a static file we host.
        </p>
      </header>

      <section className="d-section" aria-labelledby="choropleth">
        <h2 id="choropleth" className="d-h2">
          Choropleth
        </h2>
        <p className="d-note">
          A fitted Mercator projection, six sequential classes from{" "}
          <code>--k-seq-1..6</code>, a compact binned key (the one place the kit
          allows a key), accent outlines on the areas that matter and 2–4
          direct labels as HTML overlays, so text stays at least 12px on a
          phone. The data table under the map is the text alternative.
        </p>
        <div className="m-demos">
            <div className="m-demo">
              <ChartFrame
                title="London's dearest one-beds are in the centre; the cheapest sit on the outer edge"
                subtitle="Median monthly rent, one-bedroom homes, by borough, Apr 2025–Mar 2026"
                note={`Outlined: Kensington and Chelsea (highest, ${gbp(top.value)}) and the joint cheapest, Bexley, Croydon and Havering (${gbp(low.value)}).`}
                source={`${londonRent.source}. ${geoCredit}.`}
                alt={alt}
              >
                <Choropleth
                  id="rent-map"
                  features={londonBoroughFeatures}
                  data={rent}
                  thresholds={thresholds}
                  format={gbp}
                  keyFormat={short}
                  keyTitle="Rent a month"
                  highlight={highlight}
                  labels={labels}
                  tableCaption="All 33 boroughs, ranked"
                />
              </ChartFrame>
            </div>
        </div>
        <h3 className="d-h3">Props</h3>
        <pre className="m-code">{`<Choropleth
  id="rent-map"              // ties it to <Lookup chartId>; unique per page
  features={AreaFeature[]}   // from a kit-data TopoJSON (code, name, lp)
  data={{ name, label, value }[]}
  thresholds={[1400, 1600, 1800, 2000, 2500]}  // n breaks → n+1 classes, max 6
  format={gbp}  keyFormat={short}  keyTitle="Rent a month"
  highlight={["Kensington and Chelsea", …]}   // accent outline
  labels={[{ name, dx?, dy?, align? }]}        // 2–4; dx/dy draw a leader
  tableCaption="All 33 boroughs, ranked"
  plateOnly                  // map only: the MapStory fallback
/>`}</pre>
      </section>

      <section className="d-section" aria-labelledby="mapstory">
        <h2 id="mapstory" className="d-h2">
          MapStory
        </h2>
        <p className="d-note">
          The server sends the Choropleth in the map&apos;s place, so the page
          works with JS off and before the map loads. When the map nears the
          viewport, a small island loads MapLibre (a separate chunk) and swaps
          it in. Desktop: the panel floats on the left. Phone: the panel is a
          bottom sheet that snaps open and shut with CSS scroll-snap. Hover or
          tap a borough for its rent and rank; a tap puts it in the URL as{" "}
          <code>?b=</code>, the same parameter the Lookup uses, so the two stay
          in step.
        </p>
      </section>
      <MapStory
        id="rent-story"
        label="Map: median one-bed rent by London borough"
        source={`${londonRent.source}. ${geoCredit}.`}
        fallback={
          <Choropleth
            id="rent-story"
            plateOnly
            features={londonBoroughFeatures}
            data={rent}
            thresholds={thresholds}
            format={gbp}
            keyTitle="Rent a month"
            highlight={highlight}
            labels={labels}
          />
        }
        map={{
          dataUrl: londonBoroughs.url,
          object: londonBoroughs.object,
          data: rent,
          thresholds,
          labels: labels.map((l) => l.name),
          highlight,
          param: "b",
          numberFormat,
          unit: "/month",
          attribution: "Boundaries: ONS (OGL v3). Contains OS data © Crown copyright 2026",
        }}
      >
        <p className="m-panel-kicker">London one-bed rents · Apr 2025–Mar 2026</p>
        <p className="m-panel-title">
          The dearest borough costs about twice the cheapest
        </p>
        <ChoroplethKey thresholds={thresholds} format={short} title="Rent a month" />
        <Lookup
          chartId="rent-story"
          items={rent}
          param="b"
          label="Find your borough"
          placeholder="Your borough"
          hint="Type a name, or tap the map."
          unit="/month"
          median={{ value: londonRent.londonMedian, label: "London's median" }}
          numberFormat={numberFormat}
          path="keymetrics.world/trends/rent"
        />
        <MapStep title="Three boroughs charge £2,500 or more" focus={priciest.map((r) => r.name)}>
          {priciest
            .sort((a, b) => b.value - a.value)
            .map((r) => `${r.name} (${gbp(r.value)})`)
            .join(", ")}
          . All three are in the centre.
        </MapStep>
        <MapStep title="The cheapest sit on the outer edge" focus={cheapest}>
          Bexley, Croydon and Havering are joint cheapest at {gbp(low.value)},
          less than half of Kensington and Chelsea&apos;s {gbp(top.value)}.
        </MapStep>
        <MapStep title={`The middle borough pays ${gbp(londonRent.londonMedian)}`} focus={atMedian}>
          {`${atMedian.join(", ").replace(/, ([^,]*)$/, " and $1")} sit exactly on London’s median.`}
        </MapStep>
      </MapStory>

      <section className="d-section" aria-labelledby="mapstory-props">
        <h2 id="mapstory-props" className="d-h2">
          MapStory props
        </h2>
        <pre className="m-code">{`<MapStory
  id="rent-story"            // = fallback Choropleth id = Lookup chartId
  label="Map: …"             // accessible name of the map region
  fallback={<Choropleth plateOnly id="rent-story" … />}
  source="ONS, … Boundaries: …"  // pinned to the panel foot with the credit
  map={{                     // serialisable: crosses into the client island
    dataUrl, object,         // TopoJSON in public/ (R2 later)
    data, thresholds, labels, highlight,
    param: "b",              // URL parameter, shared with the Lookup
    numberFormat, unit, attribution,
  }}
>
  …panel: title, <Lookup chartId="rent-story" param="b" />,
  <MapStep title focus={["Bexley", …]}>…</MapStep>
</MapStory>`}</pre>
        <ul className="m-list">
          <li>
            Labels on the live map are HTML markers fed from a GeoJSON point
            source (each area&apos;s <code>lp</code>), so no glyph server is
            needed.
          </li>
          <li>
            Colours come from the same tokens: the island reads{" "}
            <code>--k-seq-*</code>, <code>--k-accent</code> and{" "}
            <code>--k-ink</code> at runtime and passes them to MapLibre.
          </li>
          <li>
            Gestures are cooperative (Ctrl + scroll or two fingers to zoom), so
            the map never traps page scroll.
          </li>
          <li>
            The <code>pmtiles://</code> protocol is registered when the island
            loads. A big layer is one source away:{" "}
            <code>{`{ type: "vector", url: "pmtiles://https://<r2-host>/trends/<file>.pmtiles" }`}</code>{" "}
            plus a layer with its <code>source-layer</code>.
          </li>
          <li>
            If WebGL is missing or the data fails to load, the static map stays.
          </li>
        </ul>
      </section>

      <section className="d-section" aria-labelledby="night-lights">
        <h2 id="night-lights" className="d-h2">
          Night lights
        </h2>
        <p className="d-note">
          A GPU time-series map of light at night, as MapStory&apos;s{" "}
          <code>stage</code>. It reads the frame files a project&apos;s{" "}
          <code>build.py</code> writes (monthly radiance as 8-bit, log-encoded
          PNG atlases; the contract is{" "}
          <code>projects/accra-after-dark/analysis/FRAMES.md</code>). The server
          sends a static frame (cut from its atlas and coloured through an SVG{" "}
          <code>feComponentTransfer</code> table of the ramp below, with an SVG
          glow), the timeline and the buttons, so it works with JS off. Near the
          viewport a small island loads the WebGL renderer as its own chunk:
          cross-fades between months, a bloom pass, no-data as a faint hatch
          (never filled), a coastline from the land mask, camera flights
          (van Wijk–Nuij zoom-and-pan) between places, and an opening that
          blooms the lights in, flies to the start place and plays the
          timelapse once. Under reduced motion there is no opening, no flight
          and no fade, and the scrubber steps. Keyboard: arrows move a month,
          Page Up/Down a year, Home/End to the ends.
        </p>
        <div className="m-ramp" role="img" aria-label="The night ramp: black, dim amber, sodium orange, cream, white">
          {nightRamp.map((s) => (
            <span key={s.at} style={{ background: s.color }} />
          ))}
        </div>
        <p className="d-note">
          The <code>night</code> ramp in <code>kit/palettes.ts</code>, defined
          once for the shader&apos;s colour table and the static frame: black,
          dim amber, sodium orange, white-hot, with lightness rising at every
          stop.
        </p>
      </section>
      {night ? (
        <div data-k-theme="dark" className="m-dark">
          <MapStory
            id="nl-docs"
            label="Map: the West African coast at night, January 2012 to the latest month"
            source="NASA Black Marble VNP46A3 (public domain). Outages: accra-after-dark's analysis/outages.csv"
            stage={
              <NightLights
                id="nl-docs"
                base={NL_BASE}
                places={night.places}
                start={night.start}
                alt="Night lights along the West African coast from NASA's Black Marble, one frame a month."
                intro={false}
                outages={outages}
                outagesLabel="Ghana's outages"
              />
            }
          >
            <p className="m-panel-kicker">accra-after-dark · frames v1</p>
            <p className="m-panel-title">The coast at night, every month</p>
            <MapStep title={`${night.places[night.places.length - 1].label}, the first month`} view={night.places[night.places.length - 1].id} month={night.m.months[0]}>
              A step&apos;s button flies the camera and sets the month.
            </MapStep>
            <MapStep title={`${night.places[0].label}, the latest month`} view={night.places[0].id} month={night.start.month}>
              The camera and the timeline follow.
            </MapStep>
          </MapStory>
        </div>
      ) : (
        <p className="d-note">The frames are not built yet ({NL_BASE}frames.json).</p>
      )}
      <section className="d-section" aria-labelledby="night-lights-props">
        <h2 id="night-lights-props" className="d-h2">
          NightLights props
        </h2>
        <pre className="m-code">{`<MapStory id="accra" label="Map: …" source="…" stage={
  <NightLights
    id="accra"
    base="/trends-data/accra-after-dark/v1/"   // frames.json + PNGs, under public/
    places={[{ id: "coast", label: "Coast", mapLabel: false },
             { id: "accra", label: "Accra", lon: -0.2, lat: 5.6 }, …]}  // view ids
    start={{ view: "accra", month: "2015-03" }}  // where it opens
    poster={{ view: "accra", months: ["2014-03", "2015-03"] }}  // static frame(s)
    alt="The finding, in words"                // the canvas is aria-hidden
    series={[{ view: "accra", label: "Accra's light", values,      // per month, from data/public; log scale
               expected, expectedLabel: "expected from its growth and seasons",  // dashed; shortfall shaded
               note: { month: "2015-07", text: "July 2015: …" } }]}  // one annotation (a claim)
    outages={[{ start, end, kind: "overnight" | "evening" | "unknown", label }]}
    outagesLabel="Ghana's outages"
    regions={{ url: "/trends-data/…/districts.geojson",  // lon/lat; properties { name, dim, urban }, labelFeature
               view: "accra", format: "pct",
               label: "Change in light by district, …",       // screen readers
               caption: "2015 vs the average of 2014 and 2016" }}  // printed under the callout: the fill's key
    intro                                      // default true; starts when the timeline is in view
  />}>
  <MapStep title="…" view="accra" month="2015-03">One sentence.</MapStep>
  <MapStep title="…" view="accra" month="2015-07" regions showLabel="Show 2015">The overlay shows only while this step is current.</MapStep>
  <MapStep title="…" view="coast" play="2012-01:2025-12">Plays the stretch.</MapStep>
</MapStory>`}</pre>
      </section>

      <section className="d-section" aria-labelledby="dark-theme">
        <h2 id="dark-theme" className="d-h2">
          The dark theme
        </h2>
        <p className="d-note">
          The one exception to light-only (Kofi, 2026-12-13) is a project with{" "}
          <code>&quot;theme&quot;: &quot;dark&quot;</code> in project.json.
          ShellBackRow renders a <code>[data-k-theme-page=&quot;dark&quot;]</code>{" "}
          marker, and <code>kit/kit.css</code> uses <code>:has()</code> to give
          the whole page (site header and footer, shell, Methodology dialog) the
          dark token values. It is fixed, never <code>prefers-color-scheme</code>.
          A docs specimen scopes it with{" "}
          <code>data-k-theme=&quot;dark&quot;</code>, as above. Contrast on the
          paper #050608: ink 18.1:1, ink-2 11.9:1, muted 7.8:1, accent #5b9aff
          7.3:1 (marks), accent-ink #8ab6ff 9.9:1 (text), site links 8.0:1.
        </p>
      </section>

      <section className="d-section" aria-labelledby="pmtiles">
        <h2 id="pmtiles" className="d-h2">
          Big layers: PMTiles on R2
        </h2>
        <p className="d-note">
          Anything over ~60 KB (LSOAs, output areas, roads, a basemap) ships as
          one PMTiles file on Cloudflare R2, read with HTTP range requests. No
          tile server. Kofi runs these locally (they can&apos;t run in CI or in
          agent sessions):
        </p>
        <h3 className="d-h3">1. Polygons with values (tippecanoe ≥ 2.17)</h3>
        <pre className="m-code">{`# GeoJSON in WGS84 (EPSG:4326), one feature per area, values as properties
tippecanoe -o lsoa-rent.pmtiles -l areas \\
  -zg --minimum-zoom=6 \\
  --detect-shared-borders --coalesce-densest-as-needed \\
  --extend-zooms-if-still-dropping \\
  -y LSOA21CD -y LSOA21NM -y value \\
  --force lsoa-rent.geojson

pmtiles show lsoa-rent.pmtiles      # check zooms, layer name, bounds
pmtiles serve .                      # optional: test locally on :8080`}</pre>
        <h3 className="d-h3">2. A basemap, if a story needs one (planetiler)</h3>
        <pre className="m-code">{`java -Xmx4g -jar planetiler.jar --download \\
  --area=greater-london --output=london-basemap.pmtiles`}</pre>
        <h3 className="d-h3">3. Upload to R2 and allow range requests</h3>
        <pre className="m-code">{`# once: CORS so keymetrics.world can make range requests
cat > cors.json <<'EOF'
{ "rules": [{ "allowed": { "origins": ["https://keymetrics.world", "http://localhost:3000"],
  "methods": ["GET", "HEAD"], "headers": ["range", "if-match"] },
  "exposeHeaders": ["etag", "content-length", "content-range"], "maxAgeSeconds": 86400 }] }
EOF
npx wrangler r2 bucket cors set <bucket> --file cors.json

# each file (wrangler for < 300 MB; rclone or the S3 API above that)
npx wrangler r2 object put <bucket>/trends/lsoa-rent.pmtiles \\
  --file lsoa-rent.pmtiles --content-type application/vnd.pmtiles --remote`}</pre>
        <p className="d-note">
          Serve the bucket from a custom domain (for example{" "}
          <code>maps.keymetrics.world</code>) so Cloudflare caches the ranges,
          then point the MapLibre source at{" "}
          <code>pmtiles://https://maps.keymetrics.world/trends/lsoa-rent.pmtiles</code>.
          Small layers (under ~60 KB as TopoJSON) stay in{" "}
          <code>public/kit-data/maps/</code> and also feed the static SVG.
        </p>
      </section>

      <section className="d-section" aria-labelledby="sources">
        <h2 id="sources" className="d-h2">
          Sources
        </h2>
        <ul className="m-list">
          <li>
            Rents: {londonRent.source} ({londonRent.licence}).
          </li>
          <li>
            Boundaries: {londonBoroughs.source}, codes E09*, retrieved{" "}
            {londonBoroughs.retrieved}. {londonBoroughs.licence}.{" "}
            <a href={londonBoroughs.sourceUrl}>Feature service</a>. Built by{" "}
            <code>kit/demo/scripts/london-boroughs.mjs</code> (shared-border
            topology, Douglas–Peucker, 1e4 quantisation): 31 KB TopoJSON.
          </li>
          <li>
            Night lights: NASA Black Marble VNP46A3 monthly composites (public
            domain), built into frames by{" "}
            <code>projects/accra-after-dark/build.py</code>. Outage periods come
            from that project&apos;s <code>analysis/outages.csv</code>, each row
            with its own source.
          </li>
        </ul>
      </section>
    </main>
  )
}
