import { Fraunces, Inter } from "next/font/google"

import { Footer } from "@/components/footer"
import { SiteNav } from "@/components/site-nav"

// Tailwind for the portfolio only: /20 pages never load it (see app/layout.tsx).
import "../globals.css"

const fontSans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
})

const fontSerif = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-serif",
})

// Portfolio shell (/, /projects, /writing): the chester.how-style site.
export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className={`${fontSans.variable} ${fontSerif.variable} font-sans`}>
      <main className="mx-auto w-full max-w-screen-sm px-8 font-sans md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl">
        <SiteNav />
        {children}
        <Footer />
      </main>
    </div>
  )
}
