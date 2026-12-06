"use client"

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"

import { compileIndex, search, type Match, type Matcher } from "./match"
import { partitionForQuery, queryKind, type PartitionRules } from "./partition"
import type { RemotePartition, RemoteText } from "./remote"

/*
 * Lookup island, remote mode: the input and its suggestions only. The
 * result itself is the project's server-rendered component on
 * /<base>/<key>, so picking a suggestion navigates there (a cached page).
 *
 * On each keystroke the query's partition (street-ticker: the postcode district) is
 * worked out with the project's rules; its match entries come from the
 * same-origin route <base>/data/<partition>, fetched once and kept. A query
 * that names no partition ("Mare Street") is matched against the last
 * partition loaded. With JS off the form is a plain GET to <base>/find.
 *
 * An identifier query (rules.exact: a full postcode) only ever shows exact
 * matches; without one, the reader gets a message and a link to the
 * partition's overview page (`overview`), never someone else's row. A page
 * reached with ?q= (the /find redirect) puts the query back in the input and
 * runs it, so the "not found" message survives the round trip.
 */

export type RemoteIslandProps = {
  base: string
  findAction: string
  question: string
  /** The question's heading level: "h1" when it is the page's heading (result pages), "h2" under a page headline. */
  questionTag?: "h1" | "h2"
  placeholder: string
  hint: string
  noun: string
  /** Partition URL pattern, e.g. "/trends/street-ticker/data/{part}". */
  data: string
  rules: PartitionRules
  text: Required<RemoteText>
  /** On a result page: its key and the name put in the input. */
  initial?: { key: string; name: string }
  /** Href pattern of a partition's overview page, e.g. "/trends/street-ticker/{part}-district". */
  overview?: string
  /** The input's autocomplete token (default "off"). */
  autoComplete?: string
}

type Loaded = { part: string; matcher: Matcher; count: number } | { part: string; missing: true }

const files = new Map<string, Promise<Loaded>>()

function loadPartition(pattern: string, part: string): Promise<Loaded> {
  const url = pattern.replace("{part}", encodeURIComponent(part))
  let p = files.get(url)
  if (!p) {
    p = fetch(url).then(async (r) => {
      if (r.status === 404) return { part, missing: true as const }
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
      const body = (await r.json()) as RemotePartition
      const entries = body.entries.map(([key, name, ...aliases]) => ({ key, name, aliases }))
      return { part, matcher: compileIndex(entries), count: entries.length }
    })
    // A network failure is retried on the next keystroke; a 404 is kept.
    p.catch(() => files.delete(url))
    files.set(url, p)
  }
  return p
}

const noop = () => () => {}
const useHydrated = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false
  )

const fill = (t: string, vars: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m)

