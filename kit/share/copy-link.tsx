"use client"

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react"

import "./share.css"

/*
 * CopyLink island. Copies the canonical URL plus the current query string,
 * so a Lookup result (?b=hackney) stays shareable. Server HTML (and JS off)
 * is a read-only input holding the canonical URL, ready to select and copy;
 * with JS it becomes a button that says "Copied" for 2 s, and falls back to
 * the selected input if the clipboard is unavailable.
 */

const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb)
  window.addEventListener("k-lookup", cb) // fired by the Lookup island
  return () => {
    window.removeEventListener("popstate", cb)
    window.removeEventListener("k-lookup", cb)
  }
}

export function CopyLink({
  canonical,
  label = "Copy link",
}: {
  /** Absolute canonical URL without a query, e.g. "https://keymetrics.world/20/rent". */
  canonical: string
  label?: string
}) {
  const inputId = useId()
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => null // server and hydration: no JS yet
  )
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle")
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const url = canonical + (search ?? "")

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (status === "failed") input.current?.select()
  }, [status])

  const copy = async () => {
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(url)
      setStatus("copied")
      timer.current = setTimeout(() => setStatus("idle"), 2000)
    } catch {
      setStatus("failed")
    }
  }

  const showInput = search === null || status === "failed"
  return (
    <div className="k-share-copy">
      {showInput ? (
        <>
          <label htmlFor={inputId} className="k-share-copy-label">
            {status === "failed" ? "Copy this link" : "Link to this page"}
          </label>
          <input
            id={inputId}
            ref={input}
            className="k-share-copy-input"
            type="text"
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
          />
        </>
      ) : (
        <button type="button" className="k-share-btn" onClick={copy} data-done={status === "copied" ? "" : undefined}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {status === "copied" ? (
              <path d="m3 8.5 3 3 7-7" />
            ) : (
              <path d="M6.5 9.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2L8 3.8M9.5 6.5a3 3 0 0 0-4.2 0L2.7 9.1a3 3 0 0 0 4.2 4.2L8 12.2" />
            )}
          </svg>
          {status === "copied" ? "Copied" : label}
        </button>
      )}
      <span className="k-sr" aria-live="polite">
        {status === "copied" ? "Link copied" : ""}
      </span>
    </div>
  )
}
