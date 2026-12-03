/** Number formats for chart labels. A true minus sign, en-GB grouping. */

const minus = (s: string) => s.replace(/^-/, "−")

/** 3.8% (one decimal). */
export const pct1 = (v: number) => minus(`${v.toFixed(1)}%`)

/** 5% (whole numbers, for grid labels). */
export const pct0 = (v: number) => minus(`${Math.round(v)}%`)

/** £1,774 */
export const gbp = (v: number) =>
  minus(`${v < 0 ? "-" : ""}£${Math.abs(Math.round(v)).toLocaleString("en-GB")}`)

/** +£73 / −£20 */
export const gbpDelta = (v: number) => (v > 0 ? `+${gbp(v)}` : gbp(v))

/** £40k */
export const gbpK = (v: number) => `£${Math.round(v / 1000)}k`

/** "2024-11" → "Nov 2024" */
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number)
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`
}

/** "2024-11" → "November 2024" */
export const monthLong = (ym: string) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
