/**
 * Skins for "20 Days, 20 Data Stories".
 *
 * The skeleton (grid, type scale, chart grammar, byline, source block, the
 * Day N/20 mark) never changes. A skin is this config object plus a CSS block
 * in kit/kit.css under [data-skin="<id>"] that may set only SKIN tokens:
 * accent, accent-ink, accent-soft, the display face (weight, tracking,
 * scale, kicker case), the hero and motif slots read by <StoryHero>
 * (kit/components/hero.tsx), and the below-the-hero motif slots
 * (--k-frame-rule*, --k-card-bar). Never --k-good / --k-bad: change colour
 * means good or bad and is fixed for the series. Apply one with <SkinScope skin="…">.
 * Light theme only: a skin may darken its hero band on the page and the
 * matching masthead band on its social cards; never the page body, the
 * charts, or the rest of a card.
 *
 * Adding a skin (target: under 30 minutes):
 * 1. Add an entry to `skins` below: name, spirit, display, accent, motif
 *    and hero, and give it a Day in `skinDay`.
 * 2. Copy the closest [data-skin] block in kit/kit.css (SKINS section) and
 *    change it. Pick colours in OKLCH and write the contrast ratio next to
 *    each one: accent ≥ 3:1 and accent-ink ≥ 4.5:1 on --k-paper; the accent
 *    must be clearly distinct from every other skin's, from --k-good and
 *    --k-bad, and from the chart ramps; --k-hero-ink, --k-hero-muted and
 *    --k-hero-accent ≥ 4.5:1 on --k-hero-bg (and on any glow in the motif).
 * 3. Motif: at most ONE, drawn in CSS gradients or a data-URI SVG (never a
 *    raster). Put it in --k-motif and point --k-hero-texture (behind the band)
 *    or --k-hero-rule-image (inside the kicker rule) at it, and optionally
 *    carry it below the hero via --k-frame-rule-image and --k-card-bar. Hero stat:
 *    --k-hero-stat: flex shows <StoryHero stat>, styled by the --k-stat-* slots.
 * 4. New display face: add it to kit/fonts.ts (next/font/google, latin subset,
 *    display: "swap", preload: false, a `variable`), put its `.variable` on
 *    the .kit wrapper in app/(twenty)/layout.tsx, and reference that variable
 *    in the skin's --k-font-display with the text face as fallback. Nothing
 *    is preloaded, so pages that don't use the face pay only its @font-face rule.
 * 5. Check it on /kit/skins at 375 px and 1440 px, including the social
 *    card's big number.
 */

export type Skin = {
  id: string
  name: string
  /** What the skin is for, in one line. */
  spirit: string
  /** Display face, for docs. */
  display: string
  /** Signature colour, for docs. */
  accent: string
  /** The one motif or texture, and where it sits; "None" for a plain skin. */
  motif: string
  /** Hero band treatment: background, inks, and whether it shows the hero stat. */
  hero: string
}

export const skins = {
  instrument: {
    id: "instrument",
    name: "Instrument",
    spirit: "The house default: a precise measuring instrument on a neutral ground.",
    display: "Geist 700",
    accent: "Signal red",
    motif: "None",
    hero: "Plain paper, flush with the page",
  },
  terminal: {
    id: "terminal",
    name: "Terminal",
    spirit: "Street Ticker (Day 2): prices read like a trading terminal.",
    display: "Geist Mono 600",
    accent: "Terminal cyan highlight",
    motif: "None",
    hero: "Plain paper, flush with the page",
  },
  "after-dark": {
    id: "after-dark",
    name: "After Dark",
    spirit: "Accra After Dark: the city at night, lit by sodium streetlamps.",
    display: "Barlow Condensed 600",
    accent: "Sodium orange",
    motif: "A streetlamp glow and a skyline of lit windows, behind the hero band",
    hero: "Near-black band, warm white ink, a big sodium-lit stat",
  },
  storefront: {
    id: "storefront",
    name: "Storefront",
    spirit: "Uncle Sam's Shopping Spree: a deadpan, generic product page.",
    display: "Geist 600, sentence case",
    accent: "Clearance magenta",
    motif: "A tear-off perforation along the band's bottom edge",
    hero: "White shelf with a shelf label: the London median small, the price in a chip, a mark-up sticker",
  },
  textile: {
    id: "textile",
    name: "Textile",
    spirit: "The Remittance Tax: West African textiles, restrained.",
    display: "Newsreader 560",
    accent: "Adire indigo",
    motif: "A woven stripe in the hero rule, the chart frame's top rule and the social card's bar",
    hero: "Undyed-cotton band, editorial serif headline",
  },
  treasury: {
    id: "treasury",
    name: "Treasury Paper",
    spirit: "Tether, Sovereign Nation (Day 5): the paper and engraving of a banknote, restrained.",
    display: "Source Serif 4 600, lining tabular figures",
    accent: "Engraving ink (near-black); banknote green only in the hero band and the motif",
    motif: "A fine-line guilloche strip under the hero band, over the chart frame's top rule, and an engraved hatch in the social card's bar",
    hero: "Currency-paper band, green kicker rule, a serif hero stat on a pale green ground",
  },
} as const satisfies Record<string, Skin>

export type SkinId = keyof typeof skins

/**
 * The house pair shown on /kit and the area docs pages, to keep those pages
 * short; /kit/skins shows them all. (Any page may render any skin: SkinScope
 * brings the display face, unpreloaded.)
 */
export const houseSkinIds = ["instrument", "terminal"] as const satisfies readonly SkinId[]
export type HouseSkinId = (typeof houseSkinIds)[number]

/** Illustrative Day N/20 per skin. Scheduled: Terminal (Street Ticker, Day 2) and Treasury (Tether, Day 5). */
export const skinDay: Record<SkinId, number> = {
  instrument: 1,
  terminal: 2,
  "after-dark": 3,
  storefront: 4,
  textile: 5,
  treasury: 5,
}
