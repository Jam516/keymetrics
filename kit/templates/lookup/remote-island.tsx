"use client"

import { useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"

import { compileIndex, search, type Match, type Matcher } from "./match"
import { normaliseQuery, partitionForQuery, type PartitionRules } from "./partition"
import type { RemotePartition, RemoteText } from "./remote"

/*
 * Lookup island, remote mode: the input and its suggestions only. The
 * result itself is the project's server-rendered component on
 * /<base>/<key>, so picking a suggestion navigates there (a cached page).
 *
 * On each keystroke the query's partition (Day 2: the postcode district) is
 * worked out with the project's rules; its match entries come from the
 * same-origin route <base>/data/<partition>, fetched once and kept. A query
 * that names no partition ("Mare Street") is matched against the last
 * partition loaded. With JS off the form is a plain GET to <base>/find.
 */

export type RemoteIslandProps = {
  base: string
  findAction: string
  question: string
  placeholder: string
  hint: string
  noun: string
  /** Partition URL pattern, e.g. "/20/street-ticker/data/{part}". */
  data: string
  rules: PartitionRules
  text: Required<RemoteText>
  /** On a result page: its key and the name put in the input. */
  initial?: { key: string; name: string }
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
  placeholder,
  hint,
  noun,
  data,
  rules,
  text,
  initial,
}: RemoteIslandProps) {
  const uid = useId()
  const inputId = `${uid}-q`
  const listId = `${uid}-list`
  const hintId = `${uid}-hint`
  const hydrated = useHydrated()

  const [query, setQuery] = useState(initial?.name ?? "")
  const [matches, setMatches] = useState<Match[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [message, setMessage] = useState("")
  const [going, setGoing] = useState<string>()
  const seq = useRef(0)
  const last = useRef<string | undefined>(undefined)

  const run = (value: string) => {
    const n = ++seq.current
    const part = partitionForQuery(rules, value) ?? (value.trim() ? last.current : undefined)
    if (!part) {
      setMatches([])
      setOpen(false)
      setActive(-1)
      setMessage(value.trim() ? fill(text.noMatch, { q: value.trim(), noun }) : "")
      return
    }
    setMessage("Loading…")
    loadPartition(data, part)
      .then((f) => {
        if (n !== seq.current) return
        const vars = { q: value.trim(), part: part.toUpperCase(), noun, count: "" }
        if ("missing" in f) {
          setMatches([])
          setOpen(false)
          setActive(-1)
          setMessage(fill(text.noPartition, vars))
          return
        }
        last.current = part
        const ms = search(f.matcher, value, 8)
        setMatches(ms)
        setActive(ms.length ? 0 : -1)
        setOpen(ms.length > 0)
        const onlyPartition = normaliseQuery(value).toLowerCase() === part
        setMessage(
          onlyPartition
            ? fill(text.partition, { ...vars, count: f.count.toLocaleString("en-GB") })
            : ms.length
              ? ""
              : fill(text.noMatch, vars)
        )
      })
      .catch(() => {
        if (n === seq.current) setMessage("Couldn’t load the data. Check your connection and try again.")
      })
  }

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
          if (!m) return
          e.preventDefault()
          go(m)
        }}
      >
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
            autoCapitalize="characters"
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
      {status ? <p className="k-lt-status">{status}</p> : null}
      <p className="k-sr" aria-live="polite">
        {status || (open ? `${matches.length} ${noun}${matches.length === 1 ? "" : "s"} found` : "")}
      </p>
    </div>
  )
}
