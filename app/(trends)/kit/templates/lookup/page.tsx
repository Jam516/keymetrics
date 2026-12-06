import type { Metadata } from "next"

import { BASE, RentLookupPage } from "./demo"

export const metadata: Metadata = {
  title: "What does a one-bed cost in your borough? · Lookup template · Kit",
  description:
    "The /trends Lookup app template with real data: type a London borough to see its median one-bed rent, its rank and how it compares (ONS).",
  alternates: { canonical: BASE },
  robots: { index: false },
}

export default function LookupTemplatePage() {
  return <RentLookupPage mode="inline" />
}
