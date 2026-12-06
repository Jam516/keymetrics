import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { ReactNode } from "react"

import { SERIES } from "@/kit/project/series"
import { ink } from "@/kit/share/card-fit"
import { noWidow } from "@/kit/share/no-widow"
import { formatDate } from "@/kit/story/format"

/*
 * The 0xTrends social card, in keymetrics.world's look: one frame for every
 * format (the 1200×630 og:image, the 1600×900 X hero, the 1080×1350 feed
 * portrait, and the hub's own card). Satori drawing (next/og ImageResponse);
 * server-only, route handlers import it, components never do.
 *
 * The frame holds the only text: "0xTrends · 6 December 2026" (muted: the
 * series and the trend's date) and the globe + keymetrics.world on one line
 * at the top, the trend's short title in Fraunces light at the bottom. Everything between is the visual, which the project
 * draws from its own data (projects/<dir>/card.tsx, contract in
 * kit/project/story.ts `CardModule`), sized by `visualBox`. Text sizes are
 * set to read where the card is seen: X's timeline shows it about 500 px
 * wide, so 32 px on the 1200 px card is ~13 px there.
 *
 * Fonts: Satori needs static TTF/OTF, and next/font serves variable woff2,
 * so the kit commits static instances of the faces the pages load (Inter
 * 400 and 600, Fraunces 300 at optical size 72), cut from the same Google
 * Fonts latin files with fontTools (kit/fonts/og/make-static.py; SIL OFL 1.1,
 * licences in kit/fonts/og/OFL-Inter.txt and OFL-Fraunces.txt).
 */

const files = [
  ["Inter", 400, "Inter-Regular.ttf"],
  ["Inter", 600, "Inter-SemiBold.ttf"],
  ["Fraunces", 300, "Fraunces-Light.ttf"],
] as const

type FrameFont = { name: string; data: Buffer; weight: 300 | 400 | 600; style: "normal" }

let loaded: Promise<FrameFont[]> | undefined
export function frameFonts(): Promise<FrameFont[]> {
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

/** The card sizes: og 1200×630, hero 1600×900 (X large image), portrait 1080×1350 (4:5 feed). */
export type FrameFormat = "og" | "hero" | "portrait"

export const frameSizes: Record<FrameFormat, { width: number; height: number }> = {
  og: { width: 1200, height: 630 },
  hero: { width: 1600, height: 900 },
  portrait: { width: 1080, height: 1350 },
}

/** Each format's measures, in px of that format. */
const spec: Record<FrameFormat, { pad: number; head: number; gap: number; title: [number, number]; lines: number }> = {
  //       padding, head text, gap between bands, title size [max, min], title lines at most
  og: { pad: 48, head: 32, gap: 26, title: [52, 40], lines: 3 },
  hero: { pad: 64, head: 42, gap: 34, title: [68, 52], lines: 3 },
  portrait: { pad: 64, head: 38, gap: 40, title: [72, 54], lines: 4 },
}

// Fraunces Light averages ~0.41 em a character in a headline (measured on
// the street-ticker and tether cards); 0.44 leaves room for wrapping at word breaks.
const EM_PER_CHAR = 0.44
const LEADING = 1.1

function titleFit(title: string, format: FrameFormat) {
  const { width } = frameSizes[format]
  const s = spec[format]
  const inner = width - 2 * s.pad
  const lines = (size: number) => Math.ceil((title.length * EM_PER_CHAR * size) / inner)
  let size = s.title[0]
  while (size > s.title[1] && lines(size) > s.lines) size -= 2
  return { size, lines: Math.min(lines(size), s.lines + 1) }
}

/**
 * The box the visual gets, in px, for a title in a format: the card less the
 * padding, the head line, the title's lines and the gaps between them.
 */
export function visualBox(title: string, format: FrameFormat) {
  const { width, height } = frameSizes[format]
  const s = spec[format]
  const t = titleFit(title, format)
  const titleH = Math.ceil(t.lines * t.size * LEADING)
  return {
    width: width - 2 * s.pad,
    height: height - 2 * s.pad - Math.ceil(s.head * 1.25) - titleH - 2 * s.gap,
  }
}

function Globe({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth={1.2}>
      <circle cx="8" cy="8" r="6.5" />
      <ellipse cx="8" cy="8" rx="2.8" ry="6.5" />
      <path d="M1.5 8h13M2.6 4.6h10.8M2.6 11.4h10.8" />
    </svg>
  )
}

/**
 * The frame. `date` (project.json `published`) goes beside the series name;
 * omitted (the hub card), the series name stands alone.
 */
export function CardFrame({
  format,
  date,
  title,
  children,
}: {
  format: FrameFormat
  date?: string
  title: string
  children: ReactNode
}) {
  const s = spec[format]
  const t = titleFit(title, format)
  const box = visualBox(title, format)
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: s.pad,
        gap: s.gap,
        background: ink.paper,
        color: ink.ink,
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: s.head, lineHeight: 1.25 }}>
        <div style={{ display: "flex", color: ink.muted }}>{date ? `${SERIES} · ${formatDate(date)}` : SERIES}</div>
        <div style={{ display: "flex", alignItems: "center", gap: Math.round(s.head / 3), fontWeight: 600 }}>
          <Globe size={Math.round(s.head * 0.9)} color={ink.ink} />
          keymetrics.world
        </div>
      </div>
      <div style={{ display: "flex", width: box.width, height: box.height, flexShrink: 0 }}>{children}</div>
      <div
        style={{
          display: "flex",
          fontFamily: "Fraunces",
          fontWeight: 300,
          fontSize: t.size,
          lineHeight: LEADING,
          letterSpacing: "-0.01em",
        }}
      >
        {noWidow(title)}
      </div>
    </div>
  )
}
