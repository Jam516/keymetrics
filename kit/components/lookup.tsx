"use client"

import { useEffect, useId, useSyncExternalStore } from "react"

import type { BarDatum } from "@/kit/components/ranked-bars"

import "./lookup.css"

/*
 * Lookup island. The query lives in the URL (?<param>=<slug>), so every
 * result is shareable and survives reloads. It marks the reader's row in the
 * RankedBars chart with the same chartId.
 */

const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb)
  window.addEventListener("k-lookup", cb)
  return () => {
    window.removeEventListener("popstate", cb)
    window.removeEventListener("k-lookup", cb)
  }
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "")
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

export function Lookup({
  chartId,
  items,
  param = "q",
  label,
  placeholder,
  hint,
  unit,
  median,
  numberFormat,
  path,
}: {
  chartId: string
  items: BarDatum[]
  param?: string
  label: string
  placeholder: string
  hint: string
  unit: string
  median: { value: number; label: string }
  /** Serialisable number format, e.g. { style: "currency", currency: "GBP", maximumFractionDigits: 0 }. */
  numberFormat: Intl.NumberFormatOptions
  /** Public path shown in the shareable-URL line, e.g. "keymetrics.world/20/rent". */
  path: string
}) {
  const inputId = useId()
  const format = (v: number) => new Intl.NumberFormat("en-GB", numberFormat).format(v)
  const ranked = [...items].sort((a, b) => b.value - a.value)

  // Source of truth: the URL. Server snapshot is empty (static HTML).
  const query = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get(param) ?? "",
    () => ""
  )

  const q = norm(query)
  const match = q
    ? (ranked.find((r) => slug(r.name) === query) ??
      ranked.find((r) => norm(r.name).startsWith(q)) ??
      ranked.find((r) => norm(r.name).includes(q)))
    : undefined

  useEffect(() => {
    const chart = document.querySelector(`[data-chart="${chartId}"]`)
    chart
      ?.querySelectorAll("[data-you]")
      .forEach((el) => el.removeAttribute("data-you"))
    if (match) {
      chart
        ?.querySelector(`[data-name="${CSS.escape(match.name)}"]`)
        ?.setAttribute("data-you", "")
    }
  }, [chartId, match])

  const onInput = (value: string) => {
    const url = new URL(window.location.href)
    if (value.trim()) url.searchParams.set(param, value)
    else url.searchParams.delete(param)
    window.history.replaceState(null, "", url)
    window.dispatchEvent(new Event("k-lookup"))
  }

  let result
  if (match) {
    const rank = ranked.findIndex((r) => r.value === match.value) + 1
    const tie = ranked.filter((r) => r.value === match.value).length > 1
    const diff = match.value - median.value
    const rel =
      diff === 0
        ? `exactly ${median.label}`
        : `${format(Math.abs(diff))} ${diff > 0 ? "above" : "below"} ${median.label}`
    result = (
      <>
        <p className="k-lookup-num">
          {format(match.value)}
          <small>{unit}</small>
        </p>
        <p className="k-lookup-line">
          <b>{match.name}</b> ranks {tie ? "joint " : ""}
          {ordinal(rank)} of {ranked.length}, {rel}.
        </p>
        <p className="k-lookup-url">
          {path}?{param}={slug(match.name)}
        </p>
      </>
    )
  } else {
    result = (
      <p className="k-lookup-hint">
        {query.trim() ? "No match yet. Keep typing." : hint}
      </p>
    )
  }

  return (
    <div className="k-lookup">
      <label htmlFor={inputId} className="k-lookup-label">
        {label}
      </label>
      <input
        id={inputId}
        className="k-lookup-input"
        type="search"
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        // A shared link carries a slug (?b=kensington-and-chelsea): show the name instead.
        value={match && query === slug(match.name) ? match.name : query}
        onChange={(e) => onInput(e.target.value)}
      />
      <div className="k-lookup-result" aria-live="polite">
        {result}
      </div>
    </div>
  )
}
