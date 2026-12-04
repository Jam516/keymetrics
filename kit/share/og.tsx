import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { ReactNode } from "react"

import type { CardBar } from "@/kit/components/social-card"
import type { CardSpec } from "@/kit/project/types"
import type { SkinId } from "@/kit/skins"

/*
 * Satori drawings for ImageResponse (next/og). Server-only: route handlers
 * import this, components never do.
 *
 * Satori reads neither CSS variables nor OKLCH, so the Instrument skin tokens
 * are repeated here as sRGB hex (converted from kit/kit.css). Keep in step.
 *
 * Fonts: Satori can't read the woff2 files next/font uses, so the kit
 * commits static TTFs of Geist (400, 600, 700, 800) and Geist Mono (400, 600)
 * from the official vercel/geist-font release (v1.9.2, SIL OFL 1.1; licence in
 * kit/fonts/og/OFL.txt). They are read from disk with fs when the PNGs are
 * prerendered at build time, so no network is needed. Text uses real weights;
 * the Day mark, values and labels use Geist Mono, as on the HTML card.
 *
 * Skin faces, from the official google/fonts repository (SIL OFL 1.1;
 * licences beside them in kit/fonts/og/OFL-*.txt):
 *   BarlowCondensed-SemiBold.ttf, -Bold.ttf  (After Dark) static files from
 *     raw.githubusercontent.com/google/fonts/main/ofl/barlowcondensed/
 *   Newsreader-SemiBold.ttf  (Textile) google/fonts ships Newsreader only as
 *     a variable font (ofl/newsreader/Newsreader[opsz,wght].ttf), which
 *     Satori can't vary; this is that file instanced at wght 600, opsz 72
 *     with fontTools' varLib.instancer, unmodified otherwise.
 *
 * A skin is more than its hue on the card (OgSkin below): Terminal sets the
 * lines and the number in Geist Mono; After Dark puts the Day mark and
 * wordmark in a near-black band with sodium-orange text and sets the type
 * in Barlow Condensed; Textile sets it in Newsreader with its woven bar;
 * Storefront hangs the number on a price tag. Instrument is the default.
 */

const MONO_FACE = "Geist Mono"

export const ink = {
  paper: "#f9fafb",
  ink: "#0f1216",
  ink2: "#393d44",
  muted: "#5e646c",
  rule: "#e1e3e6",
  grey: "#c8cbcf",
  accent: "#df2321",
  accentInk: "#bb0a10",
} as const

export type OgAccent = {
  accent: string
  accentInk: string
  /**
   * The skin's --k-card-bar when it is a pattern: one repeat of horizontal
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
  }
  /** A dark band across the top holding the Day mark and wordmark (After Dark). */
  band?: { bg: string; ink: string; on: string; off: string }
  /** The number hangs on a price tag (Storefront). */
  tag?: { bg: string; edge: string; hole: string }
}

/** Textile's woven card bar (kit/kit.css --k-card-bar), as sRGB hex. */
const textileBar = [
  ["#483c95", 10], // adire indigo, oklch(0.42 0.14 285)
  ["#1a1512", 1], // thread, oklch(0.2 0.01 60)
  ["#d09945", 6], // ochre, oklch(0.72 0.12 75)
  ["#1a1512", 1],
  ["#a0a0c9", 5], // pale indigo, oklch(0.72 0.06 285)
  ["#1a1512", 1],
] as const

/**
 * Each skin's --k-accent and --k-accent-ink as sRGB hex (converted from the
 * OKLCH values in kit/kit.css; keep in step). The card body stays on paper in
 * every skin, so only the accent changes.
 */
