"use client"

import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

/**
 * Renders a self-contained HTML report in a borderless iframe that sizes
 * itself to its content, so the report reads as part of the page while its
 * own CSS and scripts stay isolated from the site.
 */
export function ReportFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number>()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const iframe = ref.current
    if (!iframe) return

    let observer: ResizeObserver | undefined

    const setup = () => {
      const doc = iframe.contentDocument
      if (!doc || doc.URL !== "about:srcdoc" || !doc.body) return

      // Hand the site's fonts (Inter, Fraunces) to the report's theme.
      const rootStyle = getComputedStyle(document.documentElement)
      for (const name of ["--font-sans", "--font-serif"]) {
        const value = rootStyle.getPropertyValue(name).trim()
        if (value) doc.documentElement.style.setProperty(name, value)
      }
      const fontFaces: string[] = []
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            if (!(rule instanceof CSSFontFaceRule)) continue
            // Font URLs are relative to the stylesheet; make them absolute.
            const base = sheet.href ?? document.baseURI
            fontFaces.push(
              rule.cssText.replace(
                /url\((['"]?)([^'")]+)\1\)/g,
                (_, quote: string, url: string) =>
                  `url(${quote}${new URL(url, base).href}${quote})`
              )
            )
          }
        } catch {
          // Cross-origin stylesheet; skip.
        }
      }
      if (fontFaces.length) {
        const style = doc.createElement("style")
        style.textContent = fontFaces.join("\n")
        doc.head.append(style)
      }

      const measure = () =>
        setHeight(
          Math.ceil(doc.documentElement.getBoundingClientRect().height)
        )
      observer?.disconnect()
      observer = new ResizeObserver(measure)
      observer.observe(doc.documentElement)
      measure()
      setReady(true)
    }

    // The srcdoc may finish loading before hydration attaches listeners.
    if (iframe.contentDocument?.readyState === "complete") setup()
    iframe.addEventListener("load", setup)

    return () => {
      iframe.removeEventListener("load", setup)
      observer?.disconnect()
    }
  }, [html])

  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={html}
      scrolling="no"
      className={cn(
        "block w-full border-0 transition-opacity duration-300",
        ready ? "opacity-100" : "opacity-0"
      )}
      style={{ height: height ?? "100vh" }}
    />
  )
}
