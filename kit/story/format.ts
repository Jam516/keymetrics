/**
 * One date formatter for the series (en-GB, UTC so the build machine's
 * timezone never shifts a date). Ranges use an en dash with no spaces.
 *
 * Accepts ISO dates at three precisions and keeps that precision:
 *   "2026"        → 2026
 *   "2026-04"     → Apr 2026 (short) / April 2026 (long)
 *   "2026-04-27"  → 27 Apr 2026 (short) / 27 April 2026 (long)
 */

type Precision = "year" | "month" | "day"
type Style = "short" | "long"

const DASH = "–"

function parse(iso: string): { date: Date; precision: Precision } {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(iso.trim())
  if (!m) throw new Error(`formatDate: expected YYYY, YYYY-MM or YYYY-MM-DD, got "${iso}"`)
  const [, y, mo, d] = m
  return {
    date: new Date(Date.UTC(Number(y), mo ? Number(mo) - 1 : 0, d ? Number(d) : 1)),
    precision: d ? "day" : mo ? "month" : "year",
  }
}

// Newer ICU (Node 22+, current Chrome) abbreviates September as "Sept" in
// en-GB; the series style is three letters, so normalise it.
const fmt = (date: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts })
    .format(date)
    .replace(/\bSept\b/, "Sep")

const month = (style: Style) => (style === "long" ? "long" : "short")

/** "27 April 2026" (long, default) or "27 Apr 2026" (short). */
export function formatDate(iso: string, style: Style = "long"): string {
  const { date, precision } = parse(iso)
  if (precision === "year") return fmt(date, { year: "numeric" })
  if (precision === "month") return fmt(date, { month: month(style), year: "numeric" })
  return fmt(date, { day: "numeric", month: month(style), year: "numeric" })
}

/**
 * A period with an en dash, collapsing what the two ends share:
 *   ("2025-04", "2026-03") → Apr 2025–Mar 2026
 *   ("2026-01", "2026-03") → Jan–Mar 2026
 *   ("2026-03-01", "2026-03-14") → 1–14 Mar 2026
 *   ("2019", "2025") → 2019–2025
 * Periods default to the short style: they sit in subtitles and source lines.
 */
export function formatPeriod(from: string, to: string, style: Style = "short"): string {
  const a = parse(from)
  const b = parse(to)
  if (a.precision !== b.precision) {
    return `${formatDate(from, style)}${DASH}${formatDate(to, style)}`
  }
  if (from === to) return formatDate(from, style)
  const sameYear = a.date.getUTCFullYear() === b.date.getUTCFullYear()
  const sameMonth = sameYear && a.date.getUTCMonth() === b.date.getUTCMonth()
  if (a.precision === "year") return `${from}${DASH}${to}`
  if (a.precision === "month") {
    return sameYear
      ? `${fmt(a.date, { month: month(style) })}${DASH}${formatDate(to, style)}`
      : `${formatDate(from, style)}${DASH}${formatDate(to, style)}`
  }
  if (sameMonth) return `${fmt(a.date, { day: "numeric" })}${DASH}${formatDate(to, style)}`
  if (sameYear) {
    return `${fmt(a.date, { day: "numeric", month: month(style) })}${DASH}${formatDate(to, style)}`
  }
  return `${formatDate(from, style)}${DASH}${formatDate(to, style)}`
}

/** Minutes as "45 min", "2 h", "3 h 20 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${r} min` : `${h} h`
}
