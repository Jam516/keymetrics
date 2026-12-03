/**
 * Chart palettes for the /20 kit (Instrument, light theme only).
 *
 * Validated 2026-12-03 with the dataviz skill's validate_palette.js against
 * the paper colour #f9fafb (oklch(0.985 0.002 250)):
 * - categorical (4): all checks pass with --pairs all. Worst pair is
 *   red/ochre at ΔE 7.3 under deuteranopia, which is legal only with
 *   secondary encoding. The chart grammar always labels series directly, so
 *   that's met. A 5th series folds into "Other" or small multiples; never add
 *   a hue.
 * - sequential (6, one hue): monotone lightness, step gaps ≥ 0.06, light end
 *   2.05:1 vs paper.
 * - diverging (7): blue and red poles with a neutral grey midpoint.
 * The context grey (#d6d9de-ish, --k-grey) is deliberately low-contrast: it
 * carries "everything else". Those marks are always direct-labelled with text
 * at ≥ 4.5:1.
 *
 * Re-run after any change:
 *   node <dataviz>/scripts/validate_palette.js "<hexes>" --mode light --surface "#f9fafb" --pairs all
 */

export const paper = "#f9fafb"

/** Fixed order: assign by entity, never by rank. Slot 1 follows the skin accent. */
export const categorical = ["#df2321", "#17559b", "#009589", "#cc7d1b"] as const

export const sequential = [
  "#8fb4e4",
  "#6a98d2",
  "#467cc0",
  "#2460a8",
  "#184687",
  "#0e2e62",
] as const

export const diverging = [
  "#17559b",
  "#5c88c1",
  "#a2bad8",
  "#d6d7da",
  "#e1a79f",
  "#d86357",
  "#be241f",
] as const
