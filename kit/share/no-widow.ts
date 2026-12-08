/**
 * Glue the last two words with a non-breaking space so a wrapped sentence
 * line never ends on a lone word ("costs" alone on the last line), and an
 * ampersand to the word after it, so no line ends on "&". Shared by the
 * social card PNG (kit/share/og.tsx) and its HTML preview
 * (kit/components/social-card.tsx), so both wrap the same way.
 */
export const noWidow = (s: string) => s.replace(/ & /g, " & ").replace(/ (\S+)\s*$/, " $1")
