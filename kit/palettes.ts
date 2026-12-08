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
