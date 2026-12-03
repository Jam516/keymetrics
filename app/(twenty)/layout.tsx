import { Geist, Geist_Mono } from "next/font/google"

import "@/kit/kit.css"

const geist = Geist({
  subsets: ["latin"],
  variable: "--kit-font-sans",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--kit-font-mono",
})

// Shell for "20 Days, 20 Data Stories" (/20/*) and the /kit docs page.
// Brand: Instrument (picked 2026-12-03). Skins are set per page with data-skin.
export default function TwentyLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className={`kit ${geist.variable} ${geistMono.variable}`}>
      {children}
    </div>
  )
}
