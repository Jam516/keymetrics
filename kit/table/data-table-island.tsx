"use client"

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react"

import {
  decodeRows,
  defaultDir,
  isSearchable,
  isSortable,
  makeFormatter,
  normalise,
  sortOrder,
  type Cell,
  type Column,
  type Row,
  type SortSpec,
  type TableFile,
} from "@/kit/table/data"
import { Sparkline } from "@/kit/table/sparkline"

/*
 * DataTable island. Sort and search live in the URL (?q=…&sort=-median), so
 * every view is shareable, like Lookup. The server renders the first page;
 * once hydrated the island fetches the whole compact file and windows it:
 * only the rows in view (plus overscan) are in the DOM, inside a real
 * <table> with spacer rows above and below.
 */

const EVENT = "k-table"
const OVERSCAN = 8
const DEBOUNCE_MS = 40

const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb)
  window.addEventListener(EVENT, cb)
  return () => {
    window.removeEventListener("popstate", cb)
    window.removeEventListener(EVENT, cb)
  }
}
const getSearch = () => window.location.search
const getServerSearch = () => ""

const files = new Map<string, Promise<TableFile>>()
function loadFile(src: string) {
  let p = files.get(src)
  if (!p) {
    p = fetch(src).then((r) => {
      if (!r.ok) throw new Error(`${src}: HTTP ${r.status}`)
      return r.json() as Promise<TableFile>
    })
    files.set(src, p)
  }
  return p
}

function setParams(entries: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [k, v] of Object.entries(entries)) {
    if (v) url.searchParams.set(k, v)
    else url.searchParams.delete(k)
  }
  window.history.replaceState(window.history.state, "", url)
  window.dispatchEvent(new Event(EVENT))
}

export type DataTableIslandProps = {
  src: string
  columns: Column[]
  initialRows: Row[]
  total: number
  defaultSort: SortSpec
  label: string
  noun: [string, string]
  params: { q: string; sort: string }
  searchLabel: string
  placeholder: string
  rowHeight: number
  height: number
}