export const skinOgAccent: Record<SkinId, OgAccent> = {
  instrument: { accent: ink.accent, accentInk: ink.accentInk },
  terminal: {
    accent: "#0096af",
    accentInk: "#046f87",
    // Mono digits sit in equal cells, so "2.1" keeps its point's full cell
    // and never closes up to read "21"; no negative tracking on the number.
    type: { line: MONO_FACE, lineWeight: 600, lineScale: 0.8, big: MONO_FACE, bigWeight: 600, bigScale: 0.92, bigTrack: "0em" },
  },
  "after-dark": {
    accent: "#d76f04",
    accentInk: "#ac5107",
    type: { line: "Barlow Condensed", lineWeight: 600, lineScale: 1.14, big: "Barlow Condensed", bigWeight: 700, bigScale: 1.12, bigTrack: "-0.01em" },
    // --k-hero-bg, --k-hero-accent, --k-hero-rule (kit/kit.css after-dark)
    band: { bg: "#0d0f15", ink: "#ffa746", on: "#f1840b", off: "#3a3d45" },
  },
  storefront: {
    accent: "#c32e85",
    accentInk: "#a82571",
    // --k-stat-bg, --k-stat-edge (kit/kit.css storefront): the shelf label
    tag: { bg: "#f8f5ec", edge: "#c0c4cb", hole: ink.paper },
  },
  textile: {
    accent: "#483c95",
    accentInk: "#3e3383",
    bar: textileBar,
    type: { line: "Newsreader", lineWeight: 600, lineScale: 1.04, big: "Newsreader", bigWeight: 600, bigScale: 0.9, bigTrack: "-0.02em" },
  },
}

/**
 * Glue the last two words with a non-breaking space so a wrapped sentence
 * line never ends on a lone word ("costs" alone on the last line), and an
 * ampersand to the word after it, so no line ends on "&".
 */
export const noWidow = (s: string) => s.replace(/ & /g, " & ").replace(/ (\S+)\s*$/, " $1")

const files = [
  ["Barlow Condensed", 600, "BarlowCondensed-SemiBold.ttf"],
  ["Barlow Condensed", 700, "BarlowCondensed-Bold.ttf"],
  ["Newsreader", 600, "Newsreader-SemiBold.ttf"],
  ["Geist", 400, "Geist-Regular.ttf"],
  ["Geist", 600, "Geist-SemiBold.ttf"],
  ["Geist", 700, "Geist-Bold.ttf"],
  ["Geist", 800, "Geist-ExtraBold.ttf"],
  ["Geist Mono", 400, "GeistMono-Regular.ttf"],
  ["Geist Mono", 600, "GeistMono-SemiBold.ttf"],
] as const

type OgFont = {
  name: string
  data: Buffer
  weight: (typeof files)[number][1]
  style: "normal"
}

let loaded: Promise<OgFont[]> | undefined
export function ogFonts(): Promise<OgFont[]> {
  loaded ??= Promise.all(
    files.map(async ([name, weight, file]) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(process.cwd(), "kit", "fonts", "og", file)),
    }))
  )
  return loaded
}

const MONO = MONO_FACE

function Globe({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth={1.2}>
      <circle cx="8" cy="8" r="6.5" />
      <ellipse cx="8" cy="8" rx="2.8" ry="6.5" />
      <path d="M1.5 8h13M2.6 4.6h10.8M2.6 11.4h10.8" />
    </svg>
  )
}

function DayMark({
  day,
  h,
  seg,
  gap,
  size,
  accent = skinOgAccent.instrument,
  on,
  off = ink.grey,
  text,
}: {
  day: number
  h: number
  seg: number
  gap: number
  size: number
  accent?: OgAccent
  on?: string
  off?: string
  text?: string
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: h * 0.4 }}>
      <div style={{ display: "flex", gap }}>
        {Array.from({ length: 20 }, (_, i) => (
          <div
            key={i}
            style={{ width: seg, height: h, background: i < day ? (on ?? accent.accent) : off }}
          />
        ))}
      </div>
      <div style={{ display: "flex", fontSize: size, fontFamily: MONO, fontWeight: 600, color: text ?? accent.accentInk }}>
        {`Day ${day}/20`}
      </div>
    </div>
  )
}

