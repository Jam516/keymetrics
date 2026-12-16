/** Month labels for the night-lights map ("March 2015", "Mar 2015"), shared by server and island. */
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
const SHORT = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })
const asDate = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1))
/** "2015-03" → "March 2015". */
export const monthLabel = (m: string) => MONTH.format(asDate(m))
/** "2015-03" → "Mar 2015". */
export const shortMonthLabel = (m: string) => SHORT.format(asDate(m))
