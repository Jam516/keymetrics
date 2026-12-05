import type { Metadata } from "next"

import { cardFormats, type CardFormat } from "@/kit/share/og"
import { getProjects, projectHref } from "@/kit/project/load"

import "./share-docs.css"

export const metadata: Metadata = {
  title: "Share cards · Kit · 20 Days, 20 Data Stories",
  description: "Each project's social card at its three sizes: 1200×630, 1600×900 and 1080×1350.",
  robots: { index: false },
}

const sizes: { format: CardFormat; path: string; use: string }[] = [
  { format: "og", path: "", use: "og:image and twitter:image" },
  { format: "hero", path: "/hero", use: "X large image, attached to the hook tweet" },
  { format: "portrait", path: "/portrait", use: "4:5, takes more of a phone feed" },
]

/**
 * /kit/share: every visible project's share card at all three sizes, from
 * its PNG routes /20/<slug>/card[/hero|/portrait] (saved by pnpm assets).
 * One look for every day: the cards differ only in their CardSpec.
 */
export default function SharePage() {
  const projects = getProjects()
  return (
    <main className="k-sharedocs">
      <h1>Share cards</h1>
      <p className="k-sharedocs-lede">
        One CardSpec (project.json <code>card</code>) drawn three ways, each laid out for its aspect.
        Projects serve them at <code>/20/&lt;slug&gt;/card</code>, <code>/card/hero</code> and{" "}
        <code>/card/portrait</code>; <code>pnpm assets</code> saves them to <code>assets/</code>.
      </p>
      {projects.map((p) => (
        <section key={p.slug} className="k-sharedocs-day">
          <h2>
            Day {p.day}: {p.title}
          </h2>
          <div className="k-sharedocs-row">
            {sizes.map(({ format, path, use }) => {
              const { width, height } = cardFormats[format]
              return (
                <figure key={format} className={`k-sharedocs-fig k-sharedocs-${format}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- prerendered PNG routes, shown at their own size */}
                  <img
                    src={`${projectHref(p)}/card${path}`}
                    width={width}
                    height={height}
                    loading="lazy"
                    alt={`Day ${p.day} share card, ${width}×${height}`}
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
