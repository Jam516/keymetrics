import type { Metadata } from "next"

import { fixtureFiles, REMOTE_BASE, RemoteLookupDemo } from "./demo"

export const metadata: Metadata = {
  title: "Lookup template, remote data · Kit",
  description:
    "The /trends Lookup template reading remote partition files through a same-origin route: a postcode names its district file, and each street's page renders on demand. Real-data fixture from HM Land Registry Price Paid Data.",
  alternates: { canonical: REMOTE_BASE },
  robots: { index: false },
}

export default async function RemoteLookupPage() {
  return <RemoteLookupDemo files={await fixtureFiles()} />
}
