/*
 * Time formatting for live components. Absolute times always name their zone
 * and use a fixed one (default Europe/London), so server HTML and the
 * reader's browser render the same text.
 */

export const DEFAULT_TZ = "Europe/London"

export function clockTime(iso: string, timeZone = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(iso))
}

export function fullTime(iso: string, timeZone = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(iso))
}

/** "17:16 GMT" today, "2 Dec, 17:16 GMT" otherwise. */
export function smartTime(iso: string, now: number | null, timeZone = DEFAULT_TZ) {
  const day = (t: number) =>
    new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeZone }).format(t)
  if (now !== null && day(now) !== day(Date.parse(iso))) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(new Date(iso))
  }
  return clockTime(iso, timeZone)
}

/** "just now", "4 min ago", "3 h ago", "2 days ago". */
export function relativeTime(iso: string, now: number) {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (min < 1) return "just now"
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.round(h / 24)} days ago`
}
