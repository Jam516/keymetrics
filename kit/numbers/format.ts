/** Serialisable number format shared by the server components and the islands. */
export type NumFormat = {
  /** Text before the number, e.g. "$". */
  prefix?: string
  /** Text after the number, e.g. "bn" or "%". */
  suffix?: string
  /** Fixed decimal places. Default 0. */
  decimals?: number
}

export function formatNum(v: number, f: NumFormat = {}) {
  const d = f.decimals ?? 0
  const n = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(Math.abs(v))
  return `${v < 0 ? "−" : ""}${f.prefix ?? ""}${n}${f.suffix ?? ""}`
}

/**
 * Quarter label for a period end, e.g. "2026-09-30" or "2026-09" → "Q3 2026".
 * For bar-chart-race frames at quarter ends. Reads the ISO year and month
 * only, so time zones never shift it.
 */
export function quarterLabel(isoDate: string) {
  const m = /^(\d{4})-(\d{2})/.exec(isoDate)
  const month = m ? Number(m[2]) : 0
  if (!m || month < 1 || month > 12)
    throw new Error(`quarterLabel: expected YYYY-MM[-DD], got "${isoDate}"`)
  return `Q${Math.ceil(month / 3)} ${m[1]}`
}
