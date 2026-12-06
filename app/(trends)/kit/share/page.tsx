import type { Metadata } from "next"

import { frameSizes as cardFormats, type FrameFormat as CardFormat } from "@/kit/share/card-frame"
import { getProjects, projectHref } from "@/kit/project/load"

import "./share-docs.css"

export const metadata: Metadata = {
  title: "Share cards · Kit · 0xTrends",
  description: "The hub's card and each project's social card at three sizes: 1200×630, 1600×900 and 1080×1350.",
  robots: { index: false },
}

const sizes: { format: CardFormat; path: string; use: string }[] = [
  { format: "og", path: "", use: "og:image and twitter:image" },
  { format: "hero", path: "/hero", use: "X large image, attached to the hook tweet" },
  { format: "portrait", path: "/portrait", use: "4:5, takes more of a phone feed" },
]

/**
 * /kit/share: the hub's card (/trends/card) and every visible project's share
 * card at all three sizes, from the PNG routes /trends/<slug>/card[/hero|/portrait]
 * (saved by pnpm assets). One frame for every card (kit/share/card-frame.tsx):
 * the short title, "0xTrends" and the date, and keymetrics.world around the project's own
 * visual (its card.tsx; kit/project/story.ts CardModule).
 */
export default function SharePage() {
  const cards = [
    { key: "hub", title: "The hub (/trends)", href: "/trends" },
    ...getProjects().map((p) => ({ key: p.slug, title: p.title, href: projectHref(p) })),
  ]
  return (
    <main className="k-sharedocs">
      <h1>Share cards</h1>
      <p className="k-sharedocs-lede">
        One frame for every card: the trend&rsquo;s short title, &ldquo;0xTrends&rdquo; and its date, and keymetrics.world
        around a visual the project draws from its own data (<code>card.tsx</code>; without one, the
        kit&rsquo;s default from <code>card.bars</code>). Projects serve them at{" "}
        <code>/trends/&lt;slug&gt;/card</code>, <code>/card/hero</code> and <code>/card/portrait</code>;{" "}
        <code>pnpm assets</code> saves them to <code>assets/</code>. The hub&rsquo;s card puts the newest
        trends&rsquo; visuals in tiles.
      </p>
      {cards.map((p) => (
        <section key={p.key} className="k-sharedocs-card">
          <h2>{p.title}</h2>
          <div className="k-sharedocs-row">
            {sizes.map(({ format, path, use }) => {
              const { width, height } = cardFormats[format]
              return (
                <figure key={format} className={`k-sharedocs-fig k-sharedocs-${format}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- prerendered PNG routes, shown at their own size */}
                  <img
                    src={`${p.href}/card${path}`}
                    width={width}
                    height={height}
                    loading="lazy"
                    alt={`${p.title}: share card, ${width}×${height}`}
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
