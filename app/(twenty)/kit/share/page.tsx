import type { Metadata } from "next"

import { cardFormats, type CardFormat } from "@/kit/share/og"
import { skins, type SkinId } from "@/kit/skins"

import "./share-docs.css"

export const metadata: Metadata = {
  title: "Share cards · Kit · 20 Days, 20 Data Stories",
  description: "The social card in every skin at its three sizes: 1200×630, 1600×900 and 1080×1350.",
  robots: { index: false },
}

const ids = Object.keys(skins) as SkinId[]
const sizes: { format: CardFormat; path: string; use: string }[] = [
  { format: "og", path: "", use: "og:image and twitter:image" },
  { format: "hero", path: "/hero", use: "X large image, attached to the hook tweet" },
  { format: "portrait", path: "/portrait", use: "4:5, takes more of a phone feed" },
]

/**
 * /kit/share: the share card in all five skins at all three sizes, from the
 * PNG routes /kit/share/skin/<skin>[/hero|/portrait]. Projects get the same
 * three at /20/<slug>/card[/hero|/portrait], saved by pnpm assets.
 */
export default function SharePage() {
  return (
    <main className="k-sharedocs">
      <h1>Share cards</h1>
      <p className="k-sharedocs-lede">
        One CardSpec (project.json <code>card</code>) drawn three ways, each laid out for its aspect, in every skin.
        Projects serve them at <code>/20/&lt;slug&gt;/card</code>, <code>/card/hero</code> and{" "}
        <code>/card/portrait</code>; <code>pnpm assets</code> saves them to <code>assets/</code>.
      </p>
      {ids.map((id) => (
        <section key={id} className="k-sharedocs-skin">
          <h2>{skins[id].name}</h2>
          <div className="k-sharedocs-row">
            {sizes.map(({ format, path, use }) => {
              const { width, height } = cardFormats[format]
              return (
                <figure key={format} className={`k-sharedocs-fig k-sharedocs-${format}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- prerendered PNG routes, shown at their own size */}
                  <img
                    src={`/kit/share/skin/${id}${path}`}
                    width={width}
                    height={height}
                    loading="lazy"
                    alt={`${skins[id].name} share card, ${width}×${height}`}
                  />
                  <figcaption>
                    {width}×{height} · {use}
                  </figcaption>
                </figure>
              )
            })}
          </div>
        </section>
      ))}
    </main>
  )
}
