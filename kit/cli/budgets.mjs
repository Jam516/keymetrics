/**
 * Size budgets for a project's data/public/ folder, per template, in bytes.
 * One place: `pnpm new` writes the number into the project's build.py (which
 * fails above it), and `pnpm ship` checks it again before deploying.
 *
 * Why these numbers:
 * - chart-story 200 KB: one chart's rows, imported by a server component.
 * - scrolly 300 KB: a few chart states, still server-rendered.
 * - lookup 1 MB: inline rows ship to the client island; anything bigger
 *   should use the partitioned index (LookupData.partitioned), whose files
 *   are fetched one at a time and are not counted here, or remote data
 *   (LookupData.remote: partition files on R2, not in data/public at all).
 * - live 100 KB: the baked-in snapshot; the job rewrites it, so it stays small.
 * - map-story 1 MB: area values plus simplified TopoJSON boundaries
 *   (the kit's London boroughs file is 31 KB; a national one is far larger).
 */
export const DATA_BUDGETS = {
  "chart-story": 200 * 1024,
  scrolly: 300 * 1024,
  lookup: 1024 * 1024,
  live: 100 * 1024,
  "map-story": 1024 * 1024,
}

export const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`
