import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { cache } from "react"

import {
  decodeRows,
  sortOrder,
  type Column,
  type SortSpec,
  type TableFile,
} from "@/kit/table/data"
import { DataTableIsland } from "@/kit/table/data-table-island"

import "./table.css"

export type { Column, SortSpec } from "@/kit/table/data"
export { Sparkline } from "@/kit/table/sparkline"

/** Reads a compact table file from /public at build time (server only). */
export const loadTableFile = cache(async (src: string): Promise<TableFile> => {
  if (!src.startsWith("/kit-data/")) throw new Error(`DataTable: src must be under /kit-data/, got ${src}`)
  const text = await readFile(join(process.cwd(), "public", ...src.split("/")), "utf8")
  return JSON.parse(text) as TableFile
})

/**
 * Sortable, searchable, virtualised table for 10k+ rows.
 *
 * The server renders the first page (sorted by `defaultSort`) and the row
 * count, so it reads with JavaScript off. The island then fetches the
 * compact file at `src` (never in the JS bundle) and windows all of it.
 * Sort and search state live in the URL under `params`.
 */
export async function DataTable({
  src,
  columns,
  defaultSort,
  label,
  noun,
  params = { q: "q", sort: "sort" },
  searchLabel,
  placeholder = "Search",
  firstPage = 20,
  rowHeight = 40,
  height = 560,
}: {
  /** Public path of the compact columnar JSON, e.g. "/kit-data/table/london-streets.json". */
  src: string
  /** First column is the row header: sticky, searchable, and used for the reader's match. */
  columns: Column[]
  defaultSort: SortSpec
  /** Accessible name of the scrolling table region. */
  label: string
  /** Singular and plural for the status line, e.g. ["street", "streets"]. */
  noun: [string, string]
  /** URL parameter names; give each table on a page its own. */
  params?: { q: string; sort: string }
  searchLabel: string
  placeholder?: string
  /** Rows in the server HTML. */
  firstPage?: number
  /** Fixed row height in px (windowing depends on it). */
  rowHeight?: number
  /** Maximum height of the scrolling box in px. */
  height?: number
}) {
  const file = await loadTableFile(src)
  const rows = decodeRows(file, columns)
  const initialRows = sortOrder(rows, columns, defaultSort)
    .slice(0, firstPage)
    .map((i) => rows[i])
  return (
    <DataTableIsland
      src={src}
      columns={columns}
      initialRows={initialRows}
      total={file.rows}
      defaultSort={defaultSort}
      label={label}
      noun={noun}
      params={params}
      searchLabel={searchLabel}
      placeholder={placeholder}
      rowHeight={rowHeight}
      height={height}
    />
  )
}
