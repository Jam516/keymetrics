import type { Metadata } from "next"

import { PART_BASE, RentLookupPage } from "../demo"

export const metadata: Metadata = {
  title: "Lookup template, partitioned data · Kit",
  description:
    "The /trends Lookup template reading partitioned files: a small match index fetched on first focus, and one result file per partition (Inner and Outer London).",
  alternates: { canonical: PART_BASE },
  robots: { index: false },
}

export default function PartitionedLookupPage() {
  return <RentLookupPage mode="partitioned" />
}