/** The card's left bar: the accent, or the skin's striped pattern (Textile's weave). */
function CardBar({ accent, width = 24, height = 630 }: { accent: OgAccent; width?: number; height?: number }) {
  const base = { position: "absolute", left: 0, top: 0, bottom: 0, width } as const
  if (!accent.bar) return <div style={{ ...base, background: accent.accent }} />
  const repeat = accent.bar.reduce((n, [, px]) => n + px, 0)
  const stripes = Array.from({ length: Math.ceil(height / repeat) }, () => accent.bar!).flat()
  return (
    <div style={{ ...base, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {stripes.map(([color, px], i) => (
        <div key={i} style={{ width, height: px, flexShrink: 0, background: color }} />
      ))}
    </div>
  )
}

/** The card sizes: og 1200×630, hero 1600×900 (X large image), portrait 1080×1350 (4:5 feed). */
export type CardFormat = "og" | "hero" | "portrait"

export const cardFormats: Record<CardFormat, { width: number; height: number }> = {
  og: { width: 1200, height: 630 },
  hero: { width: 1600, height: 900 },
  portrait: { width: 1080, height: 1350 },
}

type CardProps = Omit<CardSpec, "alt" | "bars"> & {
  day: number
  /** Two (at most three) values the number compares. */
  bars?: CardBar[]
  /** The skin's card treatment, skinOgAccent[skin]; defaults to Instrument. */
  accent?: OgAccent
  /** Which size to draw; each is laid out for its own aspect. Default "og". */
  format?: CardFormat
}

/** The big number in the skin's face, optionally hung on Storefront's price tag. */
function BigNumber({ big, suffix, size, accent, s = 1 }: { big: string; suffix?: string; size: number; accent: OgAccent; s?: number }) {
  const t = accent.type
  const tag = accent.tag
  const number = (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        fontSize: size,
        lineHeight: 0.82,
        letterSpacing: t?.bigTrack ?? "-0.03em",
        fontWeight: t?.bigWeight ?? 800,
        fontFamily: t?.big ?? "Geist",
        color: accent.accent,
      }}
    >
      {big}
      {suffix ? <span style={{ fontSize: size * 0.6, marginLeft: 2 * s }}>{suffix}</span> : null}
    </div>
  )
  if (!tag) return number
  // Storefront: the number on a shelf price tag, hole punched at the left.
  return (
    <div style={{ display: "flex" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 26 * s,
          padding: `${18 * s}px ${34 * s}px ${18 * s}px ${26 * s}px`,
          background: tag.bg,
          border: `${Math.round(3 * s)}px solid ${tag.edge}`,
          borderRadius: 18 * s,
          transform: "rotate(-2deg)",
        }}
      >
        <div style={{ width: 26 * s, height: 26 * s, borderRadius: 13 * s, background: tag.hole, border: `${Math.round(3 * s)}px solid ${tag.edge}` }} />
        {number}
      </div>
    </div>
  )
}

/** Day mark on the left, globe + wordmark on the right, in the band's inks when there is one. */
function CardHead({ day, accent, h, seg, gap, size, globe }: { day: number; accent: OgAccent; h: number; seg: number; gap: number; size: number; globe: number }) {
  const band = accent.band
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <DayMark day={day} h={h} seg={seg} gap={gap} size={size} accent={accent} on={band?.on} off={band?.off} text={band?.ink} />
      <div style={{ display: "flex", alignItems: "center", gap: Math.round(globe / 3), fontSize: size, fontFamily: MONO, fontWeight: 600, color: band?.ink ?? ink.ink }}>
        <Globe size={globe} color={band?.ink ?? ink.ink} />
        keymetrics.world
      </div>
    </div>
  )
}

