/**
 * Chart palettes for the /trends kit (keymetrics.world look, light theme only).
 * The data accent is the writing reports' blue (content/reports/*.html
 * --lead #4f8df5, ramp #86b6ef → #0d366b); kit/kit.css holds the tokens.
 *
 * Validated 2026-12-05 with the dataviz skill's validate_palette.js against
 * the paper colour #ffffff:
 * - highlight vs context, "#4f8df5,#4b5563,#d1d5db" (accent, the comparison
 *   ink-2, the context grey): accent vs grey ΔE 23.8 normal vision, 21.3
 *   worst CVD (protan); accent vs ink-2 ΔE 25.1 normal, 24.3 deutan. The
 *   grey and ink-2 fail the categorical lightness/chroma checks by design
 *   (achromatic context and comparison marks, always direct-labelled).
 * - contrast on white: accent #4f8df5 3.25:1, so it marks bars, lines and
 *   dots (≥3:1); text in the accent uses --k-accent-ink #1c5cab (6.6:1).
 *   Ink #1f2328 15.8:1, ink-2 #4b5563 7.6:1, muted #6b7280 4.8:1.
 * - categorical (4), "#4f8df5,#cc7d1b,#009589,#8a4fc9" with --pairs all:
 *   all checks PASS (worst violet/blue ΔE 9.6 deutan, 16.3 normal vision).
 *   A 5th series folds into "Other" or small multiples; never add a hue.
 *   (A darker blue, #2a78d6, fails against the violet: ΔE 2.3 deutan.)
 * - sequential (6, one hue): the reports' five steps plus #144a8c between
 *   the two darkest; lightness falls monotonically; light end 2.1:1.
 * - diverging (7): blue and red poles with the rule grey as midpoint.
 *
 * Re-run after any change:
 *   node <dataviz>/scripts/validate_palette.js "<hexes>" --mode light --surface "#ffffff" --pairs all
 */

export const paper = "#ffffff"

/** Fixed order: assign by entity, never by rank. Slot 1 is the accent. */
export const categorical = ["#4f8df5", "#cc7d1b", "#009589", "#8a4fc9"] as const

export const sequential = [
  "#86b6ef",
  "#5598e7",
  "#2a78d6",
  "#1c5cab",
  "#144a8c",
  "#0d366b",
] as const

export const diverging = [
  "#1c5cab",
  "#5598e7",
  "#b4d0f3",
  "#e5e7eb",
  "#e1a79f",
  "#d86357",
  "#be241f",
] as const

/**
 * Night lights (kit/maps/night-lights): radiance on a log scale, from below
 * the floor (black) through dim amber and sodium orange to white-hot, after
 * NASA's Black Marble renderings. Defined once here: the WebGL island builds
 * its colour LUT from these stops and the server's static frame (an SVG
 * feComponentTransfer table) samples the same ones, so the two match.
 * `at` is the position on the encoded log scale, 0 (below floor) to 1 (ceil).
 *
 * Checked 2026-12-13 against the dark theme's paper #050608 (WCAG relative
 * luminance, kit's contrast script): luminance rises monotonically
 * 0 → 0.010 → 0.041 → 0.125 → 0.299 → 0.528 → 0.746 → 0.911 → 1, so the ramp
 * reads as one ordered scale under every colour-vision deficiency (order is
 * carried by lightness, not hue). Contrast with the paper: #5e2b07 1.8:1 (dim
 * light, meant to sit near black), #a14a0c 3.4:1, #e07a1f 6.7:1, #ffb04a
 * 11.2:1, #ffdc94 15.4:1, white 20.3:1. Hue runs amber → orange → cream, not
 * the accent blue: light is data here, and the accent stays for marks.
 * Used only on the dark theme (it vanishes on white).
 */
export const night = [
  { at: 0, color: "#000000" },
  { at: 0.08, color: "#2a1406" },
  { at: 0.25, color: "#5e2b07" },
  { at: 0.42, color: "#a14a0c" },
  { at: 0.58, color: "#e07a1f" },
  { at: 0.72, color: "#ffb04a" },
  { at: 0.84, color: "#ffdc94" },
  { at: 0.93, color: "#fff4dc" },
  { at: 1, color: "#ffffff" },
] as const

/** Sample the night ramp at t ∈ [0, 1] as [r, g, b] in 0..255 (linear in sRGB between stops). */
export function nightAt(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t))
  let i = 1
  while (i < night.length - 1 && night[i].at < x) i++
  const a = night[i - 1]
  const b = night[i]
  const f = b.at === a.at ? 0 : (x - a.at) / (b.at - a.at)
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))
  const ca = rgb(a.color)
  const cb = rgb(b.color)
  return [0, 1, 2].map((k) => Math.round(ca[k] + (cb[k] - ca[k]) * f)) as [number, number, number]
}