export function DataTableIsland({
  src,
  columns,
  initialRows,
  total,
  defaultSort,
  label,
  noun,
  params,
  searchLabel,
  placeholder,
  rowHeight,
  height,
}: DataTableIslandProps) {
  const inputId = useId()
  const statusId = useId()
  const scrollRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLTableSectionElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const [all, setAll] = useState<Row[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState({ top: 0, height, head: 48 })
  // Horizontal overflow: a fade while columns are hidden to the right, and a
  // one-off "Scroll for more" hint until the reader first scrolls sideways.
  const [xs, setXs] = useState({ more: false, moved: false, chrome: 0 })

  // Source of truth: the URL. The server snapshot is empty (static HTML).
  const search = useSyncExternalStore(subscribe, getSearch, getServerSearch)
  const { query, sort } = useMemo(() => {
    const sp = new URLSearchParams(search)
    const q = sp.get(params.q) ?? ""
    const raw = sp.get(params.sort) ?? ""
    const key = raw.replace(/^-/, "")
    const col = columns.find((c) => c.key === key)
    const s: SortSpec =
      col && isSortable(col)
        ? { key, dir: raw.startsWith("-") ? "desc" : "asc" }
        : defaultSort
    return { query: q, sort: s }
  }, [search, params, columns, defaultSort])

  useEffect(() => {
    let live = true
    loadFile(src).then(
      (file) => live && setAll(decodeRows(file, columns)),
      () => live && setFailed(true)
    )
    return () => {
      live = false
    }
  }, [src, columns])

  // A shared link or back/forward changes the query: mirror it in the box
  // unless the reader is typing in it.
  useEffect(() => {
    const el = inputRef.current
    if (el && document.activeElement !== el && el.value !== query) el.value = query
  }, [query])

  // Viewport and header height, for the window maths.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = () => {
      setView((v) => ({
        ...v,
        height: el.clientHeight,
        head: headRef.current?.offsetHeight ?? v.head,
      }))
      setXs((x) => ({
        ...x,
        more: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
        // borders plus any horizontal scrollbar, so the box fits whole rows
        chrome: el.offsetHeight - el.clientHeight,
      }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const formatters = useMemo(() => columns.map(makeFormatter), [columns])
  const searchCols = useMemo(
    () => columns.flatMap((c, i) => (isSearchable(c) ? [i] : [])),
    [columns]
  )

  const rows = all ?? initialRows
  const haystack = useMemo(
    () =>
      all?.map((r) => normalise(searchCols.map((i) => r.c[i] ?? "").join(" "))) ??
      null,
    [all, searchCols]
  )
  const order = useMemo(
    () => (all ? sortOrder(all, columns, sort) : rows.map((_, i) => i)),
    [all, columns, sort, rows]
  )
  const q = normalise(query)
  const shown = useMemo(() => {
    if (!q || !haystack) return order
    const terms = q.split(" ")
    return order.filter((i) => terms.every((t) => haystack[i].includes(t)))
  }, [order, haystack, q])

  // The reader's match: exact first-column hit, else the first that starts
  // with the query, else the first result.
  const match = useMemo(() => {
    if (!q || !all || shown.length === 0) return -1
    const first = (i: number) => normalise(String(all[i].c[0] ?? ""))
    return (
      shown.find((i) => first(i) === q) ??
      shown.find((i) => first(i).startsWith(q)) ??
      shown[0]
    )
  }, [q, all, shown])

  // Back to the top whenever the result set or order changes.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [q, sort.key, sort.dir])

  const onSearch = (value: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setParams({ [params.q]: value.trim() ? value : null }), DEBOUNCE_MS)
  }

  const onSort = (col: Column) => {
    const dir: SortSpec["dir"] =
      sort.key === col.key ? (sort.dir === "asc" ? "desc" : "asc") : defaultDir(col)
    const isDefault = col.key === defaultSort.key && dir === defaultSort.dir
    setParams({ [params.sort]: isDefault ? null : `${dir === "desc" ? "-" : ""}${col.key}` })
  }

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const top = el.scrollTop
    const more = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    const moved = el.scrollLeft > 4
    setXs((x) => (x.more === more && (x.moved || !moved) ? x : { ...x, more, moved: x.moved || moved }))
    setView((v) => (Math.abs(v.top - top) < rowHeight / 2 ? v : { ...v, top }))
  }

  // Window: only rows in view plus overscan are rendered.
  const n = shown.length
  let start = 0
  let end = n
  if (all) {
    const y = Math.max(0, view.top - view.head)
    start = Math.max(0, Math.floor(y / rowHeight) - OVERSCAN)
    end = Math.min(n, Math.ceil((y + view.height) / rowHeight) + OVERSCAN)
  }

  const sortCol = columns.find((c) => c.key === sort.key)
  const [one, many] = noun
  const nf = new Intl.NumberFormat("en-GB")
  let status: string
  if (failed) status = `Showing the first ${rows.length} of ${nf.format(total)} ${many}. The full table could not load.`
  else if (!all)
    status = `Showing the first ${rows.length} of ${nf.format(total)} ${many}${sortCol ? `, by ${sortCol.label.toLowerCase()}` : ""}.`
  else if (q)
    status =
      n === 0
        ? `No ${many} match “${query.trim()}”.`
        : `${nf.format(n)} ${n === 1 ? one : many} match “${query.trim()}”` +
          (match >= 0 ? `. Best match: ${all[match].c[0]}.` : ".")
  else
    status = `${nf.format(n)} ${many}, sorted by ${sortCol?.label.toLowerCase() ?? ""}, ${
      sort.dir === "desc" ? (sortCol?.type === "text" ? "Z to A" : "highest first") : sortCol?.type === "text" ? "A to Z" : "lowest first"
    }.`

  const widthAll = columns.reduce((s, c) => s + c.width, 0)
  const widthCore = columns.reduce((s, c) => s + (c.priority === 3 ? 0 : c.width), 0)
  const style = {
    "--k-table-row": `${rowHeight}px`,
    "--k-table-h": `${height}px`,
    "--k-table-w-all": `${widthAll}px`,
    "--k-table-w-core": `${widthCore}px`,
    "--k-table-c0": `${columns[0]?.width ?? 0}px`,
    "--k-table-head": `${view.head}px`,
    "--k-table-chrome": `${xs.chrome || 3}px`,
  } as CSSProperties

  const cell = (col: Column, ci: number, v: Cell, hi: boolean) => {
    const text = formatters[ci]
    switch (col.type) {
      case "number":
        return text(v)
      case "date":
        return typeof v === "string" ? <time dateTime={v}>{text(v)}</time> : text(v)
      case "delta": {
        if (typeof v !== "number")
          return col.missingLabel ? (
            <span className="k-table-missing">
              <span aria-hidden="true">{text(v)}</span>
              <span className="k-sr">{col.missingLabel}</span>
            </span>
          ) : (
            text(v)
          )
        const dir = v > 0 ? "up" : v < 0 ? "down" : "flat"
        return (
          <span
            className="k-table-delta"
            data-dir={dir}
            data-tone={
              dir === "flat" || !col.better ? undefined : dir === col.better ? "good" : "bad"
            }
          >
            <span aria-hidden="true">{dir === "up" ? "▲" : dir === "down" ? "▼" : "■"}</span>
            <span className="k-sr">{dir === "up" ? "up " : dir === "down" ? "down " : "no change "}</span>
            {text(v)}
          </span>
        )
      }
      case "sparkline": {
        const vals = Array.isArray(v) ? v : []
        const pts = col.points ?? []
        const firstI = vals.findIndex((x) => x !== null)
        let lastI = vals.length - 1
        while (lastI >= 0 && vals[lastI] === null) lastI--
        const desc =
          firstI < 0
            ? "No data"
            : `${col.label}: ${text(vals[firstI])}${pts[firstI] ? ` in ${pts[firstI]}` : ""} to ${text(vals[lastI])}${pts[lastI] ? ` in ${pts[lastI]}` : ""}`
        return <Sparkline values={vals} label={desc} highlight={hi} />
      }
      default:
        return ci === 0 ? <span className="k-table-c0">{text(v)}</span> : text(v)
    }
  }

  const body = shown.slice(start, end).map((ri, k) => {
    const row = rows[ri]
    const hi = ri === match
    return (
      <tr key={row.id} aria-rowindex={start + k + 2} data-match={hi ? "" : undefined}>
        {columns.map((col, ci) => {
          const v = row.c[ci]
          const props = {
            "data-type": col.type,
            "data-p": col.priority ?? 1,
          }
          return ci === 0 ? (
            <th key={col.key} scope="row" {...props} title={typeof v === "string" ? v : undefined}>
              {cell(col, ci, v, hi)}
              {hi ? <span className="k-sr"> (best match)</span> : null}
            </th>
          ) : (
            <td key={col.key} {...props}>
              {cell(col, ci, v, hi)}
            </td>
          )
        })}
      </tr>
    )
  })

  return (
    <div className="k-table" style={style}>
      <div className="k-table-bar">
        <label htmlFor={inputId} className="k-table-label">
          {searchLabel}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="k-table-search"
          type="search"
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={statusId}
          defaultValue=""
          disabled={failed}
          onChange={(e) => onSearch(e.target.value)}
        />
        <p id={statusId} className="k-table-status" aria-live="polite">
          {status}
        </p>
      </div>
      {/* above the box, never over a cell; its line is always reserved */}
      <p
        className="k-table-hint"
        aria-hidden="true"
        data-show={xs.more && !xs.moved ? "" : undefined}
      >
        Scroll sideways for more columns →
      </p>
      <div className="k-table-frame" data-more={xs.more ? "" : undefined}>
      <div
        ref={scrollRef}
        className="k-table-scroll"
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={onScroll}
      >
        <table className="k-table-grid" aria-rowcount={n + 1}>
          <thead ref={headRef}>
            <tr aria-rowindex={1}>
              {columns.map((col) => {
                const active = sort.key === col.key
                const sortable = isSortable(col)
                const ariaSort = active
                  ? sort.dir === "asc"
                    ? "ascending"
                    : "descending"
                  : undefined
                const inner = (
                  <>
                    <span className="k-table-th-label">
                      {col.label}
                      {sortable ? (
                        <span className="k-table-arrow" aria-hidden="true">
                          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
                        </span>
                      ) : null}
                    </span>
                    {col.sub ? <span className="k-table-sub">{col.sub}</span> : null}
                  </>
                )
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    data-type={col.type}
                    data-p={col.priority ?? 1}
                    data-active={active ? "" : undefined}
                    style={{
                      width: col === columns[0] ? "var(--k-table-first)" : col.width,
                    }}
                  >
                    {sortable ? (
                      <button type="button" className="k-table-sort" onClick={() => onSort(col)}>
                        {inner}
                      </button>
                    ) : (
                      <span className="k-table-sort">{inner}</span>
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {start > 0 ? (
              <tr className="k-table-pad" aria-hidden="true" style={{ height: start * rowHeight }}>
                <td colSpan={columns.length} />
              </tr>
            ) : null}
            {body}
            {end < n ? (
              <tr className="k-table-pad" aria-hidden="true" style={{ height: (n - end) * rowHeight }}>
                <td colSpan={columns.length} />
              </tr>
            ) : null}
            {n === 0 ? (
              <tr>
                <td className="k-table-empty" colSpan={columns.length}>
                  No {many} match “{query.trim()}”.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  )
}
