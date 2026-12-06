import { noWidow } from "@/kit/share/no-widow"

/*
 * The social card's colours, faces and fitting, shared by the PNG drawings
 * (kit/share/og.tsx, next/og) and the HTML card (kit/components/social-card.tsx).
 * Pure: no fs, no next/og, so a component can import it.
 */

export const MONO_FACE = "Geist Mono"

/** kit/kit.css's tokens as sRGB hex (Satori reads no CSS variables). Keep in step. */
export const ink = {
  paper: "#ffffff",
  /** --k-panel, oklch(98.5% 0 0) */
  panel: "#fafafa",
  ink: "#1f2328",
  ink2: "#4b5563",
  muted: "#6b7280",
  rule: "#e5e7eb",
  grey: "#d1d5db",
  accent: "#4f8df5",
  accentInk: "#1c5cab",
} as const

export type OgAccent = {
  accent: string
  accentInk: string
  /**
   * A patterned card bar: one repeat of horizontal
   * stripes, top to bottom ([colour, px]). Satori can't draw
   * repeating-linear-gradient, so the bar is stacked divs. Omit for a plain
   * accent bar.
   */
  bar?: readonly (readonly [string, number])[]
  /** Faces for the sentence lines and the big number; default Geist 700 / 800. */
  type?: {
    line: string
    lineWeight: 600 | 700
    /** Line size relative to the default (mono runs wide, condensed narrow). */
    lineScale: number
    big: string
    bigWeight: 600 | 700 | 800
    bigScale: number
    bigTrack: string
    /** Room above the number, in em of its size (faces whose figures rise above a 0.82 line box). */
    bigRoom?: number
    /** Face for a symbol suffix ("×") when the display face's is too light; never for letters (suffixFace). */
    suffix?: { family: string; weight: 600 | 700 | 800 }
  }
  /** A dark band across the top holding the series mark and wordmark. */
  band?: { bg: string; ink: string; on: string; off: string }
  /** The number hangs on a price tag. */
  tag?: { bg: string; edge: string; hole: string }
}

/**
 * The card's accent: the site's data blue (kit/kit.css --k-accent and
 * --k-accent-ink). One look for every trend (skins were removed 2026-12-05);
 * the optional OgAccent slots (bar, type, band, tag) are unused until the
 * cards are redesigned.
 */
export const ogAccent: OgAccent = { accent: ink.accent, accentInk: ink.accentInk }

/*
 * Advance widths (em) of the big number's glyphs in each card face, read from
 * the hmtx tables of the TTFs in kit/fonts/og (the weight the number uses).
 * `digit` is the widest figure, so a fit is never short. Used to size the
 * number from the width actually free beside the bars.
 */
type Advances = { digit: number; narrow: number; currency: number; percent: number; times: number }
const advances: Record<string, Advances> = {
  // Geist ExtraBold (800); Geist Bold is a hair narrower
  Geist: { digit: 0.703, narrow: 0.248, currency: 0.683, percent: 0.833, times: 0.553 },
  // Geist Mono: every glyph in a 0.6em cell
  [MONO_FACE]: { digit: 0.6, narrow: 0.6, currency: 0.6, percent: 0.6, times: 0.6 },
}

const advance = (face: string, ch: string) => {
  const a = advances[face] ?? advances.Geist
  if (/[.,]/.test(ch)) return a.narrow
  if (/[£$€]/.test(ch)) return a.currency
  if (ch === "%") return a.percent
  if (ch === "×") return a.times
  return a.digit
}

/**
 * The face a card suffix sets in. A symbol ("×") may take the accent's
 * suffix face when the display face's is a hairline; letters (the "nd" of
 * "2nd") always keep the number's face, or the ordinal reads as two fonts
 * (tether's judge: "2" in the serif, "nd" in Geist).
 */
export const suffixFace = (suffix: string, accent: OgAccent) =>
  /\p{L}/u.test(suffix) ? undefined : accent.type?.suffix

/** Letter-spacing for the number: a point or comma needs air, or "2.1" closes up to "21". */
export const bigTrack = (big: string, track: string) => {
  if (!/[.,]/.test(big)) return track
  const em = parseFloat(track)
  return em < -0.01 ? "-0.01em" : track
}

/**
 * The big number's size: its design size, or smaller if that would not fit
 * the width free for it. Width = Σ advances + tracking, plus the suffix at
 * 0.6× in its own face; a 4% margin covers side bearings and rounding.
 */
function fitBig(big: string, suffix: string | undefined, design: number, avail: number, accent: OgAccent) {
  const t = accent.type
  const face = t?.big ?? "Geist"
  const track = parseFloat(bigTrack(big, t?.bigTrack ?? "-0.03em"))
  const chars = [...big]
  let em = chars.reduce((n, c) => n + advance(face, c), 0) + track * chars.length
  if (suffix) em += 0.6 * [...suffix].reduce((n, c) => n + advance(suffixFace(suffix, accent)?.family ?? face, c), 0) + 0.02
  return Math.min(design, (avail * 0.96) / em)
}

/** Average advance (em) of sentence text in each line face, spaces included (measured as above). */
const lineEm: Record<string, number> = { Geist: 0.53, [MONO_FACE]: 0.58 }

