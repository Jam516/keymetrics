/*
 * Shared (server + client) types, the compact columnar file format, and the
 * cell formatters for DataTable. No React, no Node APIs.
 */

import { formatDate } from "@/kit/story/format"

export type Cell = string | number | null | (number | null)[]

/** One table row: `c` is aligned with the `columns` prop; `id` is its index in the file. */
export type Row = { id: number; c: Cell[] }

export type ColumnType = "text" | "number" | "date" | "delta" | "sparkline"

export type Column = {
  /** Key of the column in the data file. */
  key: string
  label: string
  type: ColumnType
  /** Width in px; the table uses a fixed layout so columns never jump while scrolling. */
  width: number
  /**
   * 1 = always shown (the first column should be 1: it is sticky).
   * 2 = shown; on narrow screens it scrolls horizontally inside the table.
   * 3 = hidden when the table is narrower than 640px.
   */
  priority?: 1 | 2 | 3
  /** Small second header line: unit and period. */
  sub?: string
  /** number and delta columns: Intl.NumberFormat options (serialisable). */
  format?: Intl.NumberFormatOptions
  /** Appended to formatted numbers and deltas, e.g. "%" or " pp". */
  suffix?: string
  /** text columns: include in search. Default true for text, false otherwise. */
  search?: boolean
  /** Default true, except sparklines. */
  sortable?: boolean
  /** sparkline columns: one label per point, for the accessible description. */
  points?: string[]
  /** Shown for an empty cell, e.g. "—" for a suppressed value. Default "–". */
  missing?: string
  /** Screen-reader text for an empty cell, e.g. "not shown, fewer than 5 sales". */
  missingLabel?: string
  /**
   * delta columns: which direction is good. Set it and changes are coloured
   * --k-good / --k-bad; omit it and ▲/▼ and the value stay ink.
   */
  better?: "up" | "down"
}

/** On-disk encodings for a column in the compact file. */
export type EncodedColumn =
  | (string | number | null)[]
  | { dict: string[]; codes: number[] }
  | { series: number; scale?: number; values: (number | null)[] }
  | { days: number[] }

export type TableFile = {
  meta: Record<string, string | number>
  rows: number
  columns: Record<string, EncodedColumn>
}

export type SortSpec = { key: string; dir: "asc" | "desc" }

function decodeColumn(col: EncodedColumn, n: number): Cell[] {
  if (Array.isArray(col)) return col
  if ("dict" in col) return col.codes.map((c) => col.dict[c])
  if ("days" in col)
    return col.days.map((d) => new Date(d * 864e5).toISOString().slice(0, 10))
  const { series, scale = 1, values } = col
  const out: Cell[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const s = values.slice(i * series, (i + 1) * series)
    out[i] = scale === 1 ? s : s.map((v) => (v === null ? null : v * scale))
  }
  return out
}

/** Turns the columnar file into rows aligned with `columns`. */
export function decodeRows(file: TableFile, columns: Column[]): Row[] {
  const cols = columns.map((c) => {
    const enc = file.columns[c.key]
    if (!enc) throw new Error(`DataTable: column "${c.key}" is not in the data file`)
    return decodeColumn(enc, file.rows)
  })
  const rows: Row[] = new Array(file.rows)
  for (let i = 0; i < file.rows; i++) {
    rows[i] = { id: i, c: cols.map((col) => col[i]) }
  }
  return rows
}

const collator = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true })

/** Returns row positions in sorted order. Nulls always sort last. */
export function sortOrder(rows: Row[], columns: Column[], sort: SortSpec): number[] {
  const ci = columns.findIndex((c) => c.key === sort.key)
  const order = rows.map((_, i) => i)
  if (ci < 0) return order
  const sign = sort.dir === "asc" ? 1 : -1
  const text = columns[ci].type === "text"
  order.sort((a, b) => {
    const x = rows[a].c[ci]
    const y = rows[b].c[ci]
    if (x === null || y === null) {
      if (x === y) return a - b
      return x === null ? 1 : -1
    }
    const d = text
      ? collator.compare(x as string, y as string)
      : x < y
        ? -1
        : x > y
          ? 1
          : 0
    return d === 0 ? a - b : d * sign
  })
  return order
}

/** Lower-case, accents and punctuation removed, single spaces. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

export const isSortable = (c: Column) => c.sortable ?? c.type !== "sparkline"
export const isSearchable = (c: Column) => c.search ?? c.type === "text"
export const defaultDir = (c: Column): "asc" | "desc" =>
  c.type === "text" ? "asc" : "desc"

/** A plain-text formatter per column (numbers, dates, deltas as text). */
export function makeFormatter(col: Column): (v: Cell) => string {
  if (col.type === "date")
    return (v) => (typeof v === "string" ? formatDate(v, "short") : (col.missing ?? "–"))
  if (col.type === "number" || col.type === "delta" || col.type === "sparkline") {
    const suffix = col.suffix ?? ""
    // Compact notation differs between ICU builds (Node "£1.50M", Chrome
    // "£1.5m"), which breaks hydration; format it by hand instead.
    if (col.format?.notation === "compact") {
      const { notation: _n, maximumFractionDigits = 1, ...rest } = col.format
      void _n
      const nf = new Intl.NumberFormat("en-GB", { ...rest, maximumFractionDigits })
      const units: [number, string][] = [[1e9, "bn"], [1e6, "m"], [1e3, "k"]]
      return (v) => {
        if (typeof v !== "number") return col.missing ?? "–"
        const x = col.type === "delta" ? Math.abs(v) : v
        const [div, unit] = units.find(([d]) => Math.abs(x) >= d) ?? [1, ""]
        return nf.format(x / div) + unit + suffix
      }
    }
    const nf = new Intl.NumberFormat("en-GB", col.format)
    return (v) =>
      typeof v === "number"
        ? (col.type === "delta" ? nf.format(Math.abs(v)) : nf.format(v)) + suffix
        : (col.missing ?? "–")
  }
  return (v) => (v === null ? (col.missing ?? "–") : String(v))
}