export function RemoteLookupIsland({
  base,
  findAction,
  question,
  questionTag: Q = "h1",
  placeholder,
  hint,
  noun,
  data,
  rules,
  text,
  initial,
  overview,
  autoComplete = "off",
}: RemoteIslandProps) {
  const uid = useId()
  const inputId = `${uid}-q`
  const listId = `${uid}-list`
  const hintId = `${uid}-hint`
  const statusId = `${uid}-status`
  const hydrated = useHydrated()

  const [query, setQuery] = useState(initial?.name ?? "")
  const [matches, setMatches] = useState<Match[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [message, setMessage] = useState("")
  const [going, setGoing] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  /** Partition whose overview link is shown under the message. */
  const [more, setMore] = useState<string>()
  const seq = useRef(0)
  const last = useRef<string | undefined>(undefined)

  const run = (value: string) => {
    const n = ++seq.current
    const part = partitionForQuery(rules, value) ?? (value.trim() ? last.current : undefined)
    const kind = queryKind(rules, value)
    setMore(undefined)
    if (!part) {
      setMatches([])
      setOpen(false)
      setActive(-1)
      setInvalid(!!value.trim())
      setMessage(value.trim() ? fill(text.noMatch, { q: value.trim(), noun }) : "")
      return
    }
    setMessage("Loading…")
    loadPartition(data, part)
      .then((f) => {
        if (n !== seq.current) return
        const vars = { q: value.trim().toUpperCase(), part: part.toUpperCase(), noun, count: "" }
        if ("missing" in f) {
          setMatches([])
          setOpen(false)
          setActive(-1)
          setInvalid(true)
          setMessage(fill(text.noPartition, vars))
          return
        }
        last.current = part
        let ms = search(f.matcher, value, 8)
        if (kind === "exact") ms = ms.filter((m) => m.tier === 0)
        setMatches(ms)
        setActive(ms.length ? 0 : -1)
        setOpen(ms.length > 0)
        if (overview && (kind === "partition" || (kind === "exact" && !ms.length))) setMore(part)
        setInvalid(kind !== "partition" && !ms.length)
        setMessage(
          kind === "partition"
            ? fill(text.partition, { ...vars, count: f.count.toLocaleString("en-GB") })
            : ms.length
              ? ""
              : fill(kind === "exact" ? text.noExact : text.noMatch, vars)
        )
      })
      .catch(() => {
        if (n === seq.current) setMessage("Couldn’t load the data. Check your connection and try again.")
      })
  }

  // A page reached with ?q= (the JS-off /find redirect, or "not found" sent
  // to an overview page): put the query back and say what happened.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.slice(0, 120)
    // After hydration, as a callback: the server rendered the empty (or result) input.
    if (q)
      queueMicrotask(() => {
        setQuery(q)
        run(q)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onInput = (value: string) => {
    setQuery(value)
    run(value)
  }

  const go = (m: Match) => {
    setQuery(m.name)
    setOpen(false)
    setGoing(m.name)
    window.location.assign(`${base}/${m.key}`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!matches.length) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === "ArrowDown" ? 1 : -1
      setActive((active + step + matches.length) % matches.length)
    } else if (e.key === "Escape") {
      if (open) setOpen(false)
      else onInput("")
    }
  }

  const status = going ? `Opening ${going}…` : message
  const moreHref = more && overview ? overview.replace("{part}", encodeURIComponent(more)) : undefined

  return (
    <div className="k-lt-lookup">
      <form
        className="k-lt-form"
        method="get"
        action={findAction}
        role="search"
        onSubmit={(e) => {
          const m = matches[active] ?? matches[0]
          // No suggestion yet (or none at all): the server matcher decides.
          if (!m) {
            // An outward code alone: its overview page, without a round trip.
            if (moreHref && queryKind(rules, query) === "partition") {
              e.preventDefault()
              window.location.assign(moreHref)
            }
            return
          }
          e.preventDefault()
          go(m)
        }}
      >
        <Q className="k-lt-question">
          <label htmlFor={inputId}>{question}</label>
        </Q>
        <div className="k-lt-field">
          <input
            id={inputId}
            className="k-lt-input"
            name="q"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            placeholder={placeholder}
            autoComplete={autoComplete}
            autoCapitalize="characters"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
            aria-describedby={invalid && status ? `${hintId} ${statusId}` : hintId}
            aria-invalid={invalid || undefined}
            value={query}
            onChange={(e) => onInput(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => matches.length && setOpen(true)}
            onBlur={() => setOpen(false)}
          />
          <button className="k-lt-go" type="submit">
            Look up
          </button>
          <ul id={listId} className="k-lt-list" role="listbox" aria-label={`Matching ${noun}s`} hidden={!open}>
            {matches.map((m, i) => (
              <li
                key={m.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className="k-lt-option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(m)}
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
        {!hydrated ? (
          <p id="no-match" className="k-lt-nomatch">
            {fill(text.noMatch, { noun })}
          </p>
        ) : null}
      </form>
      {status ? (
        <p id={statusId} className="k-lt-status">
          {status}
          {moreHref ? (
            <>
              {" "}
              <a href={moreHref}>{fill(text.overviewLink, { part: (more ?? "").toUpperCase(), noun })}</a>
            </>
          ) : null}
        </p>
      ) : null}
      <p className="k-sr" aria-live="polite">
        {status || (open ? `${matches.length} ${noun}${matches.length === 1 ? "" : "s"} found` : "")}
      </p>
    </div>
  )
}
