import type { Metadata } from "next"
import { Fraunces, Inter } from "next/font/google"

import { Footer } from "@/components/footer"
import { SiteNav } from "@/components/site-nav"

import "./globals.css"

const fontSans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
})

const fontSerif = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-serif",
})

export const metadata: Metadata = {
  title: "keymetrics.world",
  description: "A data-driven exploration of how things work.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${fontSans.variable} ${fontSerif.variable} font-sans antialiased`}
    >
      <body>
        <main className="mx-auto w-full max-w-screen-sm px-8 font-sans md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl">
          <SiteNav />
          {children}
          <Footer />
        </main>
      </body>
    </html>
  )
}
