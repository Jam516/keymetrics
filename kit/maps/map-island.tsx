"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

import type { LiveMapProps } from "@/kit/maps/live-map"

/*
 * Tiny client wrapper: waits until the map is near the viewport, then loads
 * the MapLibre half (live-map.tsx) as a separate chunk. ssr: false keeps
 * maplibre-gl out of the server render and the first-load JS.
 */
const LiveMap = dynamic(() => import("@/kit/maps/live-map"), { ssr: false })

export function MapIsland(props: LiveMapProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: "400px 0px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className="k-mapstory-live">
      {near ? <LiveMap {...props} /> : null}
    </div>
  )
}
