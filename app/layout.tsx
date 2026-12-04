import type { Metadata } from "next"

export const metadata: Metadata = {
  metadataBase: new URL("https://keymetrics.world"),
  title: "keymetrics.world",
  description: "A data-driven exploration of how things work.",
}

// Root layout stays minimal: each route group loads its own fonts, shell and
// CSS, so portfolio pages don't preload the /20 fonts and vice versa, and /20
// pages don't load the portfolio's Tailwind (app/globals.css, imported by
// app/(site)/layout.tsx; /20 gets Tailwind's preflight alone, kit/preflight.css).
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
