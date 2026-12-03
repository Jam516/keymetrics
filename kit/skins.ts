/**
 * Skins for "20 Days, 20 Data Stories".
 *
 * The skeleton (grid, type scale, chart grammar, byline, source block, the
 * Day N/20 mark) never changes. A skin is this config object plus a CSS block
 * in kit/kit.css under [data-skin="<id>"] that may override only the SKIN
 * tokens: accent, accent-ink, accent-soft, up/down, display font, display
 * weight and tracking. Apply one with <SkinScope skin="terminal">.
 *
 * Adding a skin (target: under 30 minutes):
 * 1. Add an entry here.
 * 2. Add its [data-skin] block to kit/kit.css. Pick the accent in OKLCH, with
 *    accent ≥ 3:1 and accent-ink ≥ 4.5:1 against --k-paper.
 * 3. If it needs a new display face, load it with next/font in the project's
 *    page module (not a shared layout) so other pages don't preload it.
 * 4. Check it on /kit at 375 px and 1440 px.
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
}

export const skins = {
  instrument: {
    id: "instrument",
    name: "Instrument",
    spirit: "The house default: a precise measuring instrument on a neutral ground.",
    display: "Geist 700",
    accent: "Signal red",
  },
  terminal: {
    id: "terminal",
    name: "Terminal",
    spirit: "Street Ticker (Day 2): prices read like a trading terminal, green up, red down.",
    display: "Geist Mono 600",
    accent: "Amber highlight; green up, red down",
  },
} as const satisfies Record<string, Skin>

export type SkinId = keyof typeof skins
