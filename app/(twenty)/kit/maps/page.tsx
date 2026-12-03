import type { Metadata } from "next"

import { Lookup } from "@/kit/components/lookup"
import { SkinScope } from "@/kit/components/marks"
import { ChartFrame } from "@/kit/components/story"
import { londonBoroughFeatures, londonBoroughs } from "@/kit/demo/london-boroughs"
import { gbp, londonRent } from "@/kit/demo/london-rent"
import { Choropleth, ChoroplethKey } from "@/kit/maps/choropleth"
import type { AreaLabel } from "@/kit/maps/geo"
import { MapStep, MapStory } from "@/kit/maps/map-story"
import { skins, type SkinId } from "@/kit/skins"

import "../kit-docs.css"
import "./maps-docs.css"

export const metadata: Metadata = {
  title: "Maps · Kit · 20 Days, 20 Data Stories",
  description:
    "Living documentation for /20 maps: a static choropleth and the MapStory template.",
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
const skinDay: Record<SkinId, number> = { instrument: 1, terminal: 2 }

const geoCredit = `Boundaries: ${londonBoroughs.source} (${londonBoroughs.licence})`
const alt = `Map of London's 33 boroughs shaded by median one-bed rent. The dearest, Kensington and Chelsea (${gbp(top.value)}), Westminster and the City (£2,500 or more), sit in the centre. The joint cheapest, Bexley, Croydon and Havering (${gbp(low.value)}), are on the outer edge, with most of the outer ring under £1,400.`

const numberFormat = { style: "currency", currency: "GBP", maximumFractionDigits: 0 } as const

export default function MapsKitPage() {
  return (
    <main className="d-page">
      <header className="d-intro">
        <p className="d-eyebrow">keymetrics.world /20 · kit · maps</p>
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
        <div className="m-skins">
          {(Object.keys(skins) as SkinId[]).map((id) => (
            <SkinScope key={id} skin={id} className="m-skin">
              <p className="d-label">Skin: {skins[id].name}</p>
              <ChartFrame
                day={skinDay[id]}
                title="London's dearest one-beds are in the centre; the cheapest sit on the outer edge"
                subtitle="Median monthly rent, one-bedroom homes, by borough, Apr 2025–Mar 2026"
                note={`Outlined: Kensington and Chelsea (highest, ${gbp(top.value)}) and the joint cheapest, Bexley, Croydon and Havering (${gbp(low.value)}).`}
                source={`${londonRent.source}. ${geoCredit}.`}
                alt={alt}
              >
                <Choropleth
                  id={`rent-map-${id}`}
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
            </SkinScope>
          ))}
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
          path="keymetrics.world/20/rent"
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
          {atMedian.join(", ").replace(/, ([^,]*)$/, " and $1")} sit exactly on
          London&apos;s median.
        </MapStep>
        <p className="m-panel-source">
          Source: {londonRent.source}. {geoCredit}.
        </p>
      </MapStory>

      <section className="d-section" aria-labelledby="mapstory-props">
        <h2 id="mapstory-props" className="d-h2">
          MapStory props
        </h2>
        <pre className="m-code">{`<MapStory
  id="rent-story"            // = fallback Choropleth id = Lookup chartId
  label="Map: …"             // accessible name of the map region
  fallback={<Choropleth plateOnly id="rent-story" … />}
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
            <code>{`{ type: "vector", url: "pmtiles://https://<r2-host>/20/<file>.pmtiles" }`}</code>{" "}
            plus a layer with its <code>source-layer</code>.
          </li>
          <li>
            If WebGL is missing or the data fails to load, the static map stays.
          </li>
        </ul>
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
npx wrangler r2 object put <bucket>/20/lsoa-rent.pmtiles \\
  --file lsoa-rent.pmtiles --content-type application/vnd.pmtiles --remote`}</pre>
        <p className="d-note">
          Serve the bucket from a custom domain (for example{" "}
          <code>maps.keymetrics.world</code>) so Cloudflare caches the ranges,
          then point the MapLibre source at{" "}
          <code>pmtiles://https://maps.keymetrics.world/20/lsoa-rent.pmtiles</code>.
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
        </ul>
      </section>
    </main>
  )
}
