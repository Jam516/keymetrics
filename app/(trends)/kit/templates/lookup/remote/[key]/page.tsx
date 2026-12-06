import { notFound } from "next/navigation"

import { fixtureFiles, PRERENDER, RemoteLookupDemo, streetMetadata, streetResult } from "../demo"

// Remote mode as a /trends lookup project uses it: PRERENDER is built ahead,
// every other street renders on its first request and is cached (ISR);
// an unknown key is a 404.
export const dynamicParams = true
export const revalidate = 86400

export function generateStaticParams() {
  return PRERENDER.map((key) => ({ key }))
}

type Params = { params: Promise<{ key: string }> }

export async function generateMetadata({ params }: Params) {
  const { key } = await params
  return streetMetadata(await streetResult(key), key)
}

export default async function RemoteResultPage({ params }: Params) {
  const { key } = await params
  const result = await streetResult(key)
  if (!result) notFound()
  return <RemoteLookupDemo result={result} files={await fixtureFiles()} />
}