/** Full-bleed night band holding the head (After Dark), as the After Dark hero. */
function Band({ accent, height, padL, padR, border, children }: { accent: OgAccent; height: number; padL: number; padR: number; border: number; children: ReactNode }) {
  const band = accent.band!
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        margin: `0 -${padR}px 0 -${padL}px`,
        padding: `0 ${padR}px 0 ${padL}px`,
        height,
        background: band.bg,
        borderBottom: `${border}px solid ${band.on}`,
      }}
    >
      {children}
    </div>
  )
}

/** Value over bar over label, the bar's height relative to the largest value. */
function BarColumns({ bars, accent, max, minWidth, font, gap, colGap, fill = false }: { bars: CardBar[]; accent: OgAccent; max: number; minWidth: number; font: number; gap: number; colGap: number; fill?: boolean }) {
  const top = Math.max(1, ...bars.map((b) => b.value))
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: colGap, ...(fill ? { flex: 1 } : {}) }}>
      {bars.map((b) => (
        <div
          key={b.label}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            justifyContent: "flex-end",
            gap,
            minWidth,
            ...(fill ? { flex: 1 } : {}),
            fontSize: font,
            fontFamily: MONO,
            textAlign: "center",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", fontWeight: 600, color: b.hi ? accent.accentInk : ink.ink2 }}>{b.display}</div>
          <div style={{ height: Math.round((max * b.value) / top), background: b.hi ? accent.accent : ink.grey }} />
          <div style={{ display: "flex", justifyContent: "center", color: ink.muted }}>{b.label}</div>
        </div>
      ))}
    </div>
  )
}

/**
 * The social card, same layout as kit/components/social-card.tsx (1cqw there
 * = 12px on the og size): Day mark, sentence around one big number, two bars,
 * source line and @0xKofi. Takes a project's CardSpec (kit/project/types.ts)
 * plus its day and skin accent; bars are optional (none = a text-only card).
 * Sentence lines never end on a lone word.
 *
 * `format`: "og" (1200×630, the default), "hero" (1600×900: the og layout
 * scaled by 4/3, with the extra height given to the bars and the gaps) and
 * "portrait" (1080×1350: stacked, sized to read in a phone feed at ~375 px).
 */
export function SocialCardImage(props: CardProps) {
  if (props.format === "portrait") return <PortraitCard {...props} />
  const { day, before, big, suffix, after, bars = [], source, accent = skinOgAccent.instrument, format = "og" } = props
  const hero = format === "hero"
  // Every og measure times s; s = 1 draws the og card exactly as before.
  const s = hero ? 4 / 3 : 1
  const r = (n: number) => Math.round(n * s)
  const { height } = cardFormats[format]
  const t = accent.type
  const band = accent.band
  const tag = accent.tag
  // A sentence that wraps to three lines (long borough names) gets a slightly
  // smaller numeral and less padding, so the card keeps its margins. A money
  // figure ("£1,250") is wider than a ratio ("2.1×").
  const long = before.length > 38
  const lineSize = Math.round((long ? 52 : 56) * (t?.lineScale ?? 1) * s) // card minimum for sentence lines
  const bigSize = (big.length > 4 ? 168 : 228) * (long ? 0.82 : 1) * (t?.bigScale ?? 1) * (tag ? 0.8 : 1) * s
  // The hero is 60 px taller than the og card scaled: give most of it to the bars.
  const barMax = r((long ? 200 : 228) - (band ? 40 : 0)) + (hero ? 48 : 0)
  const lineStyle = {
    display: "flex",
    fontSize: lineSize,
    lineHeight: 1.08,
    fontWeight: t?.lineWeight ?? 700,
    fontFamily: t?.line ?? "Geist",
    // Satori trips on undefined style values, so the key is spread in
    ...(t?.line === MONO ? { letterSpacing: "-0.02em" } : {}),
  } as const
  const head = <CardHead day={day} accent={accent} h={r(41)} seg={r(13)} gap={r(4)} size={r(41)} globe={r(36)} />
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: band ? `0 ${r(54)}px ${r(34)}px ${r(84)}px` : `${r(44)}px ${r(54)}px ${r(34)}px ${r(84)}px`,
        background: ink.paper,
        color: ink.ink,
        fontFamily: "Geist",
        position: "relative",
      }}
    >
      <CardBar accent={accent} width={r(24)} height={height} />
      {band ? (
        <Band accent={accent} height={r(128)} padL={r(84)} padR={r(54)} border={r(4)}>
          {head}
        </Band>
      ) : (
        head
      )}
      <div style={{ display: "flex", flex: 1, minHeight: 0, alignItems: "flex-end", gap: r(48), padding: long || band ? `${r(14)}px 0 ${r(18)}px` : `${r(24)}px 0` }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: r(long ? 8 : 14), flex: 1, alignSelf: "center" }}>
          <div style={lineStyle}>{noWidow(before)}</div>
          <BigNumber big={big} suffix={suffix} size={bigSize} accent={accent} s={s} />
          <div style={lineStyle}>{noWidow(after)}</div>
        </div>
        {bars.length ? <BarColumns bars={bars} accent={accent} max={barMax} minWidth={r(138)} font={r(36)} gap={r(12)} colGap={r(29)} /> : null}
      </div>
      {/* Full-width credit band under both columns, as on the HTML card. */}
      <div
        style={{
          display: "flex",
          width: "100%",
          justifyContent: "space-between",
          alignItems: "baseline",
          paddingTop: r(10),
          fontSize: r(36),
          fontFamily: MONO,
          color: ink.muted,
        }}
      >
        <span>{source}</span>
        <span>@0xKofi</span>
      </div>
    </div>
  )
}

