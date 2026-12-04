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

/**
 * Per-skin categorical overrides. Slot 1 is always the skin accent; a skin
 * whose accent collides with another slot (OKLab ΔE < 0.10) replaces that
 * slot in its kit.css block, and the full set is re-validated here.
 *
 * Terminal: cyan accent #0096af vs the house teal #009589 is ΔE 0.059, so
 * --k-cat-3 becomes violet #8a4fc9. Validated 2026-12-03 with
 *   validate_palette.js "#0096af,#17559b,#8a4fc9,#cc7d1b" --mode light --surface "#f9fafb" --pairs all
 * Lightness, chroma, CVD (worst violet/blue ΔE 8.1 protan), normal-vision
 * (worst 17.2) and contrast all PASS. Violet is ΔE 0.22 from --k-bad.
 *
 * Treasury (no override): its accent is a near-black engraving ink #13231d
 * (oklch(0.24 0.025 170)), so cat-1 is ink. Validated 2026-12-04 with
 *   validate_palette.js "#13231d,#17559b,#009589,#cc7d1b" --mode light --surface "#f9fafb" --pairs all
 * CVD (worst teal/ochre ΔE 12.5 protan), normal-vision (worst 20.4) and
 * contrast PASS; lightness band and chroma floor FAIL for the ink slot by
 * design (L 0.24, C 0.025: an achromatic highlight). Every slot stays
 * apart, so no slot is replaced. The banknote green the skin is named for
 * was rejected as a data colour: "#1a533e,#17559b,#009589,#cc7d1b" fails
 * the chroma floor and lightness band, and next to --k-good #0a7e3a a green
 * at L ≥ 0.43 (e.g. #006751) is ΔE 9.0 normal-vision (floor 15). Green stays
 * in the hero band and the motif only (kit/kit.css treasury).
 */
export const skinCategorical = {
  terminal: ["#0096af", "#17559b", "#8a4fc9", "#cc7d1b"],
} as const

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
