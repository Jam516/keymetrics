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