/**
 * The 1080×1350 (4:5) card: the og card's parts stacked for a phone feed,
 * where it shows at about 375 px wide (a third of its size). Head, then the
 * sentence and number filling the width, then the bars side by side, then
 * the source line and @0xKofi. Sentence type is 76 px (about 26 px in the
 * feed), the source line 36 px (about 12 px).
 */
function PortraitCard({ day, before, big, suffix, after, bars = [], source, accent = skinOgAccent.instrument }: CardProps) {
  const { height } = cardFormats.portrait
  const t = accent.type
  const band = accent.band
  const tag = accent.tag
  const long = before.length > 38
  const lineSize = Math.round((long ? 70 : 76) * (t?.lineScale ?? 1))
  // 944 px of text width: "£1,600" at 240 px and "2.1×" at 330 px both fit.
  const bigSize = (big.length > 4 ? 240 : 330) * (t?.bigScale ?? 1) * (tag ? 0.8 : 1)
  const barMax = (bars.length ? 300 : 0) - (band ? 40 : 0) - (long ? 30 : 0)
  const lineStyle = {
    display: "flex",
    fontSize: lineSize,
    lineHeight: 1.08,
    fontWeight: t?.lineWeight ?? 700,
    fontFamily: t?.line ?? "Geist",
    ...(t?.line === MONO ? { letterSpacing: "-0.02em" } : {}),
  } as const
  const pad = { t: 56, r: 56, b: 48, l: 88 }
  const head = <CardHead day={day} accent={accent} h={34} seg={10} gap={3} size={34} globe={32} />
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: `${band ? 0 : pad.t}px ${pad.r}px ${pad.b}px ${pad.l}px`,
        background: ink.paper,
        color: ink.ink,
        fontFamily: "Geist",
        position: "relative",
      }}
    >
      <CardBar accent={accent} width={28} height={height} />
      {band ? (
        <Band accent={accent} height={150} padL={pad.l} padR={pad.r} border={5}>
          {head}
        </Band>
      ) : (
        head
      )}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, justifyContent: "center", gap: long ? 22 : 30, padding: "40px 0" }}>
        <div style={lineStyle}>{noWidow(before)}</div>
        <BigNumber big={big} suffix={suffix} size={bigSize} accent={accent} s={1.3} />
        <div style={lineStyle}>{noWidow(after)}</div>
      </div>
      {bars.length ? (
        <div style={{ display: "flex", paddingBottom: 40 }}>
          <BarColumns bars={bars} accent={accent} max={barMax} minWidth={200} font={46} gap={14} colGap={bars.length > 2 ? 40 : 64} fill />
        </div>
      ) : null}
      <div
        style={{
          display: "flex",
          width: "100%",
          justifyContent: "space-between",
          alignItems: "baseline",
          paddingTop: 22,
          borderTop: `2px solid ${ink.rule}`,
          fontSize: 36,
          fontFamily: MONO,
          color: ink.muted,
        }}
      >
        <span>{source}</span>
        <span>@0xKofi</span>
      </div>
    </div>
  )
}