/** Lines a sentence wraps to at `size` in `width`: greedy word wrap on average advances, 4% wide to be safe. */
function lineCount(text: string, size: number, width: number, face: string) {
  const em = (lineEm[face] ?? lineEm.Geist) * 1.04 * size
  let lines = 1
  let cur = 0
  for (const w of noWidow(text).split(" ")) {
    const ww = w.length * em
    if (cur && cur + em + ww > width) {
      lines++
      cur = ww
    } else cur += (cur ? em : 0) + ww
  }
  return lines
}

/**
 * Size the sentence and the number so the text column fits its height as
 * well as its width: the number shrinks first; if it would fall under 1.8×
 * the sentence size, the sentence steps down (to 0.88 at most) to keep the
 * number the loudest thing on the card.
 */
export function fitColumn(o: {
  before: string
  after: string
  big: string
  suffix?: string
  line: number
  design: number
  width: number
  /** Width free for the number (the column, less a price tag's frame). */
  bigWidth: number
  height: number
  /** Gaps between the three parts, plus a price tag's vertical frame. */
  extra: number
  accent: OgAccent
}) {
  const t = o.accent.type
  const face = t?.line ?? "Geist"
  const room = t?.bigRoom ?? 0
  const wide = fitBig(o.big, o.suffix, o.design, o.bigWidth, o.accent)
  let fit = { lineSize: o.line, bigSize: wide }
  for (const k of [1, 0.94, 0.88]) {
    const lineSize = Math.round(o.line * k)
    const lines = lineCount(o.before, lineSize, o.width, face) + lineCount(o.after, lineSize, o.width, face)
    const tall = (o.height - lines * lineSize * 1.08 - o.extra) / (0.82 + room)
    fit = { lineSize, bigSize: Math.min(wide, tall) }
    if (fit.bigSize >= 1.8 * lineSize) break
  }
  return fit
}

/**
 * A bar column's width: its min width, its value, or its label (mono, 0.6em
 * a character). A label over 12 characters is sized by its longest word and
 * wraps at spaces, so a long name ("Cayman Islands") takes two lines instead
 * of widening the bar block and squeezing the sentence and the number beside
 * it; shorter labels ("3 cheapest") stay on one line.
 */
export const barColWidth = (b: { label: string; display: string }, minWidth: number, font: number) =>
  Math.max(
    minWidth,
    b.display.length * 0.6 * font,
    ...(b.label.length > 12 ? b.label.split(" ") : [b.label]).map((w) => w.length * 0.6 * font)
  )

/** Lines a bar label wraps to in its column (greedy, at spaces). */
export function barLabelLines(label: string, width: number, font: number) {
  const ch = 0.6 * font
  let lines = 1
  let cur = 0
  for (const w of label.split(" ")) {
    const ww = w.length * ch
    if (cur && cur + ch + ww > width) {
      lines++
      cur = ww
    } else cur += (cur ? ch : 0) + ww
  }
  return lines
}

/** Natural width of the bar block: the columns (barColWidth) and the gaps between them. */
export const barsWidth = (bars: { label: string; display: string }[], minWidth: number, font: number, colGap: number) =>
  bars.length
    ? bars.reduce((n, b) => n + barColWidth(b, minWidth, font), 0) + colGap * (bars.length - 1)
    : 0

/**
 * The landscape card's text sizes for one CardSpec, in px: the
 * og card (1200x630, s = 1) and the hero (1600x900, s = 4/3) as the PNGs draw
 * them (og.tsx SocialCardImage), and the HTML card (social-card.tsx), which
 * divides the og sizes by 12 for cqw so it wraps and fits like the PNG.
 * A sentence that wraps to three lines (long borough names) gets a slightly
 * smaller numeral and less padding, so the card keeps its margins. A money
 * figure ("£1,250") is wider than a ratio ("2.1×"). The number never runs
 * into the bars: it is sized from the width free beside them (content width
 * − bar block − gap), less a price tag's frame, and from the height the
 * sentence leaves it.
 */
export function ogCardFit(
  card: { before: string; after: string; big: string; suffix?: string; bars?: { label: string; value: number; display: string }[] },
  accent: OgAccent,
  { s = 1, width = 1200, height = 630 }: { s?: number; width?: number; height?: number } = {}
) {
  const { before, after, big, suffix, bars = [] } = card
  const r = (n: number) => Math.round(n * s)
  const t = accent.type
  const band = accent.band
  const tag = accent.tag
  const long = before.length > 38
  const design = (big.length > 4 ? 168 : 228) * (long ? 0.82 : 1) * (t?.bigScale ?? 1) * (tag ? 0.8 : 1) * s
  const bar = { minWidth: r(138), font: r(36), colGap: r(29) }
  const textWidth = width - r(84) - r(54) - (bars.length ? barsWidth(bars, bar.minWidth, bar.font, bar.colGap) + r(48) : 0)
  const gap = r(long ? 8 : 14)
  const { lineSize, bigSize } = fitColumn({
    before,
    after,
    big,
    suffix,
    line: Math.round((long ? 52 : 56) * (t?.lineScale ?? 1) * s), // card minimum for sentence lines
    design,
    width: textWidth,
    bigWidth: textWidth - (tag ? r(124) : 0),
    // card height less padding, head (or band), credit line and body padding
    height: height - (band ? 0 : r(44)) - r(34) - (band ? r(128) : r(50)) - r(53) - (long || band ? r(32) : r(48)),
    extra: 2 * gap + (tag ? r(42) : 0),
    accent,
  })
  const barMax = r((long ? 200 : 228) - (band ? 40 : 0))
  return { long, lineSize, bigSize, gap, barMax }
}
