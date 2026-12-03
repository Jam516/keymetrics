import type { Metadata } from "next"

import "./globals.css"

export const metadata: Metadata = {
  metadataBase: new URL("https://keymetrics.world"),
  title: "keymetrics.world",
  description: "A data-driven exploration of how things work.",
}

// Root layout stays minimal: each route group loads its own fonts and shell,
// so portfolio pages don't preload the /20 fonts and vice versa.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  )
}