/**
 * Ranked bar chart as a 1600×900 PNG with the credit baked in. Left: Day
 * mark, finding, measure, the one annotation, source and credit. Right: every
 * row, ranked, with a median line.
 */
export function RankedChartImage({
  day,
  title,
  subtitle,
  callout,
  calloutNote,
  source,
  rows,
  highlight,
  format,
  reference,
}: {
  day: number
  title: string
  subtitle: string
  callout: string
  calloutNote: string
  source: string
  rows: { name: string; value: number }[]
  highlight: string[]
  format: (v: number) => string
  reference: { value: number; label: string }
}) {
  const sorted = [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
  const max = sorted[0].value * 1.16
  const nameW = 250
  const barW = 640
  const rowH = 16
  const rowGap = 6
  const hi = new Set(highlight)
  const x = (v: number) => (v / max) * barW
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        gap: 56,
        padding: 64,
        background: ink.paper,
        color: ink.ink,
        fontFamily: "Geist",
        position: "relative",
      }}
    >
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 16, background: ink.accent }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 500 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <DayMark day={day} h={22} seg={7} gap={3} size={22} />
          <div style={{ display: "flex", fontSize: 50, lineHeight: 1.1, paddingTop: 20, borderTop: `3px solid ${ink.ink}`, fontWeight: 700, letterSpacing: "-0.02em" }}>
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 24, lineHeight: 1.35, color: ink.muted }}>{subtitle}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
            <div style={{ display: "flex", fontSize: 120, lineHeight: 0.85, fontWeight: 800, letterSpacing: "-0.03em", color: ink.accent }}>{callout}</div>
            <div style={{ display: "flex", fontSize: 24, lineHeight: 1.35, color: ink.ink2 }}>{calloutNote}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 14, borderTop: `1px solid ${ink.rule}`, fontSize: 19, color: ink.muted }}>
          <div style={{ display: "flex", lineHeight: 1.35 }}>{`Source: ${source}`}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 22, fontFamily: MONO, fontWeight: 600, color: ink.ink }}>
            <Globe size={22} color={ink.ink} />
            keymetrics.world · @0xKofi
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", position: "relative", paddingTop: 34, flex: 1 }}>
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: nameW + 12 + x(reference.value),
            width: 0,
            borderLeft: `2px dashed ${ink.muted}`,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: nameW + 12 + x(reference.value) + 8,
            display: "flex",
            fontSize: 18,
            color: ink.ink2,
          }}
        >
          {reference.label}
        </div>
        {sorted.map((r) => {
          const on = hi.has(r.name)
          return (
            <div key={r.name} style={{ display: "flex", alignItems: "center", gap: 12, height: rowH, marginBottom: rowGap }}>
              <div style={{ display: "flex", width: nameW, fontSize: 17, ...(on ? { fontWeight: 600, color: ink.ink } : { color: ink.muted }) }}>
                {r.name}
              </div>
              <div style={{ display: "flex", width: x(r.value), height: rowH, background: on ? ink.accent : ink.grey }} />
              <div style={{ display: "flex", padding: "0 4px", background: ink.paper, fontSize: 16, fontFamily: MONO, ...(on ? { fontWeight: 600, color: ink.accentInk } : { color: ink.muted }) }}>
                {format(r.value)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
