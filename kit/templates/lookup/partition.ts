/*
 * Lookup template, remote mode: partition rules. Pure (no imports), so the
 * server routes, the client island and the unit tests (kit/cli/test/
 * lookup-partition.test.mjs) all run the same code.
 *
 * A remote lookup keeps its rows in one file per partition (street-ticker: one per
 * postcode district, "e8.json"). Two serialisable rules say which partition
 * holds what:
 *   query  what the reader typed → partition ("E8 1AA", "e81aa", "E8" → "e8")
 *   key    a result key → partition ("e8-mare-street" → "e8")
 * Rules are regex sources (strings, so they cross the server/client
 * boundary); the first capture group, lower-cased, is the partition. A
 * partition name is only ever used after `isPartitionName` accepts it: it
 * names a file on disk and a URL on the data host, so no dots, slashes or
 * percent signs ever reach either.
 */

export type PartitionRules = {
  /**
   * Regex sources tried in order against the normalised query (trimmed,
   * upper-cased, runs of spaces collapsed to one). The first that matches
   * wins; its first capture group, lower-cased, is the partition.
   */
  query: string[]
  /** Regex source over a result key; group 1, lower-cased, is the partition. Default `^([a-z0-9]+)-`. */
  key?: string
  /** Allowed partition names, a regex source. Default `^[a-z0-9]{1,8}$`. */
  name?: string
  /**
   * Regex source over the normalised query: a query it matches is an
   * identifier (street-ticker: a full postcode), answered only by an exact match,
   * never by a prefix, word or typo match that would open someone else's row.
   */
  exact?: string
}

/** Default: lower-case letters and digits, 1 to 8 of them. */
export const PARTITION_NAME = "^[a-z0-9]{1,8}$"
/** Default: the key's prefix before its first "-". */
export const KEY_PARTITION = "^([a-z0-9]+)-"
/** Result keys: lower-case slug words joined by single hyphens, at most 120 characters. */
const RESULT_KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * UK postcode rules (street-ticker): a full postcode with or without its space
 * ("E8 1AA", "E81AA"), an outward code alone ("E8", "SW1A"), or an outward
 * code and a half-typed inward code ("E8 1A"), or an outward code and a
 * street name ("E8 Amhurst"). A full postcode is an identifier (`exact`).
 */
export const POSTCODE_RULES: PartitionRules = {
  exact: "^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$",
  query: [
    "^([A-Z]{1,2}[0-9][A-Z0-9]?) ?[0-9][A-Z]{2}$",
    "^([A-Z]{1,2}[0-9][A-Z0-9]?)(?: [0-9][A-Z]?)?$",
    "^([A-Z]{1,2}[0-9][A-Z0-9]?) [A-Z][A-Z' -]*$",
  ],
}

const compiled = new Map<string, RegExp>()
function re(source: string) {
  let r = compiled.get(source)
  if (!r) {
    r = new RegExp(source)
    compiled.set(source, r)
  }
  return r
}

/** Trimmed, upper-cased, runs of whitespace collapsed; at most 64 characters. */
export function normaliseQuery(q: string) {
  return q.slice(0, 64).trim().replace(/\s+/g, " ").toUpperCase()
}

/** True when `name` may name a partition file. */
export function isPartitionName(name: string, rules?: Pick<PartitionRules, "name">) {
  return typeof name === "string" && name.length <= 32 && re(rules?.name ?? PARTITION_NAME).test(name)
}

/** True when `key` is a well-formed result key (the URL slug of a result page). */
export function isResultKey(key: string) {
  return typeof key === "string" && key.length <= 120 && RESULT_KEY.test(key)
}

/** The partition a query names, or undefined (no rule matched, or the name is not allowed). */
export function partitionForQuery(rules: PartitionRules, q: string): string | undefined {
  const n = normaliseQuery(q)
  if (!n) return undefined
  for (const source of rules.query) {
    const m = re(source).exec(n)
    if (m?.[1]) {
      const part = m[1].toLowerCase()
      return isPartitionName(part, rules) ? part : undefined
    }
  }
  return undefined
}

/** The partition a result key lives in, or undefined for a malformed key. */
export function partitionForKey(rules: Pick<PartitionRules, "key" | "name">, key: string): string | undefined {
  if (!isResultKey(key)) return undefined
  const m = re(rules.key ?? KEY_PARTITION).exec(key)
  const part = m?.[1]?.toLowerCase()
  return part && isPartitionName(part, rules) ? part : undefined
}

/**
 * What a query asks for: "exact" (it matches `rules.exact`: only an exact
 * match answers it), "partition" (it is the partition's name alone, e.g. "E8":
 * a list, not an answer) or "free" (anything else: the matcher decides).
 */
export function queryKind(rules: PartitionRules, q: string): "exact" | "partition" | "free" {
  const n = normaliseQuery(q)
  if (rules.exact && re(rules.exact).test(n)) return "exact"
  const part = partitionForQuery(rules, q)
  return part && n.toLowerCase() === part ? "partition" : "free"
}
