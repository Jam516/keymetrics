"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react"

import { BigStat } from "@/kit/numbers/big-stat"
import { DeltaBadge } from "@/kit/numbers/delta-badge"
import { formatNum } from "@/kit/numbers/format"
import { CopyLink } from "@/kit/share/copy-link"
import { ShareResult } from "@/kit/share/share-result"

import { partitionedSource } from "./loader"
import { compileIndex, search, type Match, type Matcher } from "./match"
import type { LookupIslandProps, LookupRow } from "./types"

/*
 * Lookup island: the input, its suggestions (ARIA combobox) and the result
 * card. The URL is a path per result (/<base>/<key>): typing moves it with
 * history.replaceState (no navigation, no reload), and the card and the
 * chart's marked row update on the client in the same frame.
 *
 * With JS off the same server HTML is a plain <form method="get"> whose
 * action is <base>/find, a route handler that redirects to /<base>/<key>.
 */

const noop = () => () => {}
const useHydrated = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false
  )

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

const fill = (t: string, vars: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m)

export function LookupIsland(props: LookupIslandProps) {
  const {
    base,
    site,
    findAction,
    question,
    placeholder,
    hint,
    format,
    median,
    text: copy,
    resolve,
    chartId,
    initial,
    card,
    noun,
  } = props
  const uid = useId()
  const inputId = `${uid}-q`
  const listId = `${uid}-list`
  const hintId = `${uid}-hint`
  const hydrated = useHydrated()

  const inline = resolve.mode === "inline" ? resolve.rows : undefined
  const total = inline ? inline.length : resolve.mode === "partitioned" ? resolve.total : 0
  const source = useMemo(
    () =>
      resolve.mode === "partitioned"
        ? partitionedSource(resolve.index, resolve.partition)
        : undefined,
    [resolve]
  )
  const inlineMatcher = useMemo(() => (inline ? compileIndex(inline) : undefined), [inline])
  const [loadedMatcher, setLoadedMatcher] = useState<Matcher>()
  const matcher = inlineMatcher ?? loadedMatcher

  const [query, setQuery] = useState(initial?.name ?? "")
  const [row, setRow] = useState<LookupRow | undefined>(initial)
  const [pending, setPending] = useState(false)
  const [matches, setMatches] = useState<Match[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const want = useRef<string | undefined>(initial?.key)

  /** Load the partitioned index (first focus), once. */
  const ensureMatcher = useCallback(async () => {
    if (inlineMatcher) return inlineMatcher
    if (!source) return undefined
    const m = await source.matcher()
    setLoadedMatcher(m)
    return m
  }, [inlineMatcher, source])

  /** Show a key's result: path, card and chart row. */
  const show = useCallback(
    (key: string | undefined) => {
      want.current = key
      const path = key ? `${base}/${key}` : base
      if (window.location.pathname !== path || window.location.search || window.location.hash)
        window.history.replaceState(null, "", path)
      if (!key) {
        setRow(undefined)
        setPending(false)
        return
      }
      if (inline) {
        setRow(inline.find((r) => r.key === key))
        return
      }
      if (!source) return
      setPending(true)
      source
        .row(key)
        .then((r) => {
          if (want.current !== key) return
          setRow(r)
          setPending(false)
        })
        .catch(() => {
          if (want.current === key) setPending(false)
        })
    },
    [base, inline, source]
  )

  const run = useCallback(
    (m: Matcher, value: string) => {
      const ms = value.trim() ? search(m, value, 6) : []
      setMatches(ms)
      setActive(ms.length ? 0 : -1)
      setOpen(ms.length > 0 && !(ms.length === 1 && ms[0].tier === 0))
      show(ms[0]?.key)
      if (source) ms.slice(1, 3).forEach((x) => source.prefetch(x.key))
    },
    [show, source]
  )

  const onInput = (value: string) => {
    setQuery(value)
    if (matcher) run(matcher, value)
    else ensureMatcher().then((m) => m && run(m, value))
  }

  const pick = (m: Match) => {
    setQuery(m.name)
    setMatches([])
    setOpen(false)
    setActive(-1)
    show(m.key)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!matches.length) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === "ArrowDown" ? 1 : -1
      const next = (active + step + matches.length) % matches.length
      setActive(next)
      show(matches[next].key)
    } else if (e.key === "Enter") {
      if (open && matches[active]) {
        e.preventDefault()
        pick(matches[active])
      }
    } else if (e.key === "Escape") {
      if (open) setOpen(false)
      else onInput("")
    }
  }

  // A legacy ?q= link (or the JS-off no-match redirect): resolve it on load.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")
    if (!q) return
    // Deferred a tick: state is set from the resolved promise, never in the effect body.
    Promise.resolve()
      .then(ensureMatcher)
      .then((m) => {
      if (!m) return
      setQuery(q)
      const ms = search(m, q, 6)
      setMatches(ms)
      setActive(ms.length ? 0 : -1)
      show(ms[0]?.key)
    })
  }, [ensureMatcher, show])

  // Back/forward across result paths.
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname
      const key = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : undefined
      ensureMatcher().then((m) => {
        const name = m?.entries.find((e) => e.key === key)?.name
        setQuery(name ?? "")
        setOpen(false)
        show(name ? key : undefined)
      })
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [base, ensureMatcher, show])

  // Mark the reader's row in the context chart.
  const shownKey = row?.key
  useEffect(() => {
    const chart = document.querySelector(`[data-chart="${CSS.escape(chartId)}"]`)
    if (!chart) return
    chart.querySelectorAll("[data-you]").forEach((el) => el.removeAttribute("data-you"))
    if (shownKey)
      chart.querySelector(`[data-key="${CSS.escape(shownKey)}"]`)?.setAttribute("data-you", "")
  }, [chartId, shownKey])

  // ----------------------------- the card ------------------------------
  let result
  if (row) {
    const rank = row.rank ?? 1 + (inline?.filter((r) => r.value > row.value).length ?? 0)
    const tie = row.tie ?? (inline ? inline.filter((r) => r.value === row.value).length > 1 : false)
    const diff = row.value - median.value
    const rel =
      diff === 0
        ? `exactly ${median.label}`
        : `${formatNum(Math.abs(diff), format)} ${diff > 0 ? "above" : "below"} ${median.label}`
    const vars = {
      name: row.name,
      label: row.label ?? row.name,
      value: formatNum(row.value, format),
      rank: `${tie ? "joint " : ""}${ordinal(rank)}`,
      total: String(total),
      rel,
    }
    const url = `${site}${base}/${row.key}`
    result = (
      <article className="k-lt-card" aria-label={`Result for ${row.name}`} data-pending={pending ? "" : undefined}>
        <p className="k-lt-card-name">{row.name}</p>
        <BigStat value={row.value} {...format} context={fill(copy.context, vars)} />
        <p className="k-lt-rank">
          Ranks <b>{vars.rank}</b> of {total}, {rel}.
        </p>
        {row.delta ? (
          <p className="k-lt-delta">
            <DeltaBadge
              value={row.delta.value}
              period={row.delta.period}
              better={row.delta.better === undefined ? "higher" : row.delta.better}
            />
          </p>
        ) : null}
        <div className="k-lt-share">
          <CopyLink canonical={url} label="Copy link to this result" />
          <ShareResult
            text={fill(copy.post, vars)}
            url={url}
            image={{ src: card.replace("{key}", row.key), alt: fill(copy.cardAlt, vars) }}
          />
        </div>
      </article>
    )
  } else {
    const message = pending
      ? "Loading…"
      : query.trim() && hydrated
        ? `No ${noun} matches “${query.trim()}”. Check the spelling, or try the start of the name.`
        : null
    result = message ? <p className="k-lookup-hint k-lt-empty">{message}</p> : null
  }

  const announce = row
    ? `${row.name}: ${formatNum(row.value, format)}`
    : query.trim() && !pending
      ? `No ${noun} matches`
      : ""

  return (
    <div className="k-lt-lookup">
      <form
        className="k-lt-form"
        method="get"
        action={findAction}
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (matches[active] ?? matches[0]) pick(matches[active] ?? matches[0])
        }}
      >
        {/* The question is the page's h1: on a phone it is the first thing read. */}
        <h1 className="k-lt-question">
          <label htmlFor={inputId}>{question}</label>
        </h1>
        <div className="k-lt-field">
          <input
            id={inputId}
            className="k-lt-input"
            name="q"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            placeholder={placeholder}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
            aria-describedby={hintId}
            value={query}
            onChange={(e) => onInput(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => void ensureMatcher()}
            onBlur={() => setOpen(false)}
          />
          <button className="k-lt-go" type="submit">
            Look up
          </button>
          <ul
            id={listId}
            className="k-lt-list"
            role="listbox"
            aria-label={`Matching ${noun}s`}
            hidden={!open}
          >
            {matches.map((m, i) => (
              <li
                key={m.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className="k-lt-option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(m)}
              >
                <span>{m.name}</span>
                {m.tier === 4 ? <span className="k-lt-option-note">close match</span> : null}
              </li>
            ))}
          </ul>
        </div>
        <p id={hintId} className="k-lt-hint">
          {hint}
        </p>
        {/* JS off: the /find redirect lands on <base>?q=…#no-match when nothing matched. */}
        {!hydrated ? (
          <p id="no-match" className="k-lt-nomatch">
            Nothing matched that. Check the spelling, or try the start of the name.
          </p>
        ) : null}
      </form>
      <div className="k-lt-result">{result}</div>
      <p className="k-sr" aria-live="polite">
        {announce}
      </p>
    </div>
  )
}
